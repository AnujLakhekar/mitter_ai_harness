import { describe, expect, it } from "vitest";
import { mergePcmChunks } from "./audioUtils";

describe("mergePcmChunks", () => {
  it("joins captured audio chunks in order without changing their samples", () => {
    const result = mergePcmChunks([
      new Float32Array([0.1, 0.2]),
      new Float32Array([-0.3]),
      new Float32Array([0.4, 0.5]),
    ]);

    expect(Array.from(result)).toEqual(
      Array.from(new Float32Array([0.1, 0.2, -0.3, 0.4, 0.5])),
    );
  });

  it("returns an empty buffer when no audio was captured", () => {
    expect(mergePcmChunks([])).toHaveLength(0);
  });
});