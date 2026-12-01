use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, State,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::Color,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use transcribe_rs::onnx::Quantization;
use transcribe_rs::onnx::parakeet::{ParakeetModel, ParakeetParams};

pub struct SttState {
    pub model: Arc<Mutex<Option<ParakeetModel>>>,
}

fn toggle_main_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        eprintln!("Main window is unavailable from the system tray.");
        return;
    };

    match window.is_visible() {
        Ok(true) => {
            if let Err(error) = window.hide() {
                eprintln!("Failed to hide the main window: {error}");
            }
        }
        Ok(false) => {
            if let Err(error) = window.show().and_then(|_| window.set_focus()) {
                eprintln!("Failed to show the main window: {error}");
            }
        }
        Err(error) => eprintln!("Failed to check main window visibility: {error}"),
    }
}

#[tauri::command]
async fn load_parakeet_model(
    app: AppHandle,
    state: State<'_, SttState>,
    model_folder: String, // e.g. "parakeet-v3-int8"
) -> Result<String, String> {
    let model_dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("models")
        .join(&model_folder);

    if !model_dir.exists() {
        return Err(format!("Model directory not found at {:?}", model_dir));
    }

    let model_arc = state.model.clone();

    tokio::task::spawn_blocking(move || {
        let loaded = ParakeetModel::load(&model_dir, &Quantization::Int8)
            .map_err(|e| format!("Failed to load Parakeet ONNX model: {}", e))?;

        let mut guard = model_arc
            .lock()
            .map_err(|_| "STT mutex poisoned".to_string())?;
        *guard = Some(loaded);

        Ok::<String, String>(format!("Loaded {}", model_folder))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn transcribe_audio(
    state: State<'_, SttState>,
    samples: Vec<f32>, // 16kHz mono float32 samples (-1.0 to 1.0)
) -> Result<String, String> {
    let model_arc = state.model.clone();

    tokio::task::spawn_blocking(move || {
        let mut guard = model_arc
            .lock()
            .map_err(|_| "STT mutex poisoned".to_string())?;
        let model = guard
            .as_mut()
            .ok_or_else(|| "Model is not loaded yet".to_string())?;

        let result = model
            .transcribe_with(&samples, &ParakeetParams::default())
            .map_err(|e| format!("Inference error: {}", e))?;

        Ok::<String, String>(result.text)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let voice_shortcut = Shortcut::new(Some(Modifiers::CONTROL), Code::KeyW);
    let approve_shortcut = Shortcut::new(
        Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
        Code::KeyY,
    );
    let deny_shortcut = Shortcut::new(
        Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
        Code::KeyN,
    );

    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }

                    if shortcut == &voice_shortcut {
                        if let Err(error) = app.emit("voice-hotkey", ()) {
                            eprintln!("Failed to notify frontend about Ctrl+W: {error}");
                        }
                    } else if shortcut == &approve_shortcut {
                        if let Err(error) = app.emit("tool-approval-hotkey", "approve") {
                            eprintln!("Failed to notify frontend about approval: {error}");
                        }
                    } else if shortcut == &deny_shortcut {
                        if let Err(error) = app.emit("tool-approval-hotkey", "deny") {
                            eprintln!("Failed to notify frontend about denial: {error}");
                        }
                    }
                })
                .build(),
        )
        .manage(SttState {
            model: Arc::new(Mutex::new(None)),
        })
        .invoke_handler(tauri::generate_handler![
            load_parakeet_model,
            transcribe_audio
        ])
        .setup(|app| {
            app.global_shortcut().register("CTRL+W")?;
            app.global_shortcut().register("CTRL+ALT+SHIFT+Y")?;
            app.global_shortcut().register("CTRL+ALT+SHIFT+N")?;

            let toggle_item =
                MenuItem::with_id(app, "toggle-window", "Show/Hide Mitter", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Mitter", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &quit_item])?;
            let icon = app
                .default_window_icon()
                .cloned()
                .ok_or_else(|| std::io::Error::other("Default application icon is missing"))?;

            TrayIconBuilder::new()
                .icon(icon)
                .tooltip("Mitter")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "toggle-window" => toggle_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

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
