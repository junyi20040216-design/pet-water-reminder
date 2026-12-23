// 托盘：悬停提示（invoke 到 Rust）+ 托盘菜单"记录一杯"事件
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function setTrayTooltip(text: string): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_tray_tooltip', { text });
  } catch {
    // 托盘不可用时忽略
  }
}

export async function listenTrayRecord(handler: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  try {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen('tray-record', () => handler());
    return unlisten;
  } catch {
    return () => {};
  }
}

// 托盘"显示皮卡丘"：把收进托盘的宠物窗请回来
export async function listenTrayShowPet(handler: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  try {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen('tray-show-pet', () => handler());
    return unlisten;
  } catch {
    return () => {};
  }
}
