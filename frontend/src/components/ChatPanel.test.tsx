import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ChatPanel from "./ChatPanel";

describe("ChatPanel", () => {
  it("prompts for a message and disables input when the backend is disconnected", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[]}
        disabled
        isResponding={false}
        isStreamingResponse={false}
        voiceStatus="idle"
        voiceError={null}
        onVoiceAction={vi.fn()}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("What can I help with?");
    expect(markup).toContain('placeholder="Backend disconnected"');
    expect(markup).toContain('aria-label="Message"');
    expect(markup).toContain("Help me plan my day");
    expect(markup).toContain('aria-label="Start voice task"');
    expect(markup).toContain('aria-label="Send message"');
    expect(markup).toContain("disabled");
    expect(markup).not.toContain("chat-panel__header");
    expect(markup).not.toContain("Ready");
    expect(markup).not.toContain('aria-label="Mitter assistant"');
    expect(markup).not.toContain('aria-label="You"');
  });

  it("renders user prompts and assistant responses in the conversation", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[
          { id: "request-1-user", role: "user", content: "Hello" },
          {
            id: "request-1-assistant",
            role: "assistant",
            content: "Hi **there**.",
          },
        ]}
        disabled={false}
        isResponding={false}
        isStreamingResponse={false}
        voiceStatus="idle"
        voiceError={null}
        onVoiceAction={vi.fn()}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Hello");
    expect(markup).toContain("<strong>there</strong>");
    expect(markup).toContain("chat-message--user");
    expect(markup).toContain("chat-message--assistant");
    expect(markup).toContain('aria-label="Mitter assistant"');
    expect(markup).toContain('aria-label="You"');
    expect(markup).toContain('aria-label="Copy message"');
    expect(markup.match(/role="img"/g)).toHaveLength(2);
  });

  it("shows avatars beside both assistant and user messages", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[
          { id: "request-1-assistant", role: "assistant", content: "Hi there." },
          { id: "request-2-user", role: "user", content: "Thanks" },
        ]}
        disabled={false}
        isResponding={false}
        isStreamingResponse={false}
        voiceStatus="idle"
        voiceError={null}
        onVoiceAction={vi.fn()}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain('aria-label="You"');
    expect(markup).toContain('aria-label="Mitter assistant"');
    expect(markup.match(/role="img"/g)).toHaveLength(2);
  });

  it("shimmers assistant text while the streamed reply is in progress", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[{ id: "request-2-assistant", role: "assistant", content: "Hi" }]}
        disabled={false}
        isResponding
        isStreamingResponse
        voiceStatus="idle"
        voiceError={null}
        onVoiceAction={vi.fn()}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Hi");
    expect(markup).toContain("shimmer-text--active");
    expect(markup).toContain("chat-message--streaming");
  });

  it("does not shimmer previous replies while a user message is latest", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[
          { id: "request-1-assistant", role: "assistant", content: "Earlier" },
          { id: "request-2-user", role: "user", content: "New question" },
        ]}
        disabled={false}
        isResponding
        isStreamingResponse
        voiceStatus="idle"
        voiceError={null}
        onVoiceAction={vi.fn()}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).not.toContain("shimmer-text--active");
  });
});
