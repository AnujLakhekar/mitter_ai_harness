import assert from "node:assert/strict";
import test from "node:test";
import { AIMessage } from "@langchain/core/messages";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import {
  createApprovalGatedTools,
  createDesktopActionSession,
  executeDirectAppLaunch,
  filterMcpTools,
  matchDirectAppLaunch,
} from "./mcp.js";

const schema = {
  type: "object",
  properties: { target: { type: "string" } },
  required: ["target"],
  additionalProperties: false,
};
const windowsAppSchema = {
  type: "object",
  properties: {
    mode: {
      type: "string",
      enum: ["launch", "launch_executable", "resize", "switch"],
      default: "launch",
    },
    name: {
      anyOf: [{ type: "string" }, { type: "null" }],
      default: null,
    },
    executable: {
      anyOf: [{ type: "string" }, { type: "null" }],
      default: null,
    },
    args: {
      anyOf: [
        { type: "array", items: { type: "string" } },
        { type: "string" },
        { type: "null" },
      ],
      default: null,
    },
    cwd: {
      anyOf: [{ type: "string" }, { type: "null" }],
      default: null,
    },
  },
  additionalProperties: false,
};
const windowsTypeSchema = {
  type: "object",
  properties: {
    text: { type: "string" },
    loc: {
      anyOf: [
        { type: "array", items: { type: "integer" }, minItems: 2, maxItems: 2 },
        { type: "string" },
        { type: "null" },
      ],
    },
    label: { type: ["integer", "null"] },
  },
  required: ["text"],
  additionalProperties: false,
};

test("keeps vision tools while excluding shell and broad system tools", () => {
  const tools = [
    { name: "windows_Click" },
    { name: "windows_PowerShell" },
    { name: "FileSystem" },
    { name: "windows_Process" },
    { name: "Registry" },
    { name: "windows_Screenshot" },
    { name: "Screenshot" },
  ];

  assert.deepEqual(
    filterMcpTools(tools).map(({ name }) => name),
    ["windows_Click", "windows_Screenshot", "Screenshot"],
  );
});

test("adds Windows App launch guidance to the tool description", () => {
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_App",
        description: "Launch and manage applications.",
        schema: windowsAppSchema,
        invoke: async () => "launched",
      },
    ],
    async () => false,
  );

  assert.match(tool.description, /mode='launch'/);
  assert.match(tool.description, /launch_executable mode is unavailable/);
  assert.match(tool.description, /shortcut='win\+i'/);
});

test("rejects executable launch mode for the Windows App tool", async () => {
  let executionCount = 0;
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_App",
        description: "Launch and manage applications.",
        schema: windowsAppSchema,
        invoke: async () => {
          executionCount += 1;
          return "launched";
        },
      },
    ],
    async () => true,
  );

  await assert.rejects(
    tool.invoke({
      mode: "launch_executable",
      executable: "C:\\Windows\\System32\\notepad.exe",
    }),
  );
  assert.equal(executionCount, 0);
});

test("recognizes only simple direct app-launch requests", () => {
  assert.equal(matchDirectAppLaunch("Open Notepad."), "Notepad");
  assert.equal(matchDirectAppLaunch("Please launch Visual Studio Code"), "Visual Studio Code");
  assert.equal(matchDirectAppLaunch("Open Notepad and create a file"), null);
  assert.equal(matchDirectAppLaunch("How do I open Notepad?"), null);
});

test("runs a direct app-launch request through the approval-gated App tool", async () => {
  const calls = [];
  let approvalCount = 0;
  const [appTool] = createApprovalGatedTools(
    [
      {
        name: "windows_App",
        description: "Launch and manage applications.",
        schema: windowsAppSchema,
        invoke: async (input) => {
          calls.push(input);
          return "Notepad launch was requested.";
        },
      },
    ],
    async () => {
      approvalCount += 1;
      return true;
    },
  );
  const result = await executeDirectAppLaunch("Open Notepad", [appTool]);

  assert.deepEqual(calls, [{ mode: "launch", name: "Notepad" }]);
  assert.equal(approvalCount, 1);
  assert.deepEqual(result, {
    appName: "Notepad",
    result: "Notepad launch was requested.",
  });
});

