use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WindowEvent};

fn show_settings(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

// 前端把"今日已喝"同步到托盘悬停提示
#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
}

// 导出备份：保存到用户桌面（桌面不存在则存用户目录），返回保存路径
#[tauri::command]
fn save_backup(content: String, filename: String) -> Result<String, String> {
    let home = std::env::var("USERPROFILE").map_err(|e| e.to_string())?;
    let desktop = std::path::Path::new(&home).join("Desktop");
    let dir = if desktop.is_dir() {
        desktop
    } else {
        std::path::PathBuf::from(&home)
    };
    let safe: String = filename
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    let name = if safe.is_empty() {
        "pikachu-water-backup.json".to_string()
    } else {
        safe
    };
    let path = dir.join(name);
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

// 打开设置窗（宠物窗右键菜单）
#[tauri::command]
fn open_settings(app: AppHandle) {
    show_settings(&app);
}

// 退出应用（宠物窗右键菜单）
#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // 已有一实例在运行：唤起宠物窗并通知前端退出"收进托盘"状态
            if let Some(w) = app.get_webview_window("pet") {
                let _ = w.show();
                let _ = w.set_focus();
            }
            let _ = app.emit("tray-show-pet", ());
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let record_item = MenuItemBuilder::with_id("record_cup", "记录一杯").build(app)?;
            let show_pet_item = MenuItemBuilder::with_id("show_pet", "显示皮卡丘").build(app)?;
            let show_settings_item =
                MenuItemBuilder::with_id("show_settings", "打开设置").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "退出").build(app)?;
            let menu = MenuBuilder::new(app)
                .item(&record_item)
                .item(&show_pet_item)
                .item(&show_settings_item)
                .item(&quit_item)
                .build()?;

            let mut tray = TrayIconBuilder::with_id("main")
                .menu(&menu)
                .tooltip("皮卡丘喝水提醒")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "record_cup" => {
                        // 通知宠物窗记录一杯（无需打开窗口）
                        let _ = app.emit("tray-record", ());
                    }
                    "show_pet" => {
                        // 把收进托盘的皮卡丘请回来
                        if let Some(w) = app.get_webview_window("pet") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                        let _ = app.emit("tray-show-pet", ());
                    }
                    "show_settings" => show_settings(app),
                    "quit" => app.exit(0),
                    _ => {}
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_tray_tooltip,
            save_backup,
            open_settings,
            quit_app
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // 关闭 = 收进托盘（退出走托盘菜单）
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
