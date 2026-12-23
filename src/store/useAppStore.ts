// zustand 单 store：config / schedule / today / petState / alert / 撤销栈
import { create } from 'zustand';
import type { AlertAction, AppConfig, DayBucket, DrinkRecord, ScheduleState } from '../domain/types';
import { DEFAULT_ACTION_POOL, todayKey } from '../domain/types';
import {
  loadConfig,
  loadDay,
  loadSchedule,
  saveConfig,
  saveDay,
  saveSchedule,
} from '../domain/storage';
import { addRecord, makeRecord, removeRecord, totalDrunk } from '../domain/drink';

export type PetState = 'idle' | 'alert' | 'happy' | 'sleep' | 'achieved';

export interface ActiveAlert {
  startedAt: number;
  action: AlertAction;
  missed: boolean; // 是否为补发（迟到超过 5 分钟）
  test: boolean; // 是否为"立即测试提醒"
}

export interface LastRecord {
  id: string;
  amountMl: number;
}

interface AppStore {
  config: AppConfig;
  schedule: ScheduleState;
  today: DayBucket;
  petState: PetState;
  alert: ActiveAlert | null;
  lastRecord: LastRecord | null; // 最近一条记录（气泡 + 撤销按钮显示用）
  undoStack: string[]; // 连续记录的可撤销栈（后进先出，5 秒内可多步撤销）
  petHidden: boolean; // 是否收进托盘（保留提醒；到点提醒时自动弹出）
  updateConfig: (patch: Partial<AppConfig>) => void;
  updateSchedule: (patch: Partial<ScheduleState>) => void;
  setPetState: (s: PetState) => void;
  setPetHidden: (v: boolean) => void;
  startAlert: (payload?: { action?: AlertAction; missed?: boolean; test?: boolean }) => void;
  stopAlert: () => void;
  recordDrink: (source: DrinkRecord['source']) => void;
  undoLastRecord: () => void;
  deleteRecord: (id: string) => void;
  reloadAll: () => void;
}

function loadToday(config: AppConfig): DayBucket {
  return loadDay(todayKey(), config.dailyGoalMl);
}

