import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import resizeNotch from "../libs/Resizer";
import { useParakeet } from "../hooks/useParakeet";
import { useSocket } from "../hooks/useSocket";
import ChatPanel from "./ChatPanel";
import NotchEar from "./NotchEar";
import NotchPill from "./NotchPill";
import "./Notch.css";

const PILL_HEIGHT = 38;
const PANEL_WIDTH = 360;
const PANEL_HEIGHT = 430;

export default function Notch() {
  const {
    status,
    messages,
    isResponding,
    isStreamingResponse,
    sendMessage,
  } = useSocket();
  const {
    status: voiceStatus,
    error: transcriptionError,
    modelProgress,
    toggleRecording,
  } = useParakeet();
  const [isExpanded, setIsExpanded] = useState(false);
  const [voiceActionError, setVoiceActionError] = useState<string | null>(null);
  const onVoiceAction = useCallback(async () => {
    setVoiceActionError(null);
    const transcription = await toggleRecording();
    if (transcription && !sendMessage(transcription)) {
      setVoiceActionError(
        status !== "connected"
          ? "The AI service is disconnected. Your transcription was not sent."
          : isResponding
            ? "The AI is still responding. Your transcription was not sent."
            : "The transcription could not be sent to the AI.",
      );
    }
  }, [isResponding, sendMessage, status, toggleRecording]);
  const onVoiceActionRef = useRef(onVoiceAction);
  onVoiceActionRef.current = onVoiceAction;
  const toggleExpanded = useCallback(
    () => setIsExpanded((expanded) => !expanded),
    [],
  );

  useEffect(() => {
    const height = isExpanded ? PANEL_HEIGHT : PILL_HEIGHT;
    resizeNotch(PANEL_WIDTH, height);
  }, [isExpanded]);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    void listen("voice-hotkey", () => {
      void onVoiceActionRef.current();
    })
      .then((stopListening) => {
        if (active) {
          unlisten = stopListening;
        } else {
          stopListening();
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setVoiceActionError(
            error instanceof Error
              ? `Could not listen for Ctrl+W: ${error.message}`
              : "Could not listen for Ctrl+W.",
          );
        }
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  return (
    <main className="notch">
      <div className="notch-header">
        <NotchEar side="left" />
        <NotchPill
          status={status}
          isResponding={isResponding}
          isStreamingResponse={isStreamingResponse}
          expanded={isExpanded}
          voiceStatus={voiceStatus}
          voiceError={transcriptionError ?? voiceActionError}
          modelProgress={modelProgress}
          onVoiceAction={() => void onVoiceAction()}
          onToggle={toggleExpanded}
        />
        <NotchEar side="right" />
      </div>
      {isExpanded && (
        <ChatPanel
          messages={messages}
          disabled={status !== "connected"}
          isResponding={isResponding}
          isStreamingResponse={isStreamingResponse}
          onSend={sendMessage}
        />
      )}
    </main>
  );
}
