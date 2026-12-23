// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest';
import { defaultConfig, defaultSchedule, todayKey } from '../../domain/types';
import type { useAppStore as UseAppStore } from '../useAppStore';

// Node 26 的实验性 localStorage 在 jsdom 里是 undefined，这里用内存桩替代
const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  get length() {
    return mem.size;
  },
  clear: () => {
    mem.clear();
  },
  getItem: (k: string) => mem.get(k) ?? null,
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  removeItem: (k: string) => {
    mem.delete(k);
  },
  setItem: (k: string, v: string) => {
    mem.set(k, String(v));
  },
});

let useAppStore: typeof UseAppStore;

beforeAll(async () => {
  useAppStore = (await import('../useAppStore')).useAppStore;
});

function reset() {
  mem.clear();
  useAppStore.setState({
    config: defaultConfig(),
    today: { dayKey: todayKey(), goalMl: 2000, records: [] },
    schedule: defaultSchedule(),
    petState: 'idle',
    alert: null,
    lastRecord: null,
    undoStack: [],
  });
}

describe('多步撤销', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    reset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('连续记录 3 次后可逐步撤销回 0', () => {
    const st = useAppStore.getState();
    st.recordDrink('pet');
    st.recordDrink('pet');
    st.recordDrink('pet');
    expect(useAppStore.getState().today.records.length).toBe(3);
    expect(useAppStore.getState().undoStack.length).toBe(3);

    useAppStore.getState().undoLastRecord();
    expect(useAppStore.getState().today.records.length).toBe(2);
    useAppStore.getState().undoLastRecord();
    expect(useAppStore.getState().today.records.length).toBe(1);
    useAppStore.getState().undoLastRecord();
    expect(useAppStore.getState().today.records.length).toBe(0);
    expect(useAppStore.getState().lastRecord).toBeNull();
    expect(useAppStore.getState().undoStack.length).toBe(0);
  });

  it('5 秒后撤销窗口关闭、栈清空', () => {
    useAppStore.getState().recordDrink('pet');
    expect(useAppStore.getState().undoStack.length).toBe(1);
    vi.advanceTimersByTime(5001);
    expect(useAppStore.getState().lastRecord).toBeNull();
    expect(useAppStore.getState().undoStack.length).toBe(0);
  });

  it('撤销会顺延 5 秒窗口，旧计时器不会提前清空', () => {
    const st = useAppStore.getState();
    st.recordDrink('pet');
    st.recordDrink('pet');
    vi.advanceTimersByTime(4000);
    useAppStore.getState().undoLastRecord();
    vi.advanceTimersByTime(4000);
    expect(useAppStore.getState().lastRecord).not.toBeNull();
    expect(useAppStore.getState().today.records.length).toBe(1);
    vi.advanceTimersByTime(1500);
    expect(useAppStore.getState().lastRecord).toBeNull();
    expect(useAppStore.getState().undoStack.length).toBe(0);
  });
});
