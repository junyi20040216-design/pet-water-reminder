// 宠物窗右键菜单（Tauri 原生菜单，弹出在鼠标位置）；浏览器调试时不显示
export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface PetMenuHandlers {
  cupMl: number;
  onDrink: () => void;
  onHideToTray: () => void;
  onOpenSettings: () => void;
  onQuit: () => void;
}

interface MenuHandle {
  popup: () => Promise<void>;
}

// 保持菜单句柄引用直到下次弹出（Tauri 菜单对象宿主在 Rust 侧）
let currentMenu: MenuHandle | null = null;

export async function showPetMenu(handlers: PetMenuHandlers): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { Menu } = await import('@tauri-apps/api/menu');
    const menu = await Menu.new({
      items: [
        { id: 'drink', text: `喝了 +${handlers.cupMl}ml`, action: handlers.onDrink },
        { id: 'hide', text: '收进托盘（保留提醒）', action: handlers.onHideToTray },
        { id: 'settings', text: '打开设置', action: handlers.onOpenSettings },
        { id: 'quit', text: '退出皮卡丘', action: handlers.onQuit },
      ],
    });
    currentMenu = menu;
    await currentMenu.popup();
  } catch {
    // 菜单弹出失败时忽略
  }
}
