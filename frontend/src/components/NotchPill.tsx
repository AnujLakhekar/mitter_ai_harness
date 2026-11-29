import type { SocketStatus } from "../hooks/useSocket";
import ThinkingIndicator from "./ThinkingIndicator";

interface NotchPillProps {
  status: SocketStatus;
  isResponding: boolean;
  isStreamingResponse: boolean;
  expanded: boolean;
  onToggle: () => void;
}

const STATUS_COLORS: Record<SocketStatus, string> = {
  connected: "#22c55e",
  connecting: "#facc15",
  disconnected: "#ef4444",
};

export default function NotchPill({
  status,
  isResponding,
  isStreamingResponse,
  expanded,
  onToggle,
}: NotchPillProps) {
  return (
    <div
      aria-expanded={expanded}
      className="notch-pill"
      data-tauri-drag-region
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onToggle();
        }
      }}
      role="button"
      tabIndex={0}
      title={expanded ? "Close chat" : "Open chat"}
      aria-label={`Toggle chat panel. Backend ${status}.`}
    >
      <ThinkingIndicator
        status={status}
        isResponding={isResponding}
        isStreaming={isStreamingResponse}
      />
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
