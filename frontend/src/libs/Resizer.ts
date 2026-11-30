import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";

async function resizeNotch(width: number, height: number): Promise<boolean> {
  try {
    const appWindow = getCurrentWindow();
    await appWindow.setSize(new LogicalSize(width, height));
    return true;
  } catch (error) {
    console.error("Failed to resize notch:", error);
    return false;
  }
}

export default resizeNotch;