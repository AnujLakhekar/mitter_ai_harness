import { afterEach, describe, expect, it, vi } from "vitest";
import { createIslandClickActions } from "./islandClickActions";

describe("islandClickActions", () => {
  afterEach(() => vi.useRealTimers());

  it("runs the voice action after a single click", () => {
    vi.useFakeTimers();
    const onSingleClick = vi.fn();
    const onDoubleClick = vi.fn();
    const actions = createIslandClickActions(onSingleClick, onDoubleClick);

    actions.click();
    expect(onSingleClick).not.toHaveBeenCalled();
    vi.runAllTimers();

    expect(onSingleClick).toHaveBeenCalledOnce();
    expect(onDoubleClick).not.toHaveBeenCalled();
  });

  it("runs the chat action and suppresses voice on a double click", () => {
    vi.useFakeTimers();
    const onSingleClick = vi.fn();
    const onDoubleClick = vi.fn();
    const actions = createIslandClickActions(onSingleClick, onDoubleClick);

    actions.click();
    actions.click();
    actions.doubleClick();
    vi.runAllTimers();

    expect(onSingleClick).not.toHaveBeenCalled();
    expect(onDoubleClick).toHaveBeenCalledOnce();
  });
});