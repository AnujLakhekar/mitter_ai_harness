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
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
        }}
        pendingToolApprovals={[]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("What can I help with?");
    expect(markup).toContain("Mitter can ask a follow-up");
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
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
        }}
        pendingToolApprovals={[]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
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
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
        }}
        pendingToolApprovals={[]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain('aria-label="You"');
    expect(markup).toContain('aria-label="Mitter assistant"');
    expect(markup.match(/role="img"/g)).toHaveLength(2);
  });

  it("shows desktop action approval details and the configured context size", () => {
    const markup = renderToStaticMarkup(
      <ChatPanel
        messages={[]}
        disabled={false}
        isResponding
        isStreamingResponse={false}
        voiceStatus="idle"
        voiceError={null}
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
          estimatedInputTokens: 2360,
          historyTurnsDropped: 2,
        }}
        pendingToolApprovals={[
          {
            requestId: "request-1",
            approvalId: "approval-1",
            toolName: "windows_click",
            input: '{"name":"Save"}',
            inputTruncated: false,
          },
        ]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).toContain("Approve desktop action?");
    expect(markup).toContain("windows_click");
    expect(markup).toContain("Allow once");
    expect(markup).toContain("Context ~2,360 / 8,192 tokens");
    expect(markup).toContain("estimated input is about 2,360 tokens");
    expect(markup).toContain("2 older turn(s) were omitted");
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
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
        }}
        pendingToolApprovals={[]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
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
        contextInfo={{
          modelName: "llama3.2:3b",
          contextWindowTokens: 8192,
        }}
        pendingToolApprovals={[]}
        onVoiceAction={vi.fn()}
        onResolveToolApproval={vi.fn(() => true)}
        onSend={vi.fn(() => true)}
      />,
    );

    expect(markup).not.toContain("shimmer-text--active");
  });
});