test("reports when direct app launching is not configured", async () => {
  await assert.rejects(
    executeDirectAppLaunch("Open Notepad", []),
    /App launching is unavailable/,
  );
});

test("does not execute an MCP tool when the user denies approval", async () => {
  let executionCount = 0;
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Click a UI element.",
        schema,
        invoke: async () => {
          executionCount += 1;
          return "clicked";
        },
      },
    ],
    async () => false,
  );

  const result = await tool.invoke({ target: "Save" });

  assert.equal(
    result,
    "The user did not approve this action. It was not executed.",
  );
  assert.equal(executionCount, 0);
});

test("executes an MCP tool only after explicit approval", async () => {
  let executionCount = 0;
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Click a UI element.",
        schema,
        invoke: async () => {
          executionCount += 1;
          return "clicked";
        },
      },
    ],
    async () => true,
  );

  const result = await tool.invoke({ target: "Save" });

  assert.equal(result, "clicked");
  assert.equal(executionCount, 1);
});

test("does not treat an MCP error result as a successful tool result", async () => {
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Click a UI element.",
        schema,
        invoke: async () => ({
          isError: true,
          content: [{ type: "text", text: "Target was not found." }],
        }),
      },
    ],
    async () => true,
  );

  await assert.rejects(tool.invoke({ target: "Save" }), /Target was not found/);
});

test("serializes concurrent desktop action sessions", async () => {
  let activeCalls = 0;
  let maximumConcurrentCalls = 0;
  const createActionTool = (session) =>
    createApprovalGatedTools(
      [
        {
          name: "windows_customAction",
          description: "Perform a desktop action.",
          schema,
          invoke: async () => {
            activeCalls += 1;
            maximumConcurrentCalls = Math.max(
              maximumConcurrentCalls,
              activeCalls,
            );
            await new Promise((resolve) => setTimeout(resolve, 10));
            activeCalls -= 1;
            return "completed";
          },
        },
      ],
      async () => true,
      undefined,
      session,
    )[0];
  const firstSession = createDesktopActionSession();
  const secondSession = createDesktopActionSession();
  const firstTool = createActionTool(firstSession);
  const secondTool = createActionTool(secondSession);

  try {
    const firstCall = firstTool.invoke({ target: "first" });
    const secondCall = secondTool.invoke({ target: "second" });
    assert.equal(await firstCall, "completed");
    firstSession.release();
    assert.equal(await secondCall, "completed");
    assert.equal(maximumConcurrentCalls, 1);
  } finally {
    firstSession.release();
    secondSession.release();
  }
});

test("blocks a repeated tool call with identical arguments", async () => {
  let executionCount = 0;
  const session = createDesktopActionSession();
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "Wait",
        description: "Wait for a short period.",
        schema: {
          type: "object",
          properties: { seconds: { type: "integer" } },
          required: ["seconds"],
          additionalProperties: false,
        },
        invoke: async () => {
          executionCount += 1;
          return "Waited.";
        },
      },
    ],
    async () => true,
    undefined,
    session,
  );

  try {
    assert.equal(await tool.invoke({ seconds: 2 }), "Waited.");
    await assert.rejects(
      tool.invoke({ seconds: 2 }),
      /Repeated tool call "Wait" with identical arguments was blocked/,
    );
    assert.equal(executionCount, 1);
  } finally {
    session.release();
  }
});

test("limits the number of MCP calls in a request", async () => {
  let executionCount = 0;
  const session = createDesktopActionSession();
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Perform a desktop action.",
        schema,
        invoke: async () => {
          executionCount += 1;
          return "completed";
        },
      },
    ],
    async () => true,
    undefined,
    session,
  );

  try {
    for (let index = 0; index < 6; index += 1) {
      assert.equal(await tool.invoke({ target: `step-${index}` }), "completed");
    }
    await assert.rejects(
      tool.invoke({ target: "seventh-step" }),
      /Stopped after 6 MCP tool calls/,
    );
    assert.equal(executionCount, 6);
  } finally {
    session.release();
  }
});

