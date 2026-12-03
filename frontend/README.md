# Mitter

Mitter has a React + Vite frontend in this folder and an Express + Socket.IO
backend in `../backend`.

## Development

Install dependencies in both projects:

```powershell
cd backend
npm install
cd ../frontend
npm install
```

Start the backend and frontend together:

```powershell
npm run dev:all
```

To launch the Tauri desktop window with both services, run this from
`frontend` instead:

```powershell
npm run tauri dev
```

Mitter keeps its floating window off the taskbar and adds an icon to the system
tray. Left-click the tray icon or select **Show/Hide Mitter** from its menu to
toggle the window; select **Quit Mitter** to exit.

## Voice interaction

Press `Ctrl+W` anywhere to start listening, then press it again to stop,
transcribe locally, and send the transcription to the connected AI backend.
The shortcut is global and is consumed while Mitter is running. You can also
single-click the notch to toggle listening; double-click it or press
`Alt+Enter` to open the chat panel.

The chat panel supports Markdown/GFM replies, copy-response actions, starter
prompts, and an autosizing composer. Press `Enter` to send or `Shift+Enter` for
a new line.

The backend listens on `http://127.0.0.1:3001`. Its `GET /health` endpoint
returns `{ "status": "ok" }`. The React `useSocket` hook connects to this
Socket.IO server and exposes the connection status and socket instance.

## AI context and MCP tools

The backend uses Ollama with `qwen3.5:0.8b` by default and configures its
context window to 8,192 tokens. The composer displays the configured limit and
the estimated input-token usage once a prompt is prepared.
Conversation history is kept in backend memory for up to one hour, capped at
48 turns per conversation and 32 active conversations. Older turns are omitted
when the estimated prompt would exceed the available input budget. A fresh
conversation ID is created when the frontend starts; history is not persisted
to disk. Token counts are conservative estimates and may differ from Ollama's
exact tokenizer usage.
When details are missing, Mitter can ask a focused follow-up before acting.
Replies in the same chat are sent with the prior conversation turns; older
turns may be trimmed when the configured context limit is reached. Failed
requests are also kept in the conversation so a follow-up can refer to them.

No prompt can guarantee that an LLM will never hallucinate. Mitter asks the
model to state uncertainty and not claim unverified desktop actions succeeded.
Every MCP action also requires explicit approval in the chat UI.
An approval expands the notch so its details are visible. Press
`Ctrl+Alt+Shift+Y` to allow the current action once or
`Ctrl+Alt+Shift+N` to deny it without clicking.
Desktop tool sequences from separate chat requests are serialized to prevent
overlapping interactions. If an MCP tool fails, Mitter stops that request
instead of retrying unrelated tools and shows the failure.
To limit runaway loops, each request is capped at six MCP tool calls and
repeated identical calls are blocked.

## What Mitter can do

Without desktop tools, Mitter can answer questions, explain topics, brainstorm,
and draft or revise text you provide. Voice input transcribes locally and sends
the transcription as a chat message.

With Windows-MCP configured, Mitter can also perform supported UI actions
after you approve each one. For example:

- "Open Notepad."
- "Click the Save button in the current window."
- "Type `Meeting notes` into the selected field."
- "Press Ctrl+S."
- "Scroll down in the current window."

The exact desktop actions depend on the tools exposed by the installed
Windows-MCP version. Mitter intentionally excludes shell/command tools and
broad file-system, process, and registry tools; it cannot run arbitrary
commands or promise access to every application. Simple requests phrased as
"open/launch/start [app name]" are sent directly through the approval-gated
Windows-MCP App tool, and Mitter reports that tool's result instead of claiming
success based only on the model's response.

## Vision and desktop interaction

The default `qwen3.5:0.8b` Ollama model supports vision and tool calling.
Windows-MCP `Snapshot` requests always enable `use_vision`; returned images
are sent to the configured Ollama model for a visual description before the
agent decides what to do next. `Screenshot` is also available for faster
visual-only inspection. User-provided image attachments are not supported;
vision currently applies to local desktop snapshots.

To use a different model, set `MITTER_MODEL` to an installed Ollama model that
supports both vision and tools. A text-only model cannot analyze screenshots.
For visual actions, Mitter must first inspect the screen, then supply either a
UI label from the Snapshot tree or `loc=[x,y]` coordinates to Click, Move, and
Type. Screenshot scale and origin metadata must be applied when converting
image coordinates. Every desktop action still requires your approval.

MCP is opt-in. To connect Windows-MCP, install `uv` (which provides `uvx`),
then copy `backend/mcp-servers.example.json` to
`backend/mcp-servers.json`. The example excludes its PowerShell tool; Mitter
uses `uvx` to fetch and launch Windows-MCP and also blocks tools whose names
indicate shell or command execution. To keep the default context budget focused
on desktop interaction, Mitter also excludes Windows-MCP's broad FileSystem,
Process, and Registry tools. Snapshot and Screenshot remain available for
visual inspection, and the remaining UI tools still require approval before
execution.

From `backend`, enable the config before starting the services:

```powershell
Copy-Item mcp-servers.example.json mcp-servers.json
$env:MITTER_MCP_CONFIG = (Resolve-Path .\mcp-servers.json).Path
npm run dev
```

Add other MCP server definitions to the `servers` object in that local config.
The config is ignored by Git because it can launch local processes or contain
credentials. Desktop actions remain subject to a per-action approval prompt.

Optional environment variables:

- `PORT` changes the backend port (default `3001`).
- `FRONTEND_ORIGIN` changes the allowed Socket.IO frontend origin (default
  `http://localhost:1420`).
- `VITE_SOCKET_URL` changes the backend URL used by the frontend.
- `MITTER_MODEL` changes the Ollama model (default `qwen3.5:0.8b`; use a model
  with both vision and tool-calling support for desktop visual interaction).
- `MITTER_CONTEXT_WINDOW_TOKENS` changes the configured context limit (default
  `8192`; accepted range `4096`–`131072`).
- `MITTER_MCP_CONFIG` points to the optional MCP server JSON config.
