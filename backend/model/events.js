import { randomUUID } from "node:crypto";
import {
  createAgentForRequest,
  fitConversationContext,
  MODEL_INFO,
} from "./model.js";
import {
  createDesktopActionSession,
  executeDirectAppLaunch,
} from "./mcp.js";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_CONVERSATIONS = 32;
const MAX_HISTORY_TURNS = 48;
const CONVERSATION_IDLE_MS = 60 * 60 * 1000;
const APPROVAL_TIMEOUT_MS = 120_000;
const MAX_APPROVAL_INPUT_LENGTH = 3000;

const conversations = new Map();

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

function getConversation(conversationId) {
  const now = Date.now();
  for (const [id, conversation] of conversations) {
    if (now - conversation.lastUsedAt > CONVERSATION_IDLE_MS) {
      conversations.delete(id);
    }
  }

  let conversation = conversations.get(conversationId);
  if (!conversation) {
    if (conversations.size >= MAX_CONVERSATIONS) {
      const oldest = [...conversations.entries()].reduce((previous, current) =>
        previous[1].lastUsedAt < current[1].lastUsedAt ? previous : current,
      );
      conversations.delete(oldest[0]);
    }
    conversation = { turns: [], lastUsedAt: now };
    conversations.set(conversationId, conversation);
  }

  conversation.lastUsedAt = now;
  return conversation;
}

function stringifyApprovalInput(input) {
  const formatted =
    JSON.stringify(input, null, 2) ?? String(input ?? "(no parameters)");
  return {
    input: formatted.slice(0, MAX_APPROVAL_INPUT_LENGTH),
    inputTruncated: formatted.length > MAX_APPROVAL_INPUT_LENGTH,
  };
}

function addConversationTurn(conversation, user, assistant) {
  conversation.turns.push({ user, assistant });
  if (conversation.turns.length > MAX_HISTORY_TURNS) {
    conversation.turns.splice(
      0,
      conversation.turns.length - MAX_HISTORY_TURNS,
    );
  }
  conversation.lastUsedAt = Date.now();
}

function getModelFailureMessage(error) {
  if (!(error instanceof Error)) return null;
  if (error.name === "GraphRecursionError") {
    return "The assistant stopped after reaching its action limit. No further actions were run; simplify the request and try again.";
  }

  if (
    error.name === "ToolException" ||
    /CONTROL_PREEMPTED|MCP tool|error calling tool|vision analysis|tool input|schema|target-not-found|repeated tool call|unbounded action loop/i.test(
      error.message,
    )
  ) {
    return error.message.slice(0, 1000);
  }
  return null;
}

function createApprovalRequester(socket, requestId, pendingApprovals) {
  return ({ toolName, input }) =>
    new Promise((resolve) => {
      const approvalId = randomUUID();
      const { input: displayedInput, inputTruncated } =
        stringifyApprovalInput(input);
      const timeout = setTimeout(() => finish(false), APPROVAL_TIMEOUT_MS);

      function finish(approved) {
        clearTimeout(timeout);
        pendingApprovals.delete(approvalId);
        resolve(approved);
      }

      pendingApprovals.set(approvalId, { requestId, finish });
      socket.emit("chat:tool-approval", {
        requestId,
        approvalId,
        toolName,
        input: displayedInput,
        inputTruncated,
      });
    });
}

