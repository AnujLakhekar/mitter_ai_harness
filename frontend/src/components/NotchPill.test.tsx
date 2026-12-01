import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import NotchPill from "./NotchPill";

describe("NotchPill", () => {
  it("uses single click for voice and double click for the chat panel", () => {
    const markup = renderToStaticMarkup(
      <NotchPill
        status="connected"
        isResponding={false}
        isStreamingResponse={false}
        hasPendingApproval={false}
        voiceStatus="idle"
        voiceError={null}
        modelProgress={null}
        onVoiceAction={vi.fn()}
        expanded={false}
        onToggle={vi.fn()}
      />,
    );

    expect(markup).toContain('aria-label="Start voice task"');
    expect(markup).toContain('aria-description="Single click to start voice task; double-click or press Alt+Enter to open chat"');
    expect(markup).not.toContain('class="notch-pill__chat"');
  });

  it("labels the island as listening and exposes its stop action", () => {
    const markup = renderToStaticMarkup(
      <NotchPill
        status="connected"
        isResponding={false}
        isStreamingResponse={false}
        hasPendingApproval={false}
        voiceStatus="recording"
        voiceError={null}
        modelProgress={null}
        onVoiceAction={vi.fn()}
        expanded={false}
        onToggle={vi.fn()}
      />,
    );

    expect(markup).toContain("Listening");
    expect(markup).toContain('aria-label="Stop listening and submit voice task"');
    expect(markup).toContain('aria-pressed="true"');
  });

  it("announces pending approvals and their global shortcuts", () => {
    const markup = renderToStaticMarkup(
      <NotchPill
        status="connected"
        isResponding
        isStreamingResponse={false}
        hasPendingApproval
        voiceStatus="idle"
        voiceError={null}
        modelProgress={null}
        onVoiceAction={vi.fn()}
        expanded
        onToggle={vi.fn()}
      />,
    );

    expect(markup).toContain("Approval pending");
    expect(markup).toContain("Ctrl+Alt+Shift+Y");
    expect(markup).toContain("Ctrl+Alt+Shift+N");
    expect(markup).toContain("notch-pill--approval");
  });
});