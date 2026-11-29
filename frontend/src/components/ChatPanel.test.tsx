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
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Ask Mitter anything to get started.");
    expect(markup).toContain('placeholder="Backend disconnected"');
    expect(markup).toContain('aria-label="Message"');
    expect(markup).toContain("disabled");
  });

  it("renders user prompts and assistant responses in the conversation", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[
          { id: "request-1-user", role: "user", content: "Hello" },
          { id: "request-1-assistant", role: "assistant", content: "Hi there." },
        ]}
        disabled={false}
        isResponding={false}
        isStreamingResponse={false}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Hello");
    expect(markup).toContain("Hi there.");
    expect(markup).toContain("chat-message--user");
    expect(markup).toContain("chat-message--assistant");
    expect(markup).toContain('aria-label="Mitter assistant"');
    expect(markup).not.toContain('aria-label="You"');
    expect(markup).toContain('data-state="default"');
    expect(markup.match(/data-bot-avatar=/g)).toHaveLength(1);
  });

  it("shows only the user's avatar when the newest message is from the user", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[
          { id: "request-1-assistant", role: "assistant", content: "Hi there." },
          { id: "request-2-user", role: "user", content: "Thanks" },
        ]}
        disabled={false}
        isResponding={false}
        isStreamingResponse={false}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain('aria-label="You"');
    expect(markup).not.toContain('aria-label="Mitter assistant"');
    expect(markup.match(/data-bot-avatar=/g)).toHaveLength(1);
  });

  it("shimmers assistant text while the streamed reply is in progress", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[{ id: "request-2-assistant", role: "assistant", content: "Hi" }]}
        disabled={false}
        isResponding
        isStreamingResponse
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Hi");
    expect(markup).toContain("shimmer-text--active");
    expect(markup).toContain('data-state="working"');
  });
});
