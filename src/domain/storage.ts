// localStorage 封装：按天分桶、容错回落默认值（设计文档 §3）
import type { AppConfig, DayBucket, ISODate, ScheduleState } from './types';
import { defaultConfig, defaultSchedule, todayKey } from './types';

const PREFIX = 'pkj-water:';
const K_CONFIG = `${PREFIX}config`;
const K_SCHEDULE = `${PREFIX}schedule`;
const K_DAYS = `${PREFIX}days`;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

// 读取失败 / 缺字段一律回落默认值（设计文档约定 5）
export function loadConfig(): AppConfig {
  const stored = readJson<Partial<AppConfig>>(K_CONFIG);
  const def = defaultConfig();
  if (!stored) return def;
  return {
    ...def,
    ...stored,
    reminder: { ...def.reminder, ...(stored.reminder ?? {}) },
    pet: { ...def.pet, ...(stored.pet ?? {}) },
  };
}

export function saveConfig(config: AppConfig): void {
  writeJson(K_CONFIG, config);
}

export function loadSchedule(): ScheduleState {
  const stored = readJson<Partial<ScheduleState>>(K_SCHEDULE);
  const def = defaultSchedule();
  if (!stored) return def;
  const merged = { ...def, ...stored };
  if (merged.dayKey !== todayKey()) {
    // 跨天：重置当天计数；nextAt 由调度器（P1）重算
    const fresh = defaultSchedule();
    fresh.actionIndex = merged.actionIndex;
    fresh.snoozeUntil = merged.snoozeUntil;
    return fresh;
  }
  return merged;
}

export function saveSchedule(state: ScheduleState): void {
  writeJson(K_SCHEDULE, state);
}

function dayKeyOf(key: ISODate): string {
  return `${PREFIX}day:${key}`;
}

export function loadDay(dayKey: ISODate, goalMl: number): DayBucket {
  const stored = readJson<Partial<DayBucket>>(dayKeyOf(dayKey));
  if (stored && Array.isArray(stored.records)) {
    return {
      dayKey,
      goalMl: stored.goalMl ?? goalMl,
      records: stored.records.filter(
        (r): r is DayBucket['records'][number] =>
          !!r && typeof r.amountMl === 'number' && typeof r.at === 'number',
      ),
    };
  }
  return { dayKey, goalMl, records: [] };
}

export function saveDay(bucket: DayBucket): void {
  writeJson(dayKeyOf(bucket.dayKey), bucket);
  const days = listDays();
  if (!days.includes(bucket.dayKey)) {
    days.push(bucket.dayKey);
    days.sort();
    writeJson(K_DAYS, days);
  }
}

export function listDays(): ISODate[] {
  const days = readJson<ISODate[]>(K_DAYS);
  return Array.isArray(days) ? days : [];
}

export function exportAll(): string {
  const days = listDays()
    .map((k) => readJson<DayBucket>(dayKeyOf(k)))
    .filter((d): d is DayBucket => !!d);
  return JSON.stringify(
    {
      app: 'pkj-water',
      schemaVersion: 1,
      exportedAt: Date.now(),
      config: loadConfig(),
      schedule: loadSchedule(),
      days,
    },
    null,
    2,
  );
}

export interface BackupFile {
  app: string;
  schemaVersion: number;
  exportedAt?: number;
  config?: unknown;
  schedule?: unknown;
  days: DayBucket[];
}

// 校验备份文件（纯函数，便于测试）：只做结构校验，不碰 localStorage
export function parseBackup(
  json: string,
): { ok: true; data: BackupFile } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'JSON 解析失败，文件可能已损坏' };
  }
  if (!data || typeof data !== 'object') {
    return { ok: false, error: '文件内容不是有效的备份' };
  }
  const d = data as Partial<BackupFile>;
  if (d.app !== 'pkj-water') {
    return { ok: false, error: '不是本应用导出的备份文件' };
  }
  if (!Array.isArray(d.days)) {
    return { ok: false, error: '备份文件缺少记录数据' };
  }
  return {
    ok: true,
    data: {
      app: 'pkj-water',
      schemaVersion: typeof d.schemaVersion === 'number' ? d.schemaVersion : 1,
      exportedAt: d.exportedAt,
      config: d.config,
      schedule: d.schedule,
      days: d.days,
    },
  };
}

// 导入：校验通过才整体覆盖；导入前自动备份当前数据
export function importAll(json: string): { ok: boolean; error?: string } {
  const parsed = parseBackup(json);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const { data } = parsed;

  try {
    localStorage.setItem(`${PREFIX}backup`, exportAll());
  } catch {
    // 备份失败不阻塞导入
  }

  if (data.config) writeJson(K_CONFIG, data.config);
  if (data.schedule) writeJson(K_SCHEDULE, data.schedule);
  localStorage.removeItem(K_DAYS);
  const keys: string[] = [];
  for (const d of data.days) {
    if (d && typeof d.dayKey === 'string' && Array.isArray(d.records)) {
      writeJson(dayKeyOf(d.dayKey), d);
      keys.push(d.dayKey);
    }
  }
  keys.sort();
  writeJson(K_DAYS, keys);
  return { ok: true };
}

export function clearAll(): void {
  localStorage.removeItem(K_CONFIG);
  localStorage.removeItem(K_SCHEDULE);
  for (const k of listDays()) localStorage.removeItem(dayKeyOf(k));
  localStorage.removeItem(K_DAYS);
}
