import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";

interface ClientToServerEvents {
  "client:ping": () => void;
}

interface ServerToClientEvents {
  "server:ready": (data: { message: string }) => void;
  "server:pong": (data: { timestamp: string }) => void;
}

const app = express();
const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:1420",
  },
});

const port = Number(process.env.PORT ?? 3001);

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

io.on("connection", (socket) => {
  console.log(`Socket connected: ${socket.id}`);
  socket.emit("server:ready", { message: "Connected to the Mitter backend." });

  socket.on("client:ping", () => {
    socket.emit("server:pong", { timestamp: new Date().toISOString() });
  });
});

httpServer.listen(port, "127.0.0.1", () => {
  console.log(`Mitter backend listening on http://127.0.0.1:${port}`);
});
