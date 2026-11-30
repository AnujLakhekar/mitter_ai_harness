import { useEffect, useMemo } from "react";
import type { SocketStatus } from "../hooks/useSocket";
import type { ParakeetStatus } from "../hooks/useParakeet";
import ThinkingIndicator from "./ThinkingIndicator";
import { createIslandClickActions } from "./islandClickActions";

interface NotchPillProps {
  status: SocketStatus;
  isResponding: boolean;
  isStreamingResponse: boolean;
  voiceStatus: ParakeetStatus;
  voiceError: string | null;
  modelProgress: number | null;
  onVoiceAction: () => void;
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
  voiceStatus,
  voiceError,
  modelProgress,
  onVoiceAction,
  expanded,
  onToggle,
}: NotchPillProps) {
  const clickActions = useMemo(
    () => createIslandClickActions(onVoiceAction, onToggle),
    [onToggle, onVoiceAction],
  );
  const isRecording = voiceStatus === "recording";
  const voiceLabel = isRecording
    ? "Listening"
    : voiceStatus === "transcribing"
      ? "Transcribing"
      : voiceStatus === "loading"
        ? modelProgress === null
          ? "Preparing voice"
          : `Loading model ${modelProgress}%`
        : voiceStatus === "error"
          ? "Voice error"
          : null;

  useEffect(() => () => clickActions.cancel(), [clickActions]);

  return (
    <div
      aria-expanded={expanded}
      aria-pressed={isRecording}
      aria-description="Single click to start voice task; double-click or press Alt+Enter to open chat"
      aria-label={
        isRecording ? "Stop listening and submit voice task" : "Start voice task"
      }
      className="notch-pill"
      data-tauri-drag-region
      onClick={clickActions.click}
      onDoubleClick={clickActions.doubleClick}
      onKeyDown={(event) => {
        if (event.altKey && event.key === "Enter") {
          event.preventDefault();
          clickActions.cancel();
          onToggle();
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          clickActions.cancel();
          onVoiceAction();
        }
      }}
      role="button"
      tabIndex={0}
      title={voiceError ?? `Ctrl+W to toggle voice. Backend ${status}.`}
    >
      {voiceLabel ? (
        <div className="notch-activity" role="status" aria-live="polite">
          <span>{voiceLabel}</span>
        </div>
      ) : (
        <ThinkingIndicator
          status={status}
          isResponding={isResponding}
          isStreaming={isStreamingResponse}
        />
      )}
      <span
        className="notch-status"
        role="status"
        aria-label={`Backend ${status}`}
        title={`Backend ${status}`}
        style={{ backgroundColor: STATUS_COLORS[status] }}
      />
      {voiceError && <span className="notch-voice-error">{voiceError}</span>}
    </div>
  );
}
