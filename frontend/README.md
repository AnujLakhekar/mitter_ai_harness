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

Optional environment variables:

- `PORT` changes the backend port (default `3001`).
- `FRONTEND_ORIGIN` changes the allowed Socket.IO frontend origin (default
  `http://localhost:1420`).
- `VITE_SOCKET_URL` changes the backend URL used by the frontend.
