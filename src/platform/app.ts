// 应用级操作：打开设置窗 / 退出（调用 Rust 命令）；浏览器调试时为空实现
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function openSettingsWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_settings');
  } catch {
    // ignore
  }
}

export async function quitApp(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('quit_app');
  } catch {
    // ignore
  }
}