test("stops queued actions in a request after a tool failure", async () => {
  let executionCount = 0;
  const session = createDesktopActionSession();
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Perform a desktop action.",
        schema,
        invoke: async () => {
          executionCount += 1;
          throw new Error("CONTROL_PREEMPTED");
        },
      },
    ],
    async () => true,
    undefined,
    session,
  );

  try {
    const firstCall = tool.invoke({ target: "first" });
    const secondCall = tool.invoke({ target: "second" });
    await assert.rejects(firstCall, /CONTROL_PREEMPTED/);
    await assert.rejects(secondCall, /previous tool call failed/);
    assert.equal(executionCount, 1);
  } finally {
    session.release();
  }
});

test("ToolNode propagates failed tool calls instead of returning tool messages", async () => {
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "windows_customAction",
        description: "Perform a desktop action.",
        schema,
        invoke: async () => ({
          isError: true,
          content: [{ type: "text", text: "CONTROL_PREEMPTED" }],
        }),
      },
    ],
    async () => true,
  );
  const node = new ToolNode([tool], { handleToolErrors: false });

  await assert.rejects(
    node.invoke({
      messages: [
        new AIMessage({
          content: "",
          tool_calls: [
            {
              id: "failed-desktop-action",
              name: "windows_customAction",
              args: { target: "Save" },
              type: "tool_call",
            },
          ],
        }),
      ],
    }),
    /CONTROL_PREEMPTED/,
  );
});

test("requires a target for Type before asking for approval or invoking MCP", async () => {
  let approvalCount = 0;
  let executionCount = 0;
  let invocationInput;
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "Type",
        description: "Type text.",
        schema: windowsTypeSchema,
        invoke: async (input) => {
          executionCount += 1;
          invocationInput = input;
          return "Typed.";
        },
      },
    ],
    async () => {
      approvalCount += 1;
      return true;
    },
  );

  await assert.rejects(
    tool.invoke({ text: "hello" }),
    /did not match expected schema/,
  );
  assert.equal(approvalCount, 0);
  assert.equal(executionCount, 0);
  assert.deepEqual(tool.schema.allOf[0].anyOf, [
    { required: ["loc"] },
    { required: ["label"] },
  ]);

  assert.equal(await tool.invoke({ text: "hello", label: 7 }), "Typed.");
  assert.deepEqual(invocationInput, { text: "hello", label: 7 });
  assert.equal(approvalCount, 1);
  assert.equal(executionCount, 1);
});

test("uses a Snapshot image for visual analysis and forces use_vision", async () => {
  let toolInput;
  let visionInput;
  const [tool] = createApprovalGatedTools(
    [
      {
        name: "Snapshot",
        description: "Inspect the current screen.",
        schema: {
          type: "object",
          properties: { use_vision: { type: "boolean" } },
          additionalProperties: false,
        },
        invoke: async (input) => {
          toolInput = input;
          return {
            content: [
              { type: "text", text: "Screenshot Size: 1920x1080" },
              {
                type: "image",
                data: "aGVsbG8=",
                mimeType: "image/png",
              },
            ],
          };
        },
      },
    ],
    async () => true,
    async (input) => {
      visionInput = input;
      return "A text field is visible.";
    },
  );

  const result = await tool.invoke({
    use_vision: false,
    screenshot_scale: "100%",
    screenshot_origin: "center",
    view_mode: "desktop",
  });

  assert.deepEqual(toolInput, { use_vision: true });
  assert.equal(visionInput.toolName, "Snapshot");
  assert.equal(visionInput.text, "Screenshot Size: 1920x1080");
  assert.deepEqual(visionInput.images, [
    { data: "aGVsbG8=", mimeType: "image/png" },
  ]);
  assert.match(result, /A text field is visible/);
});
