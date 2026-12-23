import { useEffect, useRef } from 'react';
import PetStage from './PetStage';
import {
  applyPetScale,
  enlargeForAlert,
  getPetPosition,
  hidePetWindow,
  restoreGeometry,
  restorePetPosition,
  showPetWindow,
  startDragging,
  type SavedGeometry,
} from '../platform/window';
import { listenTrayRecord, listenTrayShowPet, setTrayTooltip } from '../platform/tray';
import { isTauriEnv, showPetMenu } from '../platform/menu';
import { openSettingsWindow, quitApp } from '../platform/app';
import { playCry, startAlertSound, stopAlertSound } from './sound';
import { sendSystemNotification } from '../platform/notify';
import { useAppStore } from '../store/useAppStore';
import { tickSchedule } from '../domain/scheduler';

const DRAG_THRESHOLD = 5; // 按下后移动超过该距离才算拖动，否则算点击
const ALERT_MAX_MS = 5 * 60000; // 一次提醒最多持续 5 分钟
const TEST_ALERT_KEY = 'pkj-water:test-alert'; // 设置窗"立即测试提醒"的触发键
const PET_POS_KEY = 'pkj-water:pet-pos'; // 宠物窗位置记忆

interface PressState {
  x: number;
  y: number;
  dragging: boolean;
}

