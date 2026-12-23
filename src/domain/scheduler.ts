// 提醒调度器（设计文档 §4）：纯函数 + 可测试的状态迁移
import type { AlertAction, AppConfig, DayBucket, ScheduleState } from './types';
import { DEFAULT_ACTION_POOL, defaultSchedule, todayKey } from './types';
import { totalDrunk } from './drink';

const MIN_MS = 60000;
export const MISS_GRACE_MS = 5 * MIN_MS; // 迟到超过 5 分钟视为补发

function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map((v) => parseInt(v, 10));
  const hh = Number.isFinite(h) ? h : 0;
  const mm = Number.isFinite(m) ? m : 0;
  return hh * 60 + mm;
}

// 当天本地 00:00 的时间戳
function startOfDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// 当天某个 HH:MM 的本地时间戳
export function atTime(now: number, hhmm: string): number {
  return startOfDay(now) + parseHHMM(hhmm) * MIN_MS;
}

// 纯函数：根据当前状态计算下一次提醒时间（null = 今天不再提醒）
export function computeNextAt(
  now: number,
  config: AppConfig,
  schedule: ScheduleState,
  bucket: DayBucket,
): number | null {
  const r = config.reminder;
  if (!r.enabled) return null;
  if (schedule.snoozeUntil != null && schedule.snoozeUntil > now) return schedule.snoozeUntil;
  if (config.goalEnabled && r.quietWhenGoalReached && totalDrunk(bucket) >= config.dailyGoalMl) {
    return null;
  }
  if (schedule.firedCountToday >= r.dailyMaxReminders) return null;

  const start = atTime(now, r.activeStart);
  const end = atTime(now, r.activeEnd);
  const tomorrowStart = atTime(now + 24 * 60 * MIN_MS, r.activeStart);

  if (now < start) return start;
  if (now >= end) return tomorrowStart;

  const lastRecordAt = bucket.records.length
    ? Math.max(...bucket.records.map((x) => x.at))
    : 0;
  const anchor = Math.max(schedule.lastFiredAt ?? 0, lastRecordAt, start);
  let candidate = anchor + r.intervalMin * MIN_MS;
  if (candidate < now) candidate = now; // 错过的提醒合并为一次
  if (candidate >= end) return tomorrowStart;
  return candidate;
}

export interface TickResult {
  schedule: ScheduleState;
  changed: boolean;
  fire: boolean;
  missed: boolean;
  action: AlertAction | null;
}

// 状态迁移：每秒调用一次；到点返回 fire=true 并推进下一次提醒
export function tickSchedule(
  now: number,
  config: AppConfig,
  schedule: ScheduleState,
  bucket: DayBucket,
): TickResult {
  const today = todayKey(new Date(now));
  let s: ScheduleState = schedule;
  let changed = false;

  // 跨天重置（保留动作轮换指针与仍有效的暂停）
  if (s.dayKey !== today) {
    s = {
      ...defaultSchedule(),
      dayKey: today,
      actionIndex: s.actionIndex,
      snoozeUntil: s.snoozeUntil != null && s.snoozeUntil > now ? s.snoozeUntil : null,
    };
    changed = true;
  }

  // 没有安排下一次 → 计算（结果不变则不算变更，避免空写）
  let nextAt = s.nextAt;
  if (nextAt == null) {
    const computed = computeNextAt(now, config, s, bucket);
    if (computed != null) {
      nextAt = computed;
      s = { ...s, nextAt };
      changed = true;
    }
  }

  if (nextAt != null && now >= nextAt) {
    const start = atTime(now, config.reminder.activeStart);
    const end = atTime(now, config.reminder.activeEnd);
    const inWindow = now >= start && now < end;

    if (!inWindow) {
      // 已过提醒时段：不补发，直接重算（推到下一个时段）
      const computed = computeNextAt(now, config, s, bucket);
      return {
        schedule: { ...s, nextAt: computed },
        changed: true,
        fire: false,
        missed: false,
        action: null,
      };
    }

    const late = now - nextAt;
    const missed = late > MISS_GRACE_MS;
    const pool = config.reminder.actionPool.length
      ? config.reminder.actionPool
      : DEFAULT_ACTION_POOL;
    const action = pool[s.actionIndex % pool.length];

    const fired: ScheduleState = {
      ...s,
      firedCountToday: s.firedCountToday + 1,
      lastFiredAt: now,
      missedCount: s.missedCount + (missed ? 1 : 0),
      actionIndex: s.actionIndex + 1,
    };
    const next = computeNextAt(now, config, fired, bucket);
    return { schedule: { ...fired, nextAt: next }, changed: true, fire: true, missed, action };
  }

  return { schedule: s, changed, fire: false, missed: false, action: null };
}
