// 开机自启（tauri-plugin-autostart）；浏览器调试时返回占位值
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getAutostart(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { isEnabled } = await import('@tauri-apps/plugin-autostart');
    return await isEnabled();
  } catch {
    return false;
  }
}

export async function setAutostart(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const mod = await import('@tauri-apps/plugin-autostart');
    if (enabled) await mod.enable();
    else await mod.disable();
    return true;
  } catch {
    return false;
  }
}
