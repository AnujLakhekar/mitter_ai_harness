import { useCallback, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import TextareaAutosize from "react-textarea-autosize";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BotAvatar } from "bot-avatars";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Mic,
  Sparkles,
} from "lucide-react";
import type { ChatMessage } from "../hooks/useSocket";
import type { ParakeetStatus } from "../hooks/useParakeet";
import ShimmerText from "./ShimmerText";

interface ChatPanelProps {
  messages: ChatMessage[];
  disabled: boolean;
  isResponding: boolean;
  isStreamingResponse: boolean;
  voiceStatus: ParakeetStatus;
  voiceError: string | null;
  onVoiceAction: () => void;
  onSend: (message: string) => boolean;
}

const QUICK_PROMPTS = [
  "Help me plan my day",
  "Explain a topic simply",
  "Draft a short message",
];

export default function ChatPanel({
  messages,
  disabled,
  isResponding,
  isStreamingResponse,
  voiceStatus,
  voiceError,
  onVoiceAction,
  onSend,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  useLayoutEffect(() => {
    const container = messagesRef.current;
    if (container && shouldAutoScrollRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, isResponding, isStreamingResponse]);

  const handleMessagesScroll = useCallback(() => {
    const container = messagesRef.current;
    if (!container) return;

    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 48;
    shouldAutoScrollRef.current = isNearBottom;
    setShowScrollToLatest(!isNearBottom);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onSend(draft)) setDraft("");
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleQuickPrompt(prompt: string) {
    if (onSend(prompt)) setDraft("");
  }

  async function copyMessage(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      setCopyError(null);
    } catch (error) {
      setCopyError(
        error instanceof Error
          ? `Could not copy message: ${error.message}`
          : "Could not copy message.",
      );
    }
  }

  function scrollToLatest() {
    const container = messagesRef.current;
    if (!container) return;

    shouldAutoScrollRef.current = true;
    setShowScrollToLatest(false);
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }

  return (
    <section className="chat-panel" aria-label="Chat with Mitter">
      <div
        className="chat-messages"
        onScroll={handleMessagesScroll}
        ref={messagesRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {messages.length === 0 && (
          <div className="chat-empty">
            <div className="chat-empty__icon" aria-hidden="true">
              <Sparkles size={19} strokeWidth={1.7} />
            </div>
            <h2>What can I help with?</h2>
            <p>Ask a question or choose a starting point.</p>
            <div className="chat-quick-prompts">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  className="chat-quick-prompt"
                  disabled={disabled || isResponding}
                  key={prompt}
                  onClick={() => handleQuickPrompt(prompt)}
                  type="button"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => {
          const isLatestMessage = index === messages.length - 1;
          const assistantIsWorking =
            message.role === "assistant" &&
            isLatestMessage &&
            isResponding &&
            isStreamingResponse;

          return (
            <div
              className={`chat-message-row chat-message-row--${message.role}`}
              key={message.id}
            >
              {message.role === "assistant" && (
                <BotAvatar
                  aria-label="Mitter assistant"
                  className="chat-bot-avatar"
                  color="#e5e5e5"
                  ink="#171719"
                  size={25}
                  state={assistantIsWorking ? "working" : "default"}
                  theme="dark"
                  type="ghost"
                />
              )}
              <div className="chat-message-content">
                <div
                  aria-busy={assistantIsWorking}
                  className={`chat-message chat-message--${message.role}${assistantIsWorking ? " chat-message--streaming" : ""}`}
                >
                  {message.role === "assistant" ? (
                    <ReactMarkdown
                      components={{
                        p: ({ children }) => (
                          <p>
                            <ShimmerText active={assistantIsWorking}>
                              {children}
                            </ShimmerText>
                          </p>
                        ),
                      }}
                      remarkPlugins={[remarkGfm]}
                    >
                      {message.content}
                    </ReactMarkdown>
                  ) : (
                    message.content
                  )}
                </div>
                {message.role === "assistant" && (
                  <button
                    aria-label={
                      copiedMessageId === message.id
                        ? "Message copied"
                        : "Copy message"
                    }
                    className="chat-message-copy"
                    onClick={() => void copyMessage(message)}
                    title={
                      copiedMessageId === message.id
                        ? "Copied"
                        : "Copy response"
                    }
                    type="button"
                  >
                    {copiedMessageId === message.id ? (
                      <Check size={13} />
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                )}
              </div>
              {message.role === "user" && (
                <BotAvatar
                  aria-label="You"
                  className="chat-bot-avatar"
                  color="#e5e5e5"
                  ink="#171719"
                  size={25}
                  state="default"
                  theme="dark"
                  type="circle"
                />
              )}
            </div>
          );
        })}
      </div>

      {showScrollToLatest && (
        <button
          aria-label="Scroll to latest message"
          className="chat-scroll-latest"
          onClick={scrollToLatest}
          type="button"
        >
          <ArrowDown size={14} />
          Latest
        </button>
      )}

      {(voiceError || copyError) && (
        <p className="chat-panel__error" role="alert">
          {voiceError ?? copyError}
        </p>
      )}
      {voiceStatus === "recording" && (
        <div className="chat-voice-status" role="status" aria-live="polite">
          <span className="chat-voice-meter" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          Listening · press Ctrl+W to finish
        </div>
      )}

      <form className="chat-form" onSubmit={handleSubmit}>
        <div className="chat-composer">
          <TextareaAutosize
            aria-label="Message"
            aria-keyshortcuts="Enter"
            autoComplete="off"
            className="chat-input"
            disabled={disabled || isResponding}
            maxLength={2000}
            maxRows={5}
            minRows={1}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={disabled ? "Backend disconnected" : "Message Mitter…"}
            value={draft}
          />
          <div className="chat-composer__actions">
            <span className="chat-composer__hint">Enter to send · Shift+Enter for a new line</span>
            <div className="chat-composer__buttons">
              <button
                aria-label={
                  voiceStatus === "recording"
                    ? "Stop listening and submit voice task"
                    : "Start voice task"
                }
                aria-pressed={voiceStatus === "recording"}
                className={`chat-mic${voiceStatus === "recording" ? " chat-mic--recording" : ""}`}
                disabled={
                  disabled ||
                  isResponding ||
                  voiceStatus === "transcribing"
                }
                onClick={onVoiceAction}
                title="Voice input · Ctrl+W"
                type="button"
              >
                {voiceStatus === "recording" ? (
                  <span className="chat-voice-meter" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <Mic size={16} />
                )}
              </button>
              <button
                aria-label="Send message"
                className="chat-send"
                disabled={disabled || isResponding || !draft.trim()}
                title="Send message"
                type="submit"
              >
                <ArrowUp size={17} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}
