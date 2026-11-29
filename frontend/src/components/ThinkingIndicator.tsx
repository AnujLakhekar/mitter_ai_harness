import { ThinkingOrb } from "thinking-orbs";
import type { SocketStatus } from "../hooks/useSocket";

interface ThinkingIndicatorProps {
  status: SocketStatus;
  isResponding: boolean;
  isStreaming: boolean;
}

export default function ThinkingIndicator({
  status,
  isResponding,
  isStreaming,
}: ThinkingIndicatorProps) {
  const isOffline = status === "disconnected";
  const isConnecting = status === "connecting";
  const state = isConnecting
    ? "connecting"
    : isOffline
      ? "breathing"
      : isResponding
        ? isStreaming
          ? "composing"
          : "solving"
        : "breathing";
  const label = isOffline
    ? "Offline"
    : isConnecting
      ? "Connecting"
      : isResponding
        ? isStreaming
          ? "Composing"
          : "Thinking"
        : "Ready";

  return (
    <div className="notch-activity" role="status" aria-live="polite">
      <ThinkingOrb
        aria-label={label}
        size={20}
        state={state}
        theme="dark"
      />
      <span>{label}</span>
    </div>
  );
}
