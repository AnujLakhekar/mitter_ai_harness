import assert from "node:assert/strict";
import test from "node:test";
import { buildContextInput } from "./context.js";

const countTokens = async (text) => Math.ceil(text.length / 4);

test("keeps the most recent complete turns within the context budget", async () => {
  const history = Array.from({ length: 4 }, (_, index) => ({
    user: `user-${index} ${"u".repeat(1900)}`,
    assistant: `assistant-${index} ${"a".repeat(1900)}`,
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

test("includes a clarification exchange before the user's follow-up", async () => {
  const clarification = {
    user: "Open the settings page.",
    assistant: "Which settings page should I open?",
  };
  const context = await buildContextInput({
    history: [clarification],
    userMessage: "Bluetooth settings.",
    systemPrompt: "Answer carefully.",
    tools: [],
    contextWindowTokens: 4096,
    outputReserveTokens: 1024,
    countTokens,
  });

  assert.deepEqual(context.messages, [
    { role: "user", content: clarification.user },
    { role: "assistant", content: clarification.assistant },
    { role: "user", content: "Bluetooth settings." },
  ]);
});

test("fits a short request with the installed MCP toolset", async () => {
  const tools = Array.from({ length: 17 }, (_, index) => ({
    name: `tool-${index}`,
    description: "x".repeat(1200),
    schema: { type: "object" },
  }));
  const context = await buildContextInput({
    history: [],
    userMessage: "Open Notepad and type hello.",
    systemPrompt: "s".repeat(800),
    tools,
    contextWindowTokens: 8192,
    outputReserveTokens: 1024,
    countTokens: async (text) => Math.ceil(text.length / 4),
  });

  assert.equal(context.messages.at(-1).content, "Open Notepad and type hello.");
  assert.ok(context.estimatedInputTokens < 6912);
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
    /Reduce enabled MCP tools/,
  );
});
