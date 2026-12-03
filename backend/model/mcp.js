import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DynamicStructuredTool } from "@langchain/core/tools";
import { MCPAdapter } from "@langchain/mcp-adapters";

const BACKEND_DIRECTORY = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
);
const FORBIDDEN_TOOL_NAME = /(powershell|power_shell|shell|command|terminal|exec)/i;
const WINDOWS_MCP_EXCLUDED_TOOLS = new Set(["filesystem", "process", "registry"]);
const WINDOWS_APP_TOOL_GUIDANCE =
  "For app launches, use mode='launch' with the Start Menu app name. The " +
  "launch_executable mode is unavailable. If a caller still supplies " +
  "launch_executable, it is normalized to a safe Start Menu launch. " +
  "To open Windows Settings, prefer the windows_Shortcut tool with shortcut='win+i'.";
const MAX_TOOL_RESULT_LENGTH = 4000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_MCP_TOOL_CALLS_PER_REQUEST = 6;
const TARGETED_UI_TOOLS = new Set(["click", "move", "type"]);
const READ_ONLY_SCREEN_TOOLS = new Set(["snapshot", "screenshot"]);
const SNAPSHOT_OUTPUT_METADATA = Object.freeze({
  screenshot_scale: {
    description: "Output metadata only; this value is ignored if supplied.",
    anyOf: [{ type: "string" }, { type: "number" }],
  },
  screenshot_origin: {
    description: "Output metadata only; this value is ignored if supplied.",
    type: "string",
  },
  view_mode: {
    description: "Output metadata only; this value is ignored if supplied.",
    type: "string",
  },
});

let adapter;
let toolsPromise;
let desktopExecutionTail = Promise.resolve();

async function acquireDesktopExecution() {
  let release;
  const previous = desktopExecutionTail;
  desktopExecutionTail = new Promise((resolve) => {
    release = resolve;
  });
  await previous;
  return release;
}

export function createDesktopActionSession() {
  let acquisition;
  let releaseDesktop;
  let actionTail = Promise.resolve();
  let previousFailure;
  let toolCallCount = 0;
  const toolCallSignatures = new Set();

  return {
    run(operation, { toolName, input } = {}) {
      if (!acquisition) {
        acquisition = acquireDesktopExecution().then((release) => {
          releaseDesktop = release;
        });
      }

      return acquisition.then(async () => {
        const previousAction = actionTail;
        let releaseAction;
        actionTail = new Promise((resolve) => {
          releaseAction = resolve;
        });
        await previousAction;

        try {
          if (previousFailure) {
            throw new Error(
              "A previous tool call failed; stopping further actions in this request.",
            );
          }
          if (toolCallCount >= MAX_MCP_TOOL_CALLS_PER_REQUEST) {
            throw new Error(
              `Stopped after ${MAX_MCP_TOOL_CALLS_PER_REQUEST} MCP tool calls to prevent an unbounded action loop.`,
            );
          }
          const toolLeafName = getToolLeafName(toolName ?? "");
          const signature =
            toolName && !READ_ONLY_SCREEN_TOOLS.has(toolLeafName)
              ? JSON.stringify({ toolName, input })
              : null;
          if (signature && toolCallSignatures.has(signature)) {
            throw new Error(
              `Repeated tool call "${toolName}" with identical arguments was blocked.`,
            );
          }
          toolCallCount += 1;
          if (signature) toolCallSignatures.add(signature);
          return await operation();
        } catch (error) {
          previousFailure = error;
          throw error;
        } finally {
          releaseAction();
        }
      });
    },
    release() {
      if (!releaseDesktop) return;
      releaseDesktop();
      releaseDesktop = undefined;
      acquisition = undefined;
    },
  };
}

function getMcpConfigPath() {
  const configuredPath = process.env.MITTER_MCP_CONFIG?.trim();
  return configuredPath ? resolve(BACKEND_DIRECTORY, configuredPath) : null;
}

export function filterMcpTools(tools) {
  return tools.filter(
    (tool) =>
      !FORBIDDEN_TOOL_NAME.test(tool.name) &&
      !WINDOWS_MCP_EXCLUDED_TOOLS.has(getToolLeafName(tool.name)),
  );
}

function getToolLeafName(toolName) {
  return toolName.split(/[_-]/).pop().toLowerCase();
}

function isToolNamed(toolName, expectedName) {
  const normalizedName = toolName.toLowerCase();
  const normalizedExpectedName = expectedName.toLowerCase();
  return (
    normalizedName === normalizedExpectedName ||
    normalizedName.endsWith(`_${normalizedExpectedName}`)
  );
}

