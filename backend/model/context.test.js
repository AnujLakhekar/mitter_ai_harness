import assert from "node:assert/strict";
import test from "node:test";
import { buildContextInput } from "./context.js";

const countTokens = async (text) => Math.ceil(text.length / 4);

test("keeps the most recent complete turns within the context budget", async () => {
  const history = Array.from({ length: 4 }, (_, index) => ({
    user: `user-${index} ${"u".repeat(1500)}`,
    assistant: `assistant-${index} ${"a".repeat(1500)}`,
  }));
  const context = await buildContextInput({
    history,
    userMessage: "current question",
    systemPrompt: "Answer carefully.",
    tools: [],
    contextWindowTokens: 4096,
    outputReserveTokens: 1024,
    countTokens,
  });

  assert.equal(context.historyTurnsIncluded, 2);
  assert.equal(context.historyTurnsDropped, 2);
  assert.equal(context.messages[0].content, history[2].user);
  assert.equal(context.messages.at(-1).content, "current question");
  assert.ok(context.estimatedInputTokens < 4096);
});

test("rejects a prompt that cannot fit even without conversation history", async () => {
  await assert.rejects(
    buildContextInput({
      history: [],
      userMessage: "Current question",
      systemPrompt: "s".repeat(15_000),
      tools: [],
      contextWindowTokens: 4096,
      outputReserveTokens: 1024,
      countTokens,
    }),
    /exceed the available model context/,
  );
});
