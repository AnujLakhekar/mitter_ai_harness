import "./../utils/env.js";
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import { socketChatHandler } from "../model/events.js";
import { closeMcpAdapter, MODEL_INFO } from "../model/model.js";
import { getMcpTools } from "../model/mcp.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin:
      process.env.FRONTEND_ORIGIN?.split(",").map((origin) => origin.trim()) ?? [
        "http://localhost:1420",
        "http://tauri.localhost",
        "tauri://localhost",
      ],
  },
});

const port = Number(process.env.PORT ?? 3001);

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

io.on("connection", (socket) => {
  console.log(`Socket connected: ${socket.id}`);
  socket.emit("server:ready", {
    message: "Connected to the Mitter backend.",
    modelName: MODEL_INFO.name,
    contextWindowTokens: MODEL_INFO.contextWindowTokens,
  });
  socketChatHandler(socket);
  socket.on("client:ping", () => {
    socket.emit("server:pong", { timestamp: new Date().toISOString() });
  });
});

httpServer.listen(port, "127.0.0.1", () => {
  console.log(`Mitter backend listening on http://127.0.0.1:${port}`);
  console.log(
    `Configured model: ${MODEL_INFO.name} (${MODEL_INFO.contextWindowTokens.toLocaleString()} context tokens)`,
  );

  void getMcpTools()
    .then((tools) => {
      console.log(`MCP tools ready: ${tools.length} tool(s) available.`);
    })
    .catch((error) => {
      console.error("MCP tools failed to load:", error instanceof Error ? error.message : error);
    });
});

let isShuttingDown = false;

async function shutdown() {
  if (isShuttingDown) return;
  isShuttingDown = true;

  await new Promise((resolve) => io.close(resolve));
  await closeMcpAdapter();
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    void shutdown().catch((error) => {
      console.error("Failed to shut down Mitter cleanly:", error);
      process.exitCode = 1;
    });
  });
}
