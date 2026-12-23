import { describe, it, expect } from 'vitest';
import { addRecord, makeRecord, removeRecord, totalDrunk, cupCount } from '../drink';
import type { DayBucket } from '../types';

const empty = (): DayBucket => ({ dayKey: '2026-12-21', goalMl: 2000, records: [] });

describe('drink', () => {
  it('记录一杯：累计与杯数增加', () => {
    let b = empty();
    b = addRecord(b, makeRecord(250, 'pet', 1000, '2026-12-21'));
    expect(totalDrunk(b)).toBe(250);
    expect(cupCount(b)).toBe(1);
  });

  it('撤销后恢复', () => {
    let b = empty();
    const r1 = makeRecord(250, 'pet', 1000, '2026-12-21');
    const r2 = makeRecord(250, 'pet', 2000, '2026-12-21');
    b = addRecord(addRecord(b, r1), r2);
    b = removeRecord(b, r1.id);
    expect(totalDrunk(b)).toBe(250);
    expect(cupCount(b)).toBe(1);
    expect(b.records[0].id).toBe(r2.id);
  });

  it('记录 id 唯一', () => {
    const a = makeRecord(250, 'pet', 1, '2026-12-21');
    const b = makeRecord(250, 'pet', 1, '2026-12-21');
    expect(a.id).not.toBe(b.id);
  });
});
