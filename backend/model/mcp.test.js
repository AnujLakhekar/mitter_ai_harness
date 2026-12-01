import assert from "node:assert/strict";
import test from "node:test";
import {
  createApprovalGatedTools,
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

test("keeps UI tools while excluding shell and broad system tools", () => {
  const tools = [
    { name: "windows_Click" },
    { name: "windows_PowerShell" },
    { name: "windows_FileSystem" },
    { name: "windows_Process" },
    { name: "windows_Registry" },
    { name: "windows_Screenshot" },
  ];

  assert.deepEqual(
    filterMcpTools(tools).map(({ name }) => name),
    ["windows_Click"],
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
        name: "windows_click",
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
        name: "windows_click",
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
        name: "windows_click",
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
