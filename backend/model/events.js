import { agent } from "./model.js";

const MAX_MESSAGE_LENGTH = 2000;

function getTextContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof part.text === "string"
      ) {
        return part.text;
      }
      return "";
    })
    .join("");
}

export function socketChatHandler(socket) {
  socket.on("chat:send", async (payload) => {
    const requestId =
      payload && typeof payload.requestId === "string" ? payload.requestId : "";
    const message =
      payload && typeof payload.message === "string" ? payload.message.trim() : "";

    if (!requestId || !message || message.length > MAX_MESSAGE_LENGTH) {
      socket.emit("chat:error", {
        requestId,
        message: `Enter a message between 1 and ${MAX_MESSAGE_LENGTH} characters.`,
      });
      return;
    }

    try {
      const stream = await agent.streamEvents({
        messages: [{ role: "user", content: message }],
      }, { version: "v3" });
      let streamedText = "";

      for await (const messageStream of stream.messages) {
        for await (const delta of messageStream.text ?? []) {
          streamedText += delta;
          socket.emit("chat:delta", { requestId, delta });
        }
      }

      const finalState = await stream.output;
      const assistantMessage = [...finalState.messages]
        .reverse()
        .find((entry) => entry._getType() === "ai");
      const response = getTextContent(assistantMessage?.content) || streamedText;

      if (!response.trim()) {
        throw new Error("The model returned an empty response.");
      }

      socket.emit("chat:response", { requestId, message: response });
    } catch (error) {
      console.error("Failed to generate chat response:", error);
      socket.emit("chat:error", {
        requestId,
        message: "The assistant could not answer. Check the Ollama service and try again.",
      });
    }
  });
}