export function socketChatHandler(socket) {
  const pendingApprovals = new Map();
  const activeRequests = new Set();

  socket.on("chat:tool-approval:response", (payload) => {
    if (
      !payload ||
      typeof payload.approvalId !== "string" ||
      typeof payload.requestId !== "string" ||
      typeof payload.approved !== "boolean"
    ) {
      return;
    }

    const pending = pendingApprovals.get(payload.approvalId);
    if (pending?.requestId === payload.requestId) {
      pending.finish(payload.approved);
    }
  });

  socket.on("disconnect", () => {
    for (const pending of pendingApprovals.values()) {
      pending.finish(false);
    }
    activeRequests.clear();
  });

  socket.on("chat:send", async (payload) => {
    const requestId =
      payload && typeof payload.requestId === "string" ? payload.requestId : "";
    const conversationId =
      payload && typeof payload.conversationId === "string"
        ? payload.conversationId
        : "";
    const message =
      payload && typeof payload.message === "string" ? payload.message.trim() : "";

    if (
      !requestId ||
      requestId.length > 128 ||
      !conversationId ||
      conversationId.length > 128 ||
      !message ||
      message.length > MAX_MESSAGE_LENGTH
    ) {
      socket.emit("chat:error", {
        requestId,
        message: `Enter a message between 1 and ${MAX_MESSAGE_LENGTH} characters.`,
      });
      return;
    }

    if (activeRequests.has(conversationId)) {
      socket.emit("chat:error", {
        requestId,
        message: "This conversation already has a request in progress.",
      });
      return;
    }

    activeRequests.add(conversationId);
    const conversation = getConversation(conversationId);
    const desktopSession = createDesktopActionSession();
    let stage = "mcp";

    try {
      const requestApproval = createApprovalRequester(
        socket,
        requestId,
        pendingApprovals,
      );
      const { agent, tools } = await createAgentForRequest(
        requestApproval,
        desktopSession,
      );
      stage = "desktop";
      const appLaunch = await executeDirectAppLaunch(message, tools);
      if (appLaunch) {
        const response =
          `Windows-MCP result for launching "${appLaunch.appName}":\n` +
          appLaunch.result;
        addConversationTurn(conversation, message, response);
        socket.emit("chat:response", { requestId, message: response });
        return;
      }

      stage = "context";
      const context = await fitConversationContext(
        conversation.turns,
        message,
        tools,
      );
      socket.emit("chat:context", {
        requestId,
        contextWindowTokens: MODEL_INFO.contextWindowTokens,
        estimatedInputTokens: context.estimatedInputTokens,
        historyTurnsIncluded: context.historyTurnsIncluded,
        historyTurnsDropped: context.historyTurnsDropped,
      });

      stage = "model";
      const stream = await agent.stream(
        { messages: context.messages },
        { streamMode: ["messages", "values"], recursionLimit: 16 },
      );
      let streamedText = "";
      let finalState = null;

      for await (const [mode, chunk] of stream) {
        if (mode === "messages") {
          const messageChunk = Array.isArray(chunk) ? chunk[0] : chunk;
          const content = messageChunk?.content;

          if (typeof content === "string" && content) {
            streamedText += content;
            socket.emit("chat:delta", { requestId, delta: content });
          } else if (Array.isArray(content)) {
            for (const part of content) {
              if (
                part &&
                part.type === "text" &&
                typeof part.text === "string" &&
                part.text
              ) {
                streamedText += part.text;
                socket.emit("chat:delta", { requestId, delta: part.text });
              }
            }
          }
        } else if (mode === "values") {
          finalState = chunk;
        }
      }

      const assistantMessage = finalState
        ? [...finalState.messages]
            .reverse()
            .find((entry) => entry?._getType?.() === "ai")
        : null;
      const response =
        getTextContent(assistantMessage?.content) || streamedText;

      if (!response.trim()) {
        throw new Error("The model returned an empty response.");
      }

      addConversationTurn(conversation, message, response);
      socket.emit("chat:response", { requestId, message: response });
    } catch (error) {
      console.error("Failed to generate chat response:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown assistant error.";
      const messageForUser =
        stage === "mcp"
          ? "The configured MCP server could not start or connect. Check the MCP config and server command."
          : stage === "desktop" || stage === "context"
            ? errorMessage
            : getModelFailureMessage(error) ||
              "The assistant could not finish this request. Check the Ollama service and any enabled MCP server.";
      addConversationTurn(conversation, message, messageForUser);
      socket.emit("chat:error", { requestId, message: messageForUser });
    } finally {
      desktopSession.release();
      activeRequests.delete(conversationId);
    }
  });
}
