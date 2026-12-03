export async function buildContextInput({
  history,
  userMessage,
  systemPrompt,
  tools,
  contextWindowTokens,
  outputReserveTokens,
  countTokens,
}) {
  const estimateTextTokens = async (text) => {
    const encodedEstimate = await countTokens(text);
    const conservativeEstimate = Math.ceil(
      Buffer.byteLength(text, "utf8") / 4,
    );
    return Math.max(encodedEstimate, conservativeEstimate);
  };

  const toolsDescription = tools
    .map(
      (tool) =>
        `${tool.name}\n${tool.description}\n${JSON.stringify(tool.schema)}`,
    )
    .join("\n");
  const fixedTokens =
    (await estimateTextTokens(`${systemPrompt}\n${toolsDescription}`)) + 64;
  const inputLimit = contextWindowTokens - outputReserveTokens - 256;
  const currentMessageTokens = (await estimateTextTokens(userMessage)) + 8;
  let estimatedInputTokens = fixedTokens + currentMessageTokens;

  if (estimatedInputTokens > inputLimit) {
    throw new Error(
      `The system prompt, enabled tools, and current message need about ${estimatedInputTokens.toLocaleString()} input tokens, but only ${inputLimit.toLocaleString()} are available before conversation history. Reduce enabled MCP tools or increase MITTER_CONTEXT_WINDOW_TOKENS.`,
    );
  }

  const includedTurns = [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const turn = history[index];
    const turnTokens =
      (await estimateTextTokens(turn.user)) +
      (await estimateTextTokens(turn.assistant)) +
      16;

    if (estimatedInputTokens + turnTokens > inputLimit) break;

    includedTurns.unshift(turn);
    estimatedInputTokens += turnTokens;
  }

  const messages = includedTurns.flatMap((turn) => [
    { role: "user", content: turn.user },
    { role: "assistant", content: turn.assistant },
  ]);
  messages.push({ role: "user", content: userMessage });

  return {
    messages,
    estimatedInputTokens,
    historyTurnsIncluded: includedTurns.length,
    historyTurnsDropped: history.length - includedTurns.length,
  };
}
