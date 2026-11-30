import { listen } from "@tauri-apps/api/event";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type AnimationEvent,
} from "react";
import resizeNotch from "../libs/Resizer";
import { useParakeet } from "../hooks/useParakeet";
import { useSocket } from "../hooks/useSocket";
import NotchEar from "./NotchEar";
import NotchPill from "./NotchPill";
import "./Notch.css";

const ChatPanel = lazy(() => import("./ChatPanel"));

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
  const [isChatMounted, setIsChatMounted] = useState(false);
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
  const toggleExpanded = useCallback(() => {
    if (isExpanded) {
      setIsExpanded(false);
      return;
    }

    setIsChatMounted(true);
    setIsExpanded(true);
  }, [isExpanded]);

  useEffect(() => {
    if (isExpanded) void resizeNotch(PANEL_WIDTH, PANEL_HEIGHT);
  }, [isExpanded]);

  const handleChatAnimationEnd = useCallback(
    (event: AnimationEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget || isExpanded) return;

      setIsChatMounted(false);
      void resizeNotch(PANEL_WIDTH, PILL_HEIGHT);
    },
    [isExpanded],
  );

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
      {isChatMounted && (
        <div
          aria-hidden={!isExpanded}
          className={`chat-panel-frame${isExpanded ? " chat-panel-frame--open" : " chat-panel-frame--closing"}`}
          onAnimationEnd={handleChatAnimationEnd}
        >
          <Suspense
            fallback={
              <div className="chat-panel chat-panel--loading">
                Opening chat…
              </div>
            }
          >
            <ChatPanel
              messages={messages}
              disabled={status !== "connected"}
              isResponding={isResponding}
              isStreamingResponse={isStreamingResponse}
              voiceStatus={voiceStatus}
              voiceError={transcriptionError ?? voiceActionError}
              onVoiceAction={() => void onVoiceAction()}
              onSend={sendMessage}
            />
          </Suspense>
        </div>
      )}
    </main>
  );
}
