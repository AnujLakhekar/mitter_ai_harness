import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import { socketChatHandler } from "../model/events.js";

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
  socket.emit("server:ready", { message: "Connected to the Mitter backend." });
  socketChatHandler(socket);
  socket.on("client:ping", () => {
    socket.emit("server:pong", { timestamp: new Date().toISOString() });
  });
});

httpServer.listen(port, "127.0.0.1", () => {
  console.log(`Mitter backend listening on http://127.0.0.1:${port}`);
});
