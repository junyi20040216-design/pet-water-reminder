// 饮水记录操作（设计文档 §3）：纯函数，便于测试
import type { DayBucket, DrinkRecord } from './types';

function newId(now: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `r-${now}-${Math.random().toString(36).slice(2, 10)}`;
}

export function makeRecord(
  amountMl: number,
  source: DrinkRecord['source'],
  now: number,
  dayKey: string,
): DrinkRecord {
  return { id: newId(now), at: now, amountMl, source, dayKey };
}

export function addRecord(bucket: DayBucket, record: DrinkRecord): DayBucket {
  return { ...bucket, records: [...bucket.records, record] };
}

export function removeRecord(bucket: DayBucket, id: string): DayBucket {
  return { ...bucket, records: bucket.records.filter((r) => r.id !== id) };
}

export function totalDrunk(bucket: DayBucket): number {
  return bucket.records.reduce((s, r) => s + r.amountMl, 0);
}

export function cupCount(bucket: DayBucket): number {
  return bucket.records.length;
}
