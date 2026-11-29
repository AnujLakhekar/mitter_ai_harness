import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ThinkingIndicator from "./ThinkingIndicator";

describe("ThinkingIndicator", () => {
  it("shows backend and model activity in the notch label", () => {
    const markup = renderToStaticMarkup(
      <ThinkingIndicator
        status="connected"
        isResponding
        isStreaming={false}
      />,
    );

    expect(markup).toContain("Thinking");
  });

  it("shows the composing state after streamed text begins", () => {
    const markup = renderToStaticMarkup(
      <ThinkingIndicator status="connected" isResponding isStreaming />,
    );

    expect(markup).toContain("Composing");
  });

  it("shows offline when the backend disconnects", () => {
    const markup = renderToStaticMarkup(
      <ThinkingIndicator
        status="disconnected"
        isResponding={false}
        isStreaming={false}
      />,
    );

    expect(markup).toContain("Offline");
  });
});
