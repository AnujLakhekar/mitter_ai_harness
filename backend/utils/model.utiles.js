export function parseTrace(finalState) {
  const messages = finalState.messages;

  const userMessage = messages.find((m) => m._getType() === "human");
  const toolCallMsg = messages.find((m) => m.tool_calls?.length > 0);
  const toolResultMsg = messages.find((m) => m._getType() === "tool");
  const lastAiMsg = [...messages].reverse().find((m) => m._getType() === "ai");

  const parsedTrace = {
    input: userMessage?.content,
    tool_name: toolCallMsg?.tool_calls?.[0]?.name ?? null,
    tool_input: toolCallMsg?.tool_calls?.[0]?.args ?? null,
    tool_output: toolResultMsg?.content ?? null,
    output: lastAiMsg?.content,
  };

  return parsedTrace;
}