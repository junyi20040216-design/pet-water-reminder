import { useEffect, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { ALERT_ACTIONS, ALERT_ACTION_LIST } from '../../pet/alertActions';
import HistoryPanel from './HistoryPanel';
import DataPanel from './DataPanel';
import { getAutostart, setAutostart } from '../../platform/autostart';
import { DEFAULT_ACTION_POOL } from '../../domain/types';
import type { AlertAction, ReminderConfig } from '../../domain/types';

const TEST_ALERT_KEY = 'pkj-water:test-alert';

function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 设置窗：喝水 / 提醒 / 桌面 / 数据
export default function SettingsApp() {
  const config = useAppStore((s) => s.config);
  const schedule = useAppStore((s) => s.schedule);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const updateSchedule = useAppStore((s) => s.updateSchedule);
  const [now, setNow] = useState(() => Date.now());
  const [autostartOn, setAutostartOn] = useState(false);
  const [autoMsg, setAutoMsg] = useState('');

  // 读取开机自启当前状态（仅桌面应用有效）
  useEffect(() => {
    void getAutostart().then(setAutostartOn);
  }, []);

  // 每秒刷新一次，用于"已暂停至 / 下次提醒"实时显示
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const r = config.reminder;
  const patchReminder = (patch: Partial<ReminderConfig>) =>
    updateConfig({ reminder: { ...config.reminder, ...patch } });

  const snoozeActive = schedule.snoozeUntil != null && schedule.snoozeUntil > now;

  const toggleAction = (a: AlertAction) => {
    const pool = r.actionPool;
    if (pool.includes(a)) {
      if (pool.length <= 1) return; // 至少保留一个动作
      patchReminder({ actionPool: pool.filter((x) => x !== a) });
    } else {
      // 保持默认动作池的顺序
      patchReminder({ actionPool: DEFAULT_ACTION_POOL.filter((x) => x === a || pool.includes(x)) });
    }
  };

  const pause = (ms: number) => {
    const until = Date.now() + ms;
    updateSchedule({ snoozeUntil: until, nextAt: until });
  };
  const pauseToTomorrow = () => {
    const d = new Date();
    d.setHours(24, 0, 0, 0);
    const until = d.getTime();
    updateSchedule({ snoozeUntil: until, nextAt: until });
  };
  const resume = () => updateSchedule({ snoozeUntil: null, nextAt: null });
  const testAlert = () => localStorage.setItem(TEST_ALERT_KEY, String(Date.now()));

  return (
    <div className="settings-app">
      <h1>皮卡丘喝水提醒</h1>

      <section>
        <h2>喝水设置</h2>
        <label className="field">
          <span>单杯量（ml）</span>
          <input
            type="number"
            min={50}
            max={1000}
            step={10}
            value={config.cupMl}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v > 0) updateConfig({ cupMl: v });
            }}
          />
        </label>
        <label className="field">
          <span>启用每日目标</span>
          <input
            type="checkbox"
            checked={config.goalEnabled}
            onChange={(e) => updateConfig({ goalEnabled: e.target.checked })}
          />
        </label>
        <label className="field">
          <span>每日目标（ml）</span>
          <input
            type="number"
            min={0}
            max={10000}
            step={50}
            value={config.dailyGoalMl}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 0) updateConfig({ dailyGoalMl: v });
            }}
          />
        </label>
      </section>

      <section>
        <h2>提醒设置</h2>
        <label className="field">
          <span>开启提醒</span>
          <input
            type="checkbox"
            checked={r.enabled}
            onChange={(e) => patchReminder({ enabled: e.target.checked })}
          />
        </label>
        <label className="field">
          <span>提醒间隔（分钟）</span>
          <input
            type="number"
            min={1}
            max={480}
            value={r.intervalMin}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 1) patchReminder({ intervalMin: Math.min(480, v) });
            }}
          />
        </label>
        <label className="field">
          <span>提醒时段</span>
          <span className="time-range">
            <input
              type="time"
              value={r.activeStart}
              onChange={(e) => {
                if (e.target.value) patchReminder({ activeStart: e.target.value });
              }}
            />
            <span>至</span>
            <input
              type="time"
              value={r.activeEnd}
              onChange={(e) => {
                if (e.target.value) patchReminder({ activeEnd: e.target.value });
              }}
            />
          </span>
        </label>
        <label className="field">
          <span>每日最多提醒（次）</span>
          <input
            type="number"
            min={1}
            max={100}
            value={r.dailyMaxReminders}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 1) {
                patchReminder({ dailyMaxReminders: Math.min(100, v) });
              }
            }}
          />
        </label>
        <label className="field">
          <span>达标后停止提醒</span>
          <input
            type="checkbox"
            checked={r.quietWhenGoalReached}
            onChange={(e) => patchReminder({ quietWhenGoalReached: e.target.checked })}
          />
        </label>
        <label className="field">
          <span>系统通知</span>
          <input
            type="checkbox"
            checked={r.systemNotification}
            onChange={(e) => patchReminder({ systemNotification: e.target.checked })}
          />
        </label>
        <label className="field">
          <span>叫声</span>
          <input
            type="checkbox"
            checked={r.soundEnabled}
            onChange={(e) => patchReminder({ soundEnabled: e.target.checked })}
          />
        </label>
        <label className="field">
          <span>语音播报「皮卡皮卡，主人快去喝水」</span>
          <input
            type="checkbox"
            checked={r.voiceEnabled}
            onChange={(e) => patchReminder({ voiceEnabled: e.target.checked })}
          />
        </label>

        <div className="field-col">
          <span>提醒动作（点选启用，至少保留一个）</span>
          <div className="chips">
            {ALERT_ACTION_LIST.map((a) => {
              const on = r.actionPool.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  className={`chip${on ? ' on' : ''}`}
                  onClick={() => toggleAction(a)}
                >
                  {ALERT_ACTIONS[a].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="btn-row">
          <button type="button" className="btn primary" onClick={testAlert}>
            立即测试提醒
          </button>
          <button type="button" className="btn" onClick={() => pause(30 * 60000)}>
            暂停 30 分钟
          </button>
          <button type="button" className="btn" onClick={pauseToTomorrow}>
            暂停到明天
          </button>
          {snoozeActive && (
            <button type="button" className="btn" onClick={resume}>
              恢复提醒
            </button>
          )}
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          {snoozeActive
            ? `已暂停至 ${fmtTime(schedule.snoozeUntil!)}`
            : !r.enabled
              ? '提醒已关闭'
              : schedule.nextAt
                ? `下一次提醒：${fmtTime(schedule.nextAt)}`
                : '今日暂无提醒安排'}
        </p>
      </section>

      <section>
        <h2>桌面设置</h2>
        <label className="field">
          <span>宠物大小（{Math.round(config.pet.scale * 100)}%）</span>
          <input
            type="range"
            min={0.75}
            max={1.5}
            step={0.05}
            value={config.pet.scale}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                const scale = Math.min(1.5, Math.max(0.75, v));
                updateConfig({ pet: { ...config.pet, scale } });
              }
            }}
          />
        </label>
        <label className="field">
          <span>开机自动启动</span>
          <input
            type="checkbox"
            checked={autostartOn}
            onChange={(e) => {
              const want = e.target.checked;
              void setAutostart(want).then((ok) => {
                if (ok) {
                  setAutostartOn(want);
                  setAutoMsg('');
                } else {
                  setAutoMsg('开机自启需要在桌面应用中使用');
                }
              });
            }}
          />
        </label>
        {autoMsg && <p className="muted">{autoMsg}</p>}
      </section>

      <section>
        <h2>近 7 天与今日明细</h2>
        <HistoryPanel now={now} />
      </section>

      <section>
        <h2>数据备份</h2>
        <DataPanel />
      </section>
    </div>
  );
}
