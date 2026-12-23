// 导出备份：Tauri 下用 Rust 命令写到桌面；浏览器调试时用 Blob 下载兜底
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function saveBackupFile(
  content: string,
  filename: string,
): Promise<{ ok: boolean; path?: string; error?: string }> {
  if (isTauri()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const path = await invoke<string>('save_backup', { content, filename });
      return { ok: true, path };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }
  // 浏览器兜底：触发下载
  try {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return { ok: true, path: filename };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
