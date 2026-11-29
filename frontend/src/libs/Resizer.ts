import { getCurrentWindow, currentMonitor } from "@tauri-apps/api/window";
import { LogicalSize, LogicalPosition } from "@tauri-apps/api/dpi";

async function resizeNotch(width: number, height: number): Promise<boolean> {
  try {
    const appWindow = getCurrentWindow();
    const monitor = await currentMonitor();

    // 1. Resize using logical pixels (scales automatically with Windows DPI)
    await appWindow.setSize(new LogicalSize(width, height));

    // 2. Re-center horizontally at top (y = 0)
    if (monitor) {
      const scale = monitor.scaleFactor;
      const screenLogicalWidth = monitor.size.width / scale;
      const x = Math.round((screenLogicalWidth - width) / 2);

      await appWindow.setPosition(new LogicalPosition(x, 0));
    }

    return true;
  } catch (error) {
    console.error("Failed to resize notch:", error);
    return false;
  }
}

export default resizeNotch;