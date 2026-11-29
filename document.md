# Mitter Project Guide

Mitter is a small desktop application with a React and TypeScript interface,
a Tauri (Rust) desktop shell, and an Express + Socket.IO backend. The frontend
is organized into focused components so new interface features can be added
without growing the app entry point.

## Project structure

```text
mitter/
├── document.md                  # This project and code structure guide
├── backend/
│   ├── model/
│   │   ├── events.js            # Socket chat requests and Ollama responses
│   │   └── model.js             # Ollama chat model and LangGraph agent
│   ├── utils/
│   │   └── model.utiles.js      # Agent message trace parser
│   ├── src/
│   │   └── server.js            # Express HTTP server and Socket.IO events
│   ├── .gitignore
│   ├── package.json             # Backend scripts and dependencies
│   ├── package-lock.json        # Locked backend dependency versions
│   └── .env                     # Local environment variables (not committed)
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Notch.tsx        # Composes the notch and connects UI to socket state
    │   │   ├── Notch.css        # Notch-specific visual styles
    │   │   ├── NotchEar.tsx     # One curved edge of the notch
    │   │   ├── NotchPill.tsx    # Mitter pill and backend status indicator
    │   │   ├── ChatPanel.tsx    # Expandable prompt and response interface
    │   │   ├── ChatPanel.test.tsx # Chat panel rendering tests
    │   │   ├── ThinkingIndicator.tsx # Model activity orb and status
    │   │   └── ShimmerText.tsx  # Animated streamed-text treatment
    │   ├── hooks/
    │   │   └── useSocket.ts     # Typed Socket.IO connection lifecycle and status
    │   ├── libs/
    │   │   └── Resizer.ts       # Tauri window sizing and top-center positioning
    │   ├── App.tsx              # Application component entry point
    │   ├── App.css              # Global reset, transparent window, and base styles
    │   ├── main.tsx             # React DOM bootstrap
    │   └── vite-env.d.ts        # Vite client type declarations
    ├── src-tauri/
    │   ├── capabilities/
    │   │   └── default.json     # Window permissions used by the app
    │   ├── icons/               # Desktop and platform bundle icons
    │   ├── src/
    │   │   ├── lib.rs           # Tauri app builder and plugins
    │   │   └── main.rs          # Desktop application entry point
    │   ├── build.rs             # Tauri build integration
    │   ├── Cargo.toml           # Rust dependencies and build settings
    │   ├── Cargo.lock           # Locked Rust dependency versions
    │   └── tauri.conf.json      # Window, bundle, and dev/build commands
    ├── index.html               # Vite HTML entry
    ├── vite.config.ts           # Vite, React, Tailwind, and Tauri dev settings
    ├── package.json             # Frontend scripts and dependencies
    ├── package-lock.json        # Locked frontend dependency versions
    └── tsconfig.json            # Frontend TypeScript configuration
```

Generated files such as `frontend/dist/`, `frontend/node_modules/`, and
`backend/dist/` are build output or installed dependencies, not source files.

## Frontend responsibilities

- `src/main.tsx` mounts the React application.
- `src/App.tsx` is deliberately small; it loads global styles and renders
  `Notch`.
- `src/components/Notch.tsx` combines the two ears and pill, starts the
  `useSocket` hook, and resizes the Tauri window to fit the notch.
- `src/components/NotchEar.tsx` draws either curved edge. Its `side` prop
  selects the left or right shape.
- `src/components/NotchPill.tsx` renders the draggable pill and maps the
  socket's `connecting`, `connected`, or `disconnected` state to an accessible
  status indicator. Clicking the pill expands or collapses the chat panel.
- `src/components/ChatPanel.tsx` provides the prompt input, chat history, and
  response/error display, with a clover bot avatar beside assistant messages.
- `src/components/ThinkingIndicator.tsx` replaces the pill's "Mitter" label
  with a `thinking-orbs` activity indicator. It shows connecting, ready,
  thinking, composing, or offline status; the adjacent color dot independently
  reports backend connectivity. `src/components/ShimmerText.tsx` adds a local
  shimmer to response text while it streams.
- `src/components/Notch.css` contains styles specific to the notch.
- `src/App.css` contains document-level reset and transparent-window styles.
- `src/hooks/useSocket.ts` owns the Socket.IO client lifecycle and chat event
  flow. It returns the socket, connection status, messages, streaming state,
  and a `sendMessage` function; it removes listeners and disconnects on
  cleanup. The server URL comes from `VITE_SOCKET_URL` (default:
  `http://localhost:3001`).
- `src/libs/Resizer.ts` uses the Tauri window API to resize and horizontally
  center the desktop window at the top of the current monitor.

When adding UI, prefer a focused component under `src/components/`, with its
own stylesheet when appropriate. Keep `App.tsx` as the composition entry point
and put reusable connection or state behavior in `src/hooks/`.

## Backend responsibilities and events

`backend/src/server.js` creates an Express app and attaches Socket.IO to the
same HTTP server. `backend/model/events.js` receives chat prompts and streams
LangGraph/Ollama text deltas back to the requesting socket, followed by a
completed response or an error:

- `GET /health` responds with `{ "status": "ok" }`.
- On Socket.IO connection, the server sends `server:ready` with a message.
- A client can emit `client:ping`; the server responds with `server:pong` and
  an ISO timestamp.
- The client emits `chat:send` with a request ID and message. The backend
  sends zero or more `chat:delta` events as Ollama generates text, then
  `chat:response` or `chat:error` using the same request ID.
- Socket.IO allows the Vite origin and Tauri desktop origins by default.
  `FRONTEND_ORIGIN` can override these with one or more comma-separated
  origins.
- The server listens on `PORT`, defaulting to `3001`, and binds to
  `127.0.0.1`.

Keep the Socket.IO event names and payloads in sync between the client hook
and backend handlers when adding messages.

## Development and builds

Install dependencies once in each project:

```powershell
cd backend
npm install
cd ../frontend
npm install
```

From `frontend`, run the frontend and backend together:

```powershell
npm run dev:all
```

To start the Tauri desktop window with both services, run:

```powershell
npm run tauri dev
```

Tauri invokes `npm run dev:all` before opening the window. The Vite dev server
uses port `1420`; its configuration is in `frontend/vite.config.ts`.

Build the frontend and syntax-check the backend independently:

```powershell
cd frontend
npm run build

cd ../backend
npm run build
```

The backend runs directly from JavaScript with `npm start`; `npm run build`
checks the syntax of backend JavaScript source files.

### Environment variables

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | Backend | `3001` | HTTP and Socket.IO server port |
| `FRONTEND_ORIGIN` | Backend | `http://localhost:1420`, `http://tauri.localhost`, `tauri://localhost` | Comma-separated allowed Socket.IO origins |
| `VITE_SOCKET_URL` | Frontend | `http://localhost:3001` | Socket.IO server URL used by `useSocket` |
| `TAURI_DEV_HOST` | Frontend/Vite | unset | Optional host used for Tauri remote development and HMR |
