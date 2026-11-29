use tauri::{window::Color, Manager, PhysicalPosition};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                // 1. Force WebView2 surface to be truly transparent on Windows
                let _ = window.set_background_color(Some(Color(0, 0, 0, 0)));

                // 2. Center horizontally at y = 0 (flush with top bezel)
                if let Ok(Some(monitor)) = window.current_monitor() {
                    let screen_size = monitor.size();
                    let window_size = window.outer_size().unwrap_or(tauri::PhysicalSize {
                        width: 390,
                        height: 620,
                    });

                    let x = (screen_size.width as i32 - window_size.width as i32) / 2;
                    let y = 0;

                    let _ = window.set_position(PhysicalPosition::new(x, y));
                }

                let _ = window.show();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}