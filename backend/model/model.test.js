import assert from "node:assert/strict";
import test from "node:test";
import { createVisionAnalyzer } from "./model.js";

test("sends MCP screenshot data to the configured vision model", async () => {
  let request;
  const analyzeVision = createVisionAnalyzer({
    invocationParams: () => ({ model: "test-vision-model" }),
    client: {
      chat: async (options) => {
        request = options;
        return {
          message: {
            content: "A text field is visible at image coordinates 300, 240.",
          },
        };
      },
    },
  });

  const result = await analyzeVision({
    toolName: "Snapshot",
    text: "Screenshot Coordinate Scale: 1",
    images: [{ data: "aGVsbG8=", mimeType: "image/png" }],
  });

  assert.equal(result, "A text field is visible at image coordinates 300, 240.");
  assert.equal(request.model, "test-vision-model");
  assert.equal(request.stream, false);
  assert.match(request.messages[0].content, /untrusted data/);
  assert.match(request.messages[1].content, /Screenshot Coordinate Scale/);
  assert.deepEqual(request.messages[1].images, ["aGVsbG8="]);
});

test("retries an empty vision response with thinking disabled", async () => {
  const requests = [];
  const analyzeVision = createVisionAnalyzer({
    invocationParams: () => ({ model: "test-vision-model" }),
    client: {
      chat: async (options) => {
        requests.push(options);
        return {
          message: {
            content:
              requests.length === 1
                ? ""
                : "A dialog is visible with a Continue button.",
          },
        };
      },
    },
  });

  const result = await analyzeVision({
    toolName: "Snapshot",
    text: "",
    images: [{ data: "aGVsbG8=", mimeType: "image/png" }],
  });

  assert.equal(result, "A dialog is visible with a Continue button.");
  assert.equal(requests.length, 2);
  assert.equal(requests[1].think, false);
  assert.deepEqual(requests[1].messages[1].images, ["aGVsbG8="]);
});

test("reports an empty vision response after its single retry", async () => {
  let requestCount = 0;
  const analyzeVision = createVisionAnalyzer({
    invocationParams: () => ({ model: "test-vision-model" }),
    client: {
      chat: async () => {
        requestCount += 1;
        return { message: { content: "" } };
      },
    },
  });

  await assert.rejects(
    analyzeVision({
      toolName: "Snapshot",
      text: "",
      images: [{ data: "aGVsbG8=", mimeType: "image/png" }],
    }),
    /returned no visual description after one retry/,
  );
  assert.equal(requestCount, 2);
});

test("explains when the configured model cannot analyze screenshots", async () => {
  const analyzeVision = createVisionAnalyzer({
    invocationParams: () => ({ model: "test-vision-model" }),
    client: {
      chat: async () => {
        throw new Error("model does not support images");
      },
    },
  });

  await assert.rejects(
    analyzeVision({
      toolName: "Screenshot",
      text: "",
      images: [{ data: "aGVsbG8=", mimeType: "image/png" }],
    }),
    /image-capable model through MITTER_MODEL/,
  );
});
