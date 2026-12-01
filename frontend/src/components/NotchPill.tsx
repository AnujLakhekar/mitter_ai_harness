import { useEffect, useMemo } from "react";
import type { SocketStatus } from "../hooks/useSocket";
import type { ParakeetStatus } from "../hooks/useParakeet";
import ThinkingIndicator from "./ThinkingIndicator";
import { createIslandClickActions } from "./islandClickActions";

interface NotchPillProps {
  status: SocketStatus;
  isResponding: boolean;
  isStreamingResponse: boolean;
  hasPendingApproval: boolean;
  voiceStatus: ParakeetStatus;
  voiceError: string | null;
  modelProgress: number | null;
  onVoiceAction: () => void;
  expanded: boolean;
  onToggle: () => void;
}

const STATUS_COLORS: Record<SocketStatus, string> = {
  connected: "#e5e5e5",
  connecting: "#929292",
  disconnected: "#4b4b4b",
};

export default function NotchPill({
  status,
  isResponding,
  isStreamingResponse,
  hasPendingApproval,
  voiceStatus,
  voiceError,
  modelProgress,
  onVoiceAction,
  expanded,
  onToggle,
}: NotchPillProps) {
  const clickActions = useMemo(
    () =>
      createIslandClickActions(
        hasPendingApproval ? onToggle : onVoiceAction,
        onToggle,
      ),
    [hasPendingApproval, onToggle, onVoiceAction],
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
  const activityLabel = hasPendingApproval ? "Approval pending" : voiceLabel;

  useEffect(() => () => clickActions.cancel(), [clickActions]);

  return (
    <div
      aria-expanded={expanded}
      aria-pressed={isRecording}
      aria-description={
        hasPendingApproval
          ? "Desktop action approval pending. Press Ctrl+Alt+Shift+Y to allow once or Ctrl+Alt+Shift+N to deny."
          : "Single click to start voice task; double-click or press Alt+Enter to open chat"
      }
      aria-label={
        hasPendingApproval
          ? "Desktop action approval pending"
          : isRecording
            ? "Stop listening and submit voice task"
            : "Start voice task"
      }
      className={`notch-pill${hasPendingApproval ? " notch-pill--approval" : ""}`}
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
          hasPendingApproval ? onToggle() : onVoiceAction();
        }
      }}
      role="button"
      tabIndex={0}
      title={
        hasPendingApproval
          ? "Ctrl+Alt+Shift+Y: allow once · Ctrl+Alt+Shift+N: deny"
          : voiceError ?? `Ctrl+W to toggle voice. Backend ${status}.`
      }
    >
      {activityLabel ? (
        <div className="notch-activity" role="status" aria-live="polite">
          <span>{activityLabel}</span>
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