// 宠物窗根组件：展示 + 拖动 + 点击记录 + 调度 tick + 提醒放大/声音/通知 + 托盘
export default function PetApp() {
  const scale = useAppStore((s) => s.config.pet.scale);
  const alert = useAppStore((s) => s.alert);
  const today = useAppStore((s) => s.today);
  const goalEnabled = useAppStore((s) => s.config.goalEnabled);
  const dailyGoalMl = useAppStore((s) => s.config.dailyGoalMl);
  const petHidden = useAppStore((s) => s.petHidden);
  const pressRef = useRef<PressState | null>(null);
  const savedGeoRef = useRef<SavedGeometry | null>(null);

  // 设置里改宠物大小 → 调整窗口
  useEffect(() => {
    void applyPetScale(scale);
  }, [scale]);

  // 托盘右键"记录一杯" + 托盘"显示皮卡丘"
  useEffect(() => {
    let alive = true;
    let offRecord: (() => void) | null = null;
    let offShow: (() => void) | null = null;
    void listenTrayRecord(() => {
      useAppStore.getState().recordDrink('tray');
      playCry();
    }).then((fn) => {
      if (alive) offRecord = fn;
      else fn();
    });
    void listenTrayShowPet(() => {
      useAppStore.getState().setPetHidden(false);
    }).then((fn) => {
      if (alive) offShow = fn;
      else fn();
    });
    return () => {
      alive = false;
      offRecord?.();
      offShow?.();
    };
  }, []);

  // 托盘悬停提示：显示今日进度
  useEffect(() => {
    const drunk = today.records.reduce((s, r) => s + r.amountMl, 0);
    const text = goalEnabled
      ? `皮卡丘喝水提醒 · 今日 ${drunk} / ${dailyGoalMl} ml`
      : `皮卡丘喝水提醒 · 今日 ${drunk} ml`;
    void setTrayTooltip(text);
  }, [today, goalEnabled, dailyGoalMl]);

  // 启动时恢复上次窗口位置 + 每秒调度：到点提醒 / 跨天校准 / 超时结束 / 测试触发 / 暂停状态 / 位置记忆
  useEffect(() => {
    let posReady: Promise<void> = Promise.resolve();
    try {
      const raw = localStorage.getItem(PET_POS_KEY);
      if (raw) {
        const pos = JSON.parse(raw) as { x?: number; y?: number };
        if (typeof pos.x === 'number' && typeof pos.y === 'number') {
          posReady = restorePetPosition({ x: pos.x, y: pos.y });
        }
      }
    } catch {
      // 位置数据损坏则忽略
    }
    let lastPosRaw = localStorage.getItem(PET_POS_KEY) ?? '';
    let lastTestRaw = localStorage.getItem(TEST_ALERT_KEY);
    const tick = () => {
      const now = Date.now();
      const st = useAppStore.getState();

      // 设置窗点"立即测试提醒"：写入一个时间戳触发
      const testRaw = localStorage.getItem(TEST_ALERT_KEY);
      if (testRaw !== lastTestRaw) {
        lastTestRaw = testRaw;
        st.startAlert({ test: true });
      }

      // 调度：到点 → 触发提醒；状态迁移写回
      const cur = useAppStore.getState();
      const res = tickSchedule(now, cur.config, cur.schedule, cur.today);
      if (res.changed) cur.updateSchedule(res.schedule);
      if (res.fire) cur.startAlert({ action: res.action ?? undefined, missed: res.missed });

      // 提醒 5 分钟无响应 → 自动结束
      const after = useAppStore.getState();
      if (after.alert && now - after.alert.startedAt >= ALERT_MAX_MS) {
        after.stopAlert();
      }

      // 暂停中：宠物播"睡着"动画
      if (!after.alert) {
        const paused = after.schedule.snoozeUntil != null && after.schedule.snoozeUntil > now;
        if (paused && after.petState !== 'sleep') after.setPetState('sleep');
        if (!paused && after.petState === 'sleep') after.setPetState('idle');
      }

      // 位置记忆：非提醒状态时保存窗口位置（提醒时窗口会临时放大居中，不记录）
      if (!after.alert) {
        void posReady
          .then(() => getPetPosition())
          .then((pos) => {
            if (!pos) return;
            const raw = JSON.stringify({ x: pos.x, y: pos.y });
            if (raw !== lastPosRaw) {
              lastPosRaw = raw;
              localStorage.setItem(PET_POS_KEY, raw);
            }
          });
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 进入提醒：窗口放大居中 + 叫声/语音（共 3 次）+ 系统通知；结束时全部恢复
  useEffect(() => {
    if (!alert) return;
    let cancelled = false;
    const st = useAppStore.getState();
    const rem = st.config.reminder;

    void enlargeForAlert(st.config.pet.scale).then((saved) => {
      if (cancelled) {
        void restoreGeometry(saved);
      } else {
        savedGeoRef.current = saved;
      }
    });
    if (rem.soundEnabled || rem.voiceEnabled) {
      startAlertSound(rem.soundEnabled, rem.voiceEnabled);
    }
    if (rem.systemNotification) {
      void sendSystemNotification('皮卡丘催你喝水啦', '皮卡皮卡，主人快去喝水！');
    }

    return () => {
      cancelled = true;
      stopAlertSound();
      void restoreGeometry(savedGeoRef.current);
      savedGeoRef.current = null;
    };
  }, [alert?.startedAt]);

  // 收进托盘（保留提醒）：隐藏窗口；到点提醒自动弹出；提醒结束后回到托盘
  useEffect(() => {
    if (!petHidden) {
      void showPetWindow();
    } else if (alert) {
      void showPetWindow();
    } else {
      void hidePetWindow();
    }
  }, [petHidden, alert]);

  return (
    <div
      className="pet-app"
      onContextMenu={(e) => {
        if (!isTauriEnv()) return; // 浏览器调试保留默认右键菜单
        e.preventDefault();
        const st = useAppStore.getState();
        void showPetMenu({
          cupMl: st.config.cupMl,
          onDrink: () => {
            const cur = useAppStore.getState();
            cur.recordDrink(cur.alert ? 'reminder' : 'pet');
            playCry();
          },
          onHideToTray: () => useAppStore.getState().setPetHidden(true),
          onOpenSettings: () => void openSettingsWindow(),
          onQuit: () => void quitApp(),
        });
      }}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        pressRef.current = { x: e.screenX, y: e.screenY, dragging: false };
      }}
      onMouseMove={(e) => {
        const press = pressRef.current;
        if (!press || press.dragging) return;
        if (Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_THRESHOLD) {
          press.dragging = true;
          void startDragging();
        }
      }}
      onMouseUp={(e) => {
        const press = pressRef.current;
        pressRef.current = null;
        if (!press || press.dragging || e.button !== 0) return;
        const st = useAppStore.getState();
        // 点击皮卡丘 = 记一杯（提醒中点它 = 喝了并结束提醒）
        st.recordDrink(st.alert ? 'reminder' : 'pet');
        playCry();
      }}
    >
      <PetStage />
    </div>
  );
}
