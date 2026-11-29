import type { SocketStatus } from "../hooks/useSocket";

interface NotchPillProps {
  status: SocketStatus;
}

const STATUS_COLORS: Record<SocketStatus, string> = {
  connected: "#22c55e",
  connecting: "#facc15",
  disconnected: "#ef4444",
};

export default function NotchPill({ status }: NotchPillProps) {
  return (
    <div className="notch-pill" data-tauri-drag-region>
      <span>Mitter</span>
      <span
        className="notch-status"
        role="status"
        aria-label={`Backend ${status}`}
        title={`Backend ${status}`}
        style={{ backgroundColor: STATUS_COLORS[status] }}
      />
    </div>
  );
}