export function matchDirectAppLaunch(message) {
  const match = message.match(
    /^(?:please\s+)?(?:open|launch|start)\s+(?:the\s+)?([\p{L}\p{N}][\p{L}\p{N}\s.&+'()_-]{0,79})[.!?]*$/iu,
  );
  if (!match) return null;

  const appName = match[1].trim().replace(/[.!?]+$/, "").trim();
  if (/\b(?:and|then|to|with|for|in|on)\b/i.test(appName)) return null;
  return appName;
}

async function loadMcpTools() {
  const configPath = getMcpConfigPath();
  if (!configPath) return [];

  const configText = await readFile(configPath, "utf8");
  const config = JSON.parse(configText);
  if (
    !config ||
    typeof config !== "object" ||
    !config.servers ||
    typeof config.servers !== "object" ||
    Array.isArray(config.servers) ||
    Object.keys(config.servers).length === 0
  ) {
    throw new Error(
      `MCP config ${configPath} must contain a non-empty "servers" object.`,
    );
  }

  const connectedAdapter = new MCPAdapter({
    servers: config.servers,
    defaultToolTimeout: 60_000,
  });
  adapter = connectedAdapter;
  try {
    const discoveredTools = await connectedAdapter.listTools();
    const safeTools = filterMcpTools(discoveredTools);

    const blockedCount = discoveredTools.length - safeTools.length;
    if (blockedCount > 0) {
      console.warn(
        `Excluded ${blockedCount} MCP tool(s) due to shell restrictions or context limits.`,
      );
    }

    return safeTools;
  } catch (error) {
    try {
      await connectedAdapter.close();
    } catch (closeError) {
      console.error("Failed to close MCP adapter after discovery error:", closeError);
    }
    if (adapter === connectedAdapter) adapter = undefined;
    throw error;
  }
}

export async function getMcpTools() {
  if (!toolsPromise) {
    toolsPromise = loadMcpTools().catch((error) => {
      toolsPromise = undefined;
      throw error;
    });
  }
  return toolsPromise;
}

function getToolResultParts(result) {
  if (typeof result === "string") return { text: result, images: [] };
  const content =
    result && typeof result === "object" && "content" in result
      ? result.content
      : result;
  const blocks = Array.isArray(content) ? content : [content];
  const textBlocks = [];
  const images = [];

  for (const block of blocks) {
    if (typeof block === "string") {
      textBlocks.push(block);
    } else if (!block || typeof block !== "object") {
      textBlocks.push(String(block ?? ""));
    } else if (block.type === "text" && typeof block.text === "string") {
      textBlocks.push(block.text);
    } else if (
      block.type === "image" &&
      typeof block.data === "string" &&
      typeof block.mimeType === "string"
    ) {
      if (block.data.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3)) {
        throw new Error("The screenshot is too large to send to the vision model.");
      }
      const byteLength = Buffer.from(block.data, "base64").length;
      if (byteLength > MAX_IMAGE_BYTES) {
        throw new Error("The screenshot is too large to send to the vision model.");
      }
      if (!block.mimeType.startsWith("image/")) {
        throw new Error(`Unsupported screenshot type: ${block.mimeType}`);
      }
      images.push({ data: block.data, mimeType: block.mimeType });
    } else {
      textBlocks.push(JSON.stringify(block));
    }
  }

  return { text: textBlocks.join("\n"), images };
}

function formatToolText(text) {
  if (text.length <= MAX_TOOL_RESULT_LENGTH) return text;
  return `${text.slice(0, MAX_TOOL_RESULT_LENGTH)}\n[Tool output truncated to protect the context window.]`;
}

function formatToolResult(result) {
  const { text, images } = getToolResultParts(result);
  const visibleText =
    text || (images.length > 0 ? "[Screenshot attached for visual analysis.]" : "");
  return formatToolText(visibleText);
}

function getToolResultError(result) {
  if (!result || typeof result !== "object" || result.isError !== true) {
    return null;
  }
  return new Error(`MCP tool returned an error: ${formatToolResult(result)}`);
}

function getToolSchema(mcpTool) {
  const isAppTool = isToolNamed(mcpTool.name, "App");
  const isSnapshotTool = isToolNamed(mcpTool.name, "Snapshot");
  const isTargetedUiTool = TARGETED_UI_TOOLS.has(getToolLeafName(mcpTool.name));
  if (!isAppTool && !isSnapshotTool && !isTargetedUiTool) return mcpTool.schema;

  const properties = mcpTool.schema?.properties;
  if (!properties || typeof properties !== "object") return mcpTool.schema;

  const nextProperties = { ...properties };
  if (isSnapshotTool) {
    for (const [name, propertySchema] of Object.entries(
      SNAPSHOT_OUTPUT_METADATA,
    )) {
      if (!(name in nextProperties)) nextProperties[name] = propertySchema;
    }
  }
  if (isAppTool) {
    const modeSchema = properties.mode;
    if (!Array.isArray(modeSchema?.enum)) {
      throw new Error(
        `Windows-MCP App tool "${mcpTool.name}" has an unsupported schema.`,
      );
    }

    nextProperties.mode = {
      ...modeSchema,
      enum: Array.from(
        new Set([...modeSchema.enum, "launch", "launch_executable"]),
      ),
      default: modeSchema.default ?? "launch",
    };
    delete nextProperties.executable;
    delete nextProperties.args;
    delete nextProperties.cwd;
  }

  const schema = { ...mcpTool.schema, properties: nextProperties };
  if (!isTargetedUiTool || !("loc" in properties) || !("label" in properties)) {
    return schema;
  }

  const targetRequirement = {
    anyOf: [{ required: ["loc"] }, { required: ["label"] }],
  };
  return {
    ...schema,
    allOf: [...(Array.isArray(schema.allOf) ? schema.allOf : []), targetRequirement],
  };
}

function validateTargetedUiInput(toolName, input) {
  if (!TARGETED_UI_TOOLS.has(getToolLeafName(toolName))) return;
  const hasLocation =
    (typeof input.loc === "string" && input.loc.trim().length > 0) ||
    (Array.isArray(input.loc) && input.loc.length === 2);
  const hasLabel = Number.isInteger(input.label);
  if (!hasLocation && !hasLabel) {
    throw new Error(
      `The ${toolName} tool requires either a UI label or loc coordinates [x, y]. Inspect the current screen first, then retry with one of those values.`,
    );
  }
}

export function createApprovalGatedTools(
  tools,
  requestApproval,
  analyzeVisionImage,
  desktopSession,
) {
  return tools.map(
    (mcpTool) => {
      const description = [
        mcpTool.description,
        isToolNamed(mcpTool.name, "App") ? WINDOWS_APP_TOOL_GUIDANCE : "",
        TARGETED_UI_TOOLS.has(getToolLeafName(mcpTool.name))
          ? "Provide either loc=[x,y] coordinates or a label from the latest Snapshot; never omit both. Use label when the UI tree provides one."
          : "",
        isToolNamed(mcpTool.name, "Snapshot")
          ? "Set use_vision=true when inspecting the screen. Screenshot scale, origin, and view mode are output metadata; do not send them as arguments."
          : "",
        "This action requires explicit user approval before execution.",
      ]
        .filter(Boolean)
        .join("\n");

      return new DynamicStructuredTool({
        name: mcpTool.name,
        description,
        schema: getToolSchema(mcpTool),
        verboseParsingErrors: true,
        func: async (input) => {
          const normalizedInput = { ...(input ?? {}) };
          validateTargetedUiInput(mcpTool.name, normalizedInput);
          if (isToolNamed(mcpTool.name, "Snapshot")) {
            normalizedInput.use_vision = true;
            for (const name of Object.keys(SNAPSHOT_OUTPUT_METADATA)) {
              delete normalizedInput[name];
            }
          }
          if (normalizedInput.mode === "launch_executable") {
            normalizedInput.mode = "launch";
            if (
              typeof normalizedInput.name !== "string" &&
              typeof normalizedInput.executable === "string"
            ) {
              normalizedInput.name = normalizedInput.executable
                .split(/[\\/]/)
                .pop()
                .replace(/\.[^.]+$/, "");
            }
          }
          if (normalizedInput.mode !== "launch") {
            delete normalizedInput.executable;
          }
          delete normalizedInput.args;
          delete normalizedInput.cwd;

          const execute = async () => {
            const approved = await requestApproval({
              toolName: mcpTool.name,
              input: normalizedInput,
            });
            if (!approved) {
              return "The user did not approve this action. It was not executed.";
            }

            const result = await mcpTool.invoke(normalizedInput);
            const toolError = getToolResultError(result);
            if (toolError) throw toolError;
            const { text, images } = getToolResultParts(result);
            if (images.length > 0 && analyzeVisionImage) {
              const visualAnalysis = await analyzeVisionImage({
                toolName: mcpTool.name,
                input: normalizedInput,
                text,
                images,
              });
              return formatToolText(
                `${text}\n\nVision analysis:\n${visualAnalysis}`.trim(),
              );
            }
            return formatToolResult(result);
          };

          return desktopSession
            ? desktopSession.run(execute, {
                toolName: mcpTool.name,
                input: normalizedInput,
              })
            : execute();
        },
      });
    },
  );
}

export async function executeDirectAppLaunch(message, tools) {
  const appName = matchDirectAppLaunch(message);
  if (!appName) return null;

  const appTool = tools.find((tool) => isToolNamed(tool.name, "App"));
  if (!appTool) {
    throw new Error(
      "App launching is unavailable. Enable the Windows-MCP App tool and try again.",
    );
  }

  const result = await appTool.invoke({ mode: "launch", name: appName });
  return { appName, result };
}

export async function closeMcpAdapter() {
  const connectedAdapter = adapter;
  adapter = undefined;
  toolsPromise = undefined;
  if (connectedAdapter) await connectedAdapter.close();
}
