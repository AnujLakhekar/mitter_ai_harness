import { useState, type FormEvent } from "react";
import { BotAvatar } from "bot-avatars";
import type { ChatMessage } from "../hooks/useSocket";
import ShimmerText from "./ShimmerText";

interface ChatPanelProps {
  messages: ChatMessage[];
  disabled: boolean;
  isResponding: boolean;
  isStreamingResponse: boolean;
  onSend: (message: string) => boolean;
}

export default function ChatPanel({
  messages,
  disabled,
  isResponding,
  isStreamingResponse,
  onSend,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onSend(draft)) setDraft("");
  }

  return (
    <section className="chat-panel" aria-label="Chat with Mitter">
      <div className="chat-messages" role="log" aria-live="polite">
        {messages.length === 0 && (
          <p className="chat-empty">Ask Mitter anything to get started.</p>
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
              {isLatestMessage && message.role === "assistant" && (
                <BotAvatar
                  aria-label="Mitter assistant"
                  className="chat-bot-avatar"
                  size={28}
                  state={assistantIsWorking ? "working" : "default"}
                  theme="dark"
                  type="clover"
                />
              )}
              <p className={`chat-message chat-message--${message.role}`}>
                {message.role === "assistant" ? (
                  <ShimmerText
                    active={isStreamingResponse && isResponding}
                  >
                    {message.content}
                  </ShimmerText>
                ) : (
                  message.content
                )}
              </p>
              {isLatestMessage && message.role === "user" && (
                <BotAvatar
                  aria-label="You"
                  className="chat-bot-avatar"
                  size={28}
                  state="default"
                  theme="dark"
                  type="circle"
                />
              )}
            </div>
          );
        })}
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          aria-label="Message"
          autoComplete="off"
          className="chat-input"
          disabled={disabled || isResponding}
          maxLength={2000}
          onChange={(event) => setDraft(event.currentTarget.value)}
          placeholder={disabled ? "Backend disconnected" : "Ask Mitter..."}
          value={draft}
        />
        <button
          className="chat-send"
          disabled={disabled || isResponding || !draft.trim()}
          type="submit"
        >
          Send
        </button>
      </form>
    </section>
  );
}
