// Tauri API 唯一入口；网页调试时为安全空实现（设计文档分层铁律 3）
import { LogicalSize, PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';

// 宠物窗基准尺寸（tauri.conf.json 中 pet 窗口的初始逻辑尺寸）
const PET_BASE_W = 240;
const PET_BASE_H = 300;
const ALERT_BOOST = 1.8; // 提醒时窗口放大倍数

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function startDragging(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}

// 按缩放系数调整宠物窗大小；以窗口中心为锚点，避免放大后跑出原来的位置
export async function applyPetScale(scale: number): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  const targetW = Math.round(PET_BASE_W * scale);
  const targetH = Math.round(PET_BASE_H * scale);

  const factor = await win.scaleFactor();
  const inner = await win.innerSize(); // 物理像素
  const pos = await win.innerPosition(); // 物理像素
  if (
    Math.abs(inner.width / factor - targetW) < 1 &&
    Math.abs(inner.height / factor - targetH) < 1
  ) {
    return;
  }

  await win.setSize(new LogicalSize(targetW, targetH));
  const dW = targetW * factor - inner.width;
  const dH = targetH * factor - inner.height;
  await win.setPosition(
    new PhysicalPosition(Math.round(pos.x - dW / 2), Math.round(pos.y - dH / 2)),
  );
}

// 收进托盘：隐藏宠物窗（进程仍在运行，提醒继续）
export async function hidePetWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().hide();
  } catch {
    // ignore
  }
}

// 从托盘重新显示宠物窗
export async function showPetWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().show();
  } catch {
    // ignore
  }
}

export interface SavedGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

// 提醒：窗口放大并移到主屏中央；返回原位置/尺寸（物理像素）用于结束时恢复
export async function enlargeForAlert(scale: number): Promise<SavedGeometry | null> {
  if (!isTauri()) return null;
  const { getCurrentWindow, primaryMonitor } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  try {
    const factor = await win.scaleFactor();
    const pos = await win.innerPosition();
    const size = await win.innerSize();
    const saved: SavedGeometry = { x: pos.x, y: pos.y, width: size.width, height: size.height };

    const targetW = Math.round(PET_BASE_W * scale * ALERT_BOOST);
    const targetH = Math.round(PET_BASE_H * scale * ALERT_BOOST);
    await win.setSize(new LogicalSize(targetW, targetH));

    const monitor = await primaryMonitor();
    if (monitor) {
      const cx = monitor.position.x + Math.round((monitor.size.width - targetW * factor) / 2);
      const cy = monitor.position.y + Math.round((monitor.size.height - targetH * factor) / 2);
      await win.setPosition(new PhysicalPosition(cx, cy));
    }
    return saved;
  } catch {
    return null;
  }
}

export async function restoreGeometry(saved: SavedGeometry | null): Promise<void> {
  if (!isTauri() || !saved) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    await win.setSize(new PhysicalSize(saved.width, saved.height));
    await win.setPosition(new PhysicalPosition(saved.x, saved.y));
  } catch {
    // 恢复失败不阻塞流程
  }
}

// 读取宠物窗当前位置（物理像素）；用于位置记忆
export async function getPetPosition(): Promise<{ x: number; y: number } | null> {
  if (!isTauri()) return null;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const pos = await getCurrentWindow().innerPosition();
    return { x: pos.x, y: pos.y };
  } catch {
    return null;
  }
}

// 恢复上次位置；若窗口已不在任何显示器的可见范围内则忽略（多屏拔插保护）
export async function restorePetPosition(pos: { x: number; y: number }): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow, availableMonitors } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    const monitors = await availableMonitors();
    const size = await win.innerSize();
    const visible = monitors.some(
      (m) =>
        pos.x + size.width > m.position.x &&
        pos.x < m.position.x + m.size.width &&
        pos.y + size.height > m.position.y &&
        pos.y < m.position.y + m.size.height,
    );
    if (!visible) return;
    await win.setPosition(new PhysicalPosition(Math.round(pos.x), Math.round(pos.y)));
  } catch {
    // ignore
  }
}