export const useAppStore = create<AppStore>((set, get) => {
  let expirySeq = 0; // 撤销窗口计时代次（每次记录/撤销都会重置）
  // 5 秒后可撤销窗口结束：清空 lastRecord 与撤销栈
  const armUndoExpiry = () => {
    const seq = ++expirySeq;
    window.setTimeout(() => {
      if (seq !== expirySeq) return; // 已被新的记录/撤销覆盖
      if (get().lastRecord) set({ lastRecord: null, undoStack: [] });
    }, 5000);
  };

  return {
    config: loadConfig(),
    schedule: loadSchedule(),
    today: loadToday(loadConfig()),
    petState: 'idle',
    alert: null,
    lastRecord: null,
    undoStack: [],
    petHidden: false,
    updateConfig: (patch) => {
      const next = { ...get().config, ...patch };
      saveConfig(next);
      set({ config: next });
    },
    updateSchedule: (patch) => {
      const next = { ...get().schedule, ...patch };
      saveSchedule(next);
      set({ schedule: next });
    },
    setPetState: (s) => set({ petState: s }),
    setPetHidden: (v) => set({ petHidden: v }),
    startAlert: (payload = {}) => {
      const st = get();
      if (st.alert) return; // 已在提醒中
      let action = payload.action;
      let schedule = st.schedule;
      if (!action) {
        const pool = st.config.reminder.actionPool.length
          ? st.config.reminder.actionPool
          : DEFAULT_ACTION_POOL;
        action = pool[st.schedule.actionIndex % pool.length];
        schedule = { ...st.schedule, actionIndex: st.schedule.actionIndex + 1 };
        saveSchedule(schedule);
      }
      set({
        alert: {
          startedAt: Date.now(),
          action,
          missed: payload.missed ?? false,
          test: payload.test ?? false,
        },
        petState: 'alert',
        schedule,
      });
    },
    stopAlert: () => {
      if (!get().alert) return;
      set({ alert: null, petState: 'idle' });
    },
    recordDrink: (source) => {
      const st = get();
      const now = Date.now();
      const key = todayKey(new Date(now));
      // 跨天保护：today 还是昨天的桶时重新加载今天的
      const base = st.today.dayKey === key ? st.today : loadDay(key, st.config.dailyGoalMl);
      const record = makeRecord(st.config.cupMl, source, now, key);
      const next = addRecord(base, record);
      saveDay(next);

      const total = totalDrunk(next);
      const reached =
        st.config.goalEnabled && st.config.dailyGoalMl > 0 && total >= st.config.dailyGoalMl;

      set({
        today: next,
        lastRecord: { id: record.id, amountMl: record.amountMl },
        undoStack: [...st.undoStack, record.id],
        alert: null, // 记录即视为回应了当前提醒
        petState: reached ? 'achieved' : 'happy',
      });

      // 5 秒后关闭撤销窗口
      armUndoExpiry();
      // 3 秒后从"开心/庆祝"回到待机
      window.setTimeout(() => {
        const s = get();
        if (!s.alert && (s.petState === 'happy' || s.petState === 'achieved')) {
          set({ petState: 'idle' });
        }
      }, 3000);
    },
    undoLastRecord: () => {
      const st = get();
      const id = st.undoStack.length ? st.undoStack[st.undoStack.length - 1] : st.lastRecord?.id;
      if (!id) return;
      const next = removeRecord(st.today, id);
      saveDay(next);
      const rest = st.undoStack.filter((x) => x !== id);
      const prevId = rest[rest.length - 1];
      const prevRec = prevId ? next.records.find((r) => r.id === prevId) : undefined;
      if (prevRec) {
        // 栈里还有更早的误点记录 → 可继续撤销（从这次撤销起再顺延 5 秒）
        set({
          today: next,
          undoStack: rest,
          lastRecord: { id: prevRec.id, amountMl: prevRec.amountMl },
        });
        armUndoExpiry();
      } else {
        set({ today: next, undoStack: [], lastRecord: null });
      }
    },
    deleteRecord: (id) => {
      const st = get();
      const next = removeRecord(st.today, id);
      saveDay(next);
      const wasLast = st.lastRecord?.id === id;
      set({
        today: next,
        lastRecord: wasLast ? null : st.lastRecord,
        undoStack: wasLast ? [] : st.undoStack.filter((x) => x !== id),
      });
    },
    reloadAll: () => {
      const config = loadConfig();
      set({ config, schedule: loadSchedule(), today: loadDay(todayKey(), config.dailyGoalMl) });
    },
  };
});

// 跨窗口同步：设置窗改 config / 暂停 schedule / 宠物窗记了一笔，另一窗口刷新（storage 事件 + 轮询兜底）
if (typeof window !== 'undefined') {
  const K_CONFIG = 'pkj-water:config';
  const K_SCHEDULE = 'pkj-water:schedule';
  const todayStorageKey = () => `pkj-water:day:${todayKey()}`;
  let lastConfigRaw = localStorage.getItem(K_CONFIG);
  let lastScheduleRaw = localStorage.getItem(K_SCHEDULE);
  let lastTodayRaw = localStorage.getItem(todayStorageKey());
  const syncFromStorage = () => {
    const cfgRaw = localStorage.getItem(K_CONFIG);
    if (cfgRaw !== lastConfigRaw) {
      lastConfigRaw = cfgRaw;
      const config = loadConfig();
      useAppStore.setState({ config, today: loadToday(config) });
    }
    const schRaw = localStorage.getItem(K_SCHEDULE);
    if (schRaw !== lastScheduleRaw) {
      lastScheduleRaw = schRaw;
      useAppStore.setState({ schedule: loadSchedule() });
    }
    const tRaw = localStorage.getItem(todayStorageKey());
    if (tRaw !== lastTodayRaw) {
      lastTodayRaw = tRaw;
      const config = useAppStore.getState().config;
      useAppStore.setState({ today: loadDay(todayKey(), config.dailyGoalMl) });
    }
  };
  window.addEventListener('storage', syncFromStorage);
  window.setInterval(syncFromStorage, 800);
}
