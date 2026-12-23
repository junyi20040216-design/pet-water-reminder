import { describe, it, expect } from 'vitest';
import { computeNextAt, tickSchedule } from '../scheduler';
import { defaultConfig, defaultSchedule, todayKey } from '../types';
import type { AppConfig, DayBucket, ScheduleState } from '../types';

// 本地时间构造：2026-12-21 12:30 → 时间戳
function at(h: number, mi = 0, day = 21): number {
  return new Date(2026, 11, day, h, mi, 0, 0).getTime();
}

function makeBucket(records: { at: number; amountMl: number }[] = []): DayBucket {
  return {
    dayKey: '2026-12-21',
    goalMl: 2000,
    records: records.map((r, i) => ({
      id: `r${i}`,
      at: r.at,
      amountMl: r.amountMl,
      source: 'pet' as const,
      dayKey: '2026-12-21',
    })),
  };
}

function makeSchedule(now: number, patch: Partial<ScheduleState> = {}): ScheduleState {
  return { ...defaultSchedule(), dayKey: todayKey(new Date(now)), ...patch };
}

const cfg = (): AppConfig => defaultConfig();

describe('computeNextAt', () => {
  it('时段外（22:30）→ 推到次日 09:00', () => {
    const now = at(22, 30);
    expect(computeNextAt(now, cfg(), makeSchedule(now), makeBucket())).toBe(at(9, 0, 22));
  });

  it('时段前（08:00）→ 今天 09:00', () => {
    const now = at(8, 0);
    expect(computeNextAt(now, cfg(), makeSchedule(now), makeBucket())).toBe(at(9, 0));
  });

  it('首次中午 12:00 → 立即提醒（候选已过期则取 now）', () => {
    const now = at(12, 0);
    expect(computeNextAt(now, cfg(), makeSchedule(now), makeBucket())).toBe(now);
  });

  it('以最近记录时间为锚点：11:30 喝过 → 12:30 再提醒', () => {
    const now = at(12, 0);
    const bucket = makeBucket([{ at: at(11, 30), amountMl: 250 }]);
    expect(computeNextAt(now, cfg(), makeSchedule(now), bucket)).toBe(at(12, 30));
  });

  it('锚点 + 间隔超过时段结束 → 次日 09:00', () => {
    const now = at(20, 30);
    const bucket = makeBucket([{ at: at(20, 0), amountMl: 250 }]);
    expect(computeNextAt(now, cfg(), makeSchedule(now), bucket)).toBe(at(9, 0, 22));
  });

  it('达标后（quietWhenGoalReached）→ null', () => {
    const now = at(12, 0);
    const bucket = makeBucket([{ at: at(10, 0), amountMl: 2000 }]);
    expect(computeNextAt(now, cfg(), makeSchedule(now), bucket)).toBeNull();
  });

  it('每日上限用尽 → null', () => {
    const now = at(12, 0);
    const s = makeSchedule(now, { firedCountToday: 10 });
    expect(computeNextAt(now, cfg(), s, makeBucket())).toBeNull();
  });

  it('暂停中 → snoozeUntil', () => {
    const now = at(12, 0);
    const until = at(12, 30);
    const s = makeSchedule(now, { snoozeUntil: until });
    expect(computeNextAt(now, cfg(), s, makeBucket())).toBe(until);
  });

  it('关闭提醒 → null', () => {
    const c = cfg();
    c.reminder.enabled = false;
    const now = at(12, 0);
    expect(computeNextAt(now, c, makeSchedule(now), makeBucket())).toBeNull();
  });
});

describe('tickSchedule', () => {
  it('首次中午：触发一次，动作取池首并轮换指针', () => {
    const now = at(12, 0);
    const res = tickSchedule(now, cfg(), makeSchedule(now), makeBucket());
    expect(res.fire).toBe(true);
    expect(res.missed).toBe(false);
    expect(res.action).toBe('discharge');
    expect(res.schedule.firedCountToday).toBe(1);
    expect(res.schedule.actionIndex).toBe(1);
    expect(res.schedule.lastFiredAt).toBe(now);
    expect(res.schedule.nextAt).toBe(at(13, 0));
  });

  it('连续触发动作按池顺序轮换', () => {
    const now = at(12, 0);
    const r1 = tickSchedule(now, cfg(), makeSchedule(now), makeBucket());
    const r2 = tickSchedule(
      r1.schedule.nextAt!,
      cfg(),
      r1.schedule,
      makeBucket([{ at: now, amountMl: 250 }]),
    );
    expect(r2.fire).toBe(true);
    expect(r2.action).toBe('cry');
    expect(r2.schedule.actionIndex).toBe(2);
  });

  it('迟到超过 5 分钟：只补一次并标记 missed（睡眠 3 小时醒来）', () => {
    const now = at(15, 0);
    const s = makeSchedule(now, { nextAt: at(12, 0), lastFiredAt: at(11, 0), firedCountToday: 1 });
    const res = tickSchedule(now, cfg(), s, makeBucket());
    expect(res.fire).toBe(true);
    expect(res.missed).toBe(true);
    expect(res.schedule.firedCountToday).toBe(2);
    expect(res.schedule.nextAt).toBe(at(16, 0)); // now + 间隔，不连续轰炸
  });

  it('已过提醒时段：不补发，推到次日 09:00', () => {
    const now = at(22, 0);
    const s = makeSchedule(now, { nextAt: at(20, 50), lastFiredAt: at(19, 50), firedCountToday: 3 });
    const res = tickSchedule(now, cfg(), s, makeBucket());
    expect(res.fire).toBe(false);
    expect(res.schedule.firedCountToday).toBe(3);
    expect(res.schedule.nextAt).toBe(at(9, 0, 22));
  });

  it('跨天重置当天计数，保留动作轮换指针', () => {
    const now = at(9, 30);
    const s: ScheduleState = {
      ...defaultSchedule(),
      dayKey: '2026-12-20',
      firedCountToday: 5,
      actionIndex: 3,
      lastFiredAt: at(20, 0, 20),
      nextAt: at(21, 0, 20),
    };
    const res = tickSchedule(now, cfg(), s, makeBucket());
    expect(res.changed).toBe(true);
    expect(res.schedule.dayKey).toBe('2026-12-21');
    expect(res.schedule.firedCountToday).toBe(0);
    expect(res.schedule.actionIndex).toBe(3);
    expect(res.fire).toBe(false);
    expect(res.schedule.nextAt).toBe(at(10, 0)); // 09:00 + 60 分钟
  });

  it('达标后不再安排提醒', () => {
    const now = at(15, 0);
    const bucket = makeBucket([{ at: at(14, 0), amountMl: 2000 }]);
    const res = tickSchedule(now, cfg(), makeSchedule(now), bucket);
    expect(res.fire).toBe(false);
    expect(res.schedule.nextAt).toBeNull();
  });

  it('暂停到期后恢复触发', () => {
    const now = at(12, 31);
    const s = makeSchedule(now, { nextAt: at(12, 30), snoozeUntil: at(12, 30) });
    const res = tickSchedule(now, cfg(), s, makeBucket());
    expect(res.fire).toBe(true);
  });
});
