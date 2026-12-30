#[cfg(desktop)]
use tauri::Manager;
use tauri::WebviewWindow;
#[cfg(not(target_os = "macos"))]
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
fn appearance(window: WebviewWindow, dark: bool, mode: &str) -> tauri::Result<()> {
    use tauri::window::Color;
    #[cfg(mobile)]
    let _ = mode;
    let color = if dark { Color(12, 12, 14, 255) } else { Color(243, 243, 244, 255) };
    #[cfg(target_os = "android")]
    window.with_webview(move |webview| {
        webview.jni_handle().exec(move |env, activity, _| {
            if !activity.is_null()
                && env.call_method(activity, "setBarAppearance", "(Z)V", &[dark.into()]).is_err()
            {
                let _ = env.exception_clear();
            }
        });
    })?;
    window.set_background_color(Some(color))?;
    #[cfg(desktop)]
    window.set_theme(match mode {
        "dark" => Some(tauri::Theme::Dark),
        "light" => Some(tauri::Theme::Light),
        _ => None,
    })?;
    Ok(())
}

#[tauri::command]
fn open_link(app: tauri::AppHandle, url: String) -> Result<(), String> {
    const SCHOOL: &str = "https://ehallxgdt.swu.edu.cn/xsfwdt/sys/xggzptapp/index.do";
    if url != SCHOOL && !url.starts_with("https://github.com/rebornnight/run-helper/releases/") {
        return Err("无法打开此链接".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
#[tauri::command]
#[allow(deprecated)]
fn remind() -> Result<(), String> {
    use objc2_foundation::{NSString, NSUserNotification, NSUserNotificationCenter};
    let notice = NSUserNotification::new();
    notice.setTitle(Some(&NSString::from_str("栖迹 · 查寝提醒")));
    notice.setInformativeText(Some(&NSString::from_str("请打开学校学工平台，检查今天的签到状态。")));
    NSUserNotificationCenter::defaultUserNotificationCenter().deliverNotification(&notice);
    Ok(())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
fn remind(app: tauri::AppHandle) -> Result<(), String> {
    app.notification().builder()
        .title("栖迹 · 查寝提醒")
        .body("请打开学校学工平台，检查今天的签到状态。")
        .show().map_err(|e| e.to_string())
}

#[cfg(desktop)]
fn restore(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
fn tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{CheckMenuItem, Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    use tauri_plugin_autostart::ManagerExt;

    let show = MenuItem::with_id(app, "show", "打开栖迹", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let auto = CheckMenuItem::with_id(app, "auto", "登录时启动", true,
        app.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &auto, &quit])?;
    TrayIconBuilder::with_id("qiji")
        .icon(app.default_window_icon().expect("缺少应用图标").clone())
        .tooltip("栖迹")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "show" => restore(app),
            "quit" => app.exit(0),
            "auto" => {
                let service = app.autolaunch();
                let checked = auto.is_checked().unwrap_or(false);
                let changed = if checked { service.enable() } else { service.disable() };
                if changed.is_err() {
                    let _ = auto.set_checked(service.is_enabled().unwrap_or(false));
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|icon, event| {
            if matches!(event, TrayIconEvent::Click {
                button: MouseButton::Left, button_state: MouseButtonState::Up, ..
            }) {
                restore(icon.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| restore(app)))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .setup(|app| {
            // 没有托盘宿主时仍允许正常关闭，避免隐藏后无法恢复。
            if tray(app).is_ok() && !cfg!(target_os = "linux") {
                let main = app.get_webview_window("main").unwrap();
                let hide = main.clone();
                main.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        if hide.hide().is_ok() { api.prevent_close(); }
                    }
                });
            }
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = webview.window().show();
            }
        });
    #[cfg(not(target_os = "macos"))]
    let builder = builder.plugin(tauri_plugin_notification::init());
    builder
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![appearance, open_link, remind])
        .run(tauri::generate_context!())
        .expect("栖迹启动失败");
}
