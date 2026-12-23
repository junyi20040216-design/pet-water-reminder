// 领域类型（设计文档 §3）

export type ISODate = string; // "2026-12-21"（本地时区日期，作为 dayKey）
export type ISOInstant = number; // Date.now() 毫秒时间戳

export interface DrinkRecord {
  id: string; // crypto.randomUUID()
  at: ISOInstant; // 记录时刻
  amountMl: number; // 本次饮水量（默认=单杯量）
  source: 'pet' | 'reminder' | 'tray' | 'settings';
  dayKey: ISODate;
}

export interface DayBucket {
  dayKey: ISODate;
  goalMl: number; // 当天生效的目标（目标改了不影响历史）
  records: DrinkRecord[];
}

export type AlertAction =
  | 'discharge'
  | 'cry'
  | 'stomp'
  | 'spin'
  | 'roll'
  | 'cup'
  | 'idea'
  | 'dance';

export interface ReminderConfig {
  enabled: boolean;
  intervalMin: number; // 默认 60
  activeStart: string; // "09:00"
  activeEnd: string; // "21:00"
  dailyMaxReminders: number; // 默认 10
  quietWhenGoalReached: boolean; // 默认 true
  systemNotification: boolean; // 默认 true
  soundEnabled: boolean; // 叫声，默认 true
  voiceEnabled: boolean; // 语音，默认 true
  actionPool: AlertAction[]; // 默认全部 8 个
}

export interface AppConfig {
  schemaVersion: 1;
  cupMl: number; // 单杯量，默认 250
  dailyGoalMl: number; // 默认 2000（成年男性医学建议）
  goalEnabled: boolean; // 默认 true
  reminder: ReminderConfig;
  pet: { scale: number };
}

export interface ScheduleState {
  dayKey: ISODate;
  nextAt: ISOInstant | null; // null = 今天不再提醒
  lastFiredAt: ISOInstant | null;
  firedCountToday: number;
  actionIndex: number; // 动作池轮换指针（跨天不重置）
  snoozeUntil: ISOInstant | null; // 暂停截止时间
  missedCount: number;
}

export const DEFAULT_ACTION_POOL: AlertAction[] = [
  'discharge',
  'cry',
  'stomp',
  'spin',
  'roll',
  'cup',
  'idea',
  'dance',
];

export function defaultConfig(): AppConfig {
  return {
    schemaVersion: 1,
    cupMl: 250,
    dailyGoalMl: 2000,
    goalEnabled: true,
    reminder: {
      enabled: true,
      intervalMin: 60,
      activeStart: '09:00',
      activeEnd: '21:00',
      dailyMaxReminders: 10,
      quietWhenGoalReached: true,
      systemNotification: true,
      soundEnabled: true,
      voiceEnabled: true,
      actionPool: [...DEFAULT_ACTION_POOL],
    },
    pet: { scale: 1 },
  };
}

export function todayKey(now: Date = new Date()): ISODate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultSchedule(): ScheduleState {
  return {
    dayKey: todayKey(),
    nextAt: null,
    lastFiredAt: null,
    firedCountToday: 0,
    actionIndex: 0,
    snoozeUntil: null,
    missedCount: 0,
  };
}
