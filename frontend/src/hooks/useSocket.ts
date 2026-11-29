import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";

interface ServerToClientEvents {
  "server:ready": (data: { message: string }) => void;
  "server:pong": (data: { timestamp: string }) => void;
}

interface ClientToServerEvents {
  "client:ping": () => void;
}

export type SocketStatus = "connecting" | "connected" | "disconnected";

const backendUrl = import.meta.env.VITE_SOCKET_URL ?? "http://localhost:3001";

export function useSocket(url = backendUrl) {
  const [socket, setSocket] =
    useState<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const [status, setStatus] = useState<SocketStatus>("connecting");

  useEffect(() => {
    const connection = io(url);
    setSocket(connection);

    const handleConnect = () => setStatus("connected");
    const handleDisconnect = () => setStatus("disconnected");
    const handleConnectError = () => setStatus("disconnected");

    connection.on("connect", handleConnect);
    connection.on("disconnect", handleDisconnect);
    connection.on("connect_error", handleConnectError);

    return () => {
      connection.off("connect", handleConnect);
      connection.off("disconnect", handleDisconnect);
      connection.off("connect_error", handleConnectError);
      connection.disconnect();
    };
  }, [url]);

  return { socket, status };
}
