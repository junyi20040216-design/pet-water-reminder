import { describe, it, expect } from 'vitest';
import { parseBackup } from '../storage';

describe('parseBackup', () => {
  it('接受合法的本应用备份', () => {
    const json = JSON.stringify({
      app: 'pkj-water',
      schemaVersion: 1,
      exportedAt: 1,
      config: { schemaVersion: 1 },
      schedule: {},
      days: [{ dayKey: '2026-12-21', goalMl: 2000, records: [] }],
    });
    const res = parseBackup(json);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.days.length).toBe(1);
  });

  it('拒绝损坏的 JSON', () => {
    const res = parseBackup('{ not json');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('JSON');
  });

  it('拒绝非本应用的文件', () => {
    const res = parseBackup(JSON.stringify({ app: 'other', days: [] }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('不是本应用');
  });

  it('拒绝缺少记录数据的文件', () => {
    const res = parseBackup(JSON.stringify({ app: 'pkj-water' }));
    expect(res.ok).toBe(false);
  });
});
