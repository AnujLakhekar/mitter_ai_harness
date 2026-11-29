import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
}

interface ServerToClientEvents {
  "server:ready": (data: { message: string }) => void;
  "server:pong": (data: { timestamp: string }) => void;
  "chat:delta": (data: { requestId: string; delta: string }) => void;
  "chat:response": (data: { requestId: string; message: string }) => void;
  "chat:error": (data: { requestId: string; message: string }) => void;
}

interface ClientToServerEvents {
  "client:ping": () => void;
  "chat:send": (data: { requestId: string; message: string }) => void;
}

export type SocketStatus = "connecting" | "connected" | "disconnected";

const backendUrl = import.meta.env.VITE_SOCKET_URL ?? "http://localhost:3001";

export function useSocket(url = backendUrl) {
  const [socket, setSocket] =
    useState<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [isStreamingResponse, setIsStreamingResponse] = useState(false);

  useEffect(() => {
    const connection = io(url);
    setSocket(connection);

    const handleConnect = () => setStatus("connected");
    const handleDisconnect = () => setStatus("disconnected");
    const handleConnectError = () => setStatus("disconnected");
    const handleChatDelta = ({
      requestId,
      delta,
    }: {
      requestId: string;
      delta: string;
    }) => {
      setIsStreamingResponse(true);
      const messageId = `${requestId}-assistant`;
      setMessages((current) => {
        const existingMessage = current.find((message) => message.id === messageId);
        if (!existingMessage) {
          return [
            ...current,
            { id: messageId, role: "assistant", content: delta },
          ];
        }
        return current.map((message) =>
          message.id === messageId
            ? { ...message, content: message.content + delta }
            : message,
        );
      });
    };
    const handleChatResponse = ({
      requestId,
      message,
    }: {
      requestId: string;
      message: string;
    }) => {
      setIsStreamingResponse(false);
      const messageId = `${requestId}-assistant`;
      setMessages((current) => {
        const exists = current.some((entry) => entry.id === messageId);
        return exists
          ? current.map((entry) =>
              entry.id === messageId ? { ...entry, content: message } : entry,
            )
          : [...current, { id: messageId, role: "assistant", content: message }];
      });
      setPendingRequestId((current) =>
        current === requestId ? null : current,
      );
    };
    const handleChatError = ({
      requestId,
      message,
    }: {
      requestId: string;
      message: string;
    }) => {
      setIsStreamingResponse(false);
      setMessages((current) => [
        ...current,
        { id: `${requestId}-error`, role: "error", content: message },
      ]);
      setPendingRequestId((current) =>
        current === requestId ? null : current,
      );
    };

    connection.on("connect", handleConnect);
    connection.on("disconnect", handleDisconnect);
    connection.on("connect_error", handleConnectError);
    connection.on("chat:delta", handleChatDelta);
    connection.on("chat:response", handleChatResponse);
    connection.on("chat:error", handleChatError);

    return () => {
      connection.off("connect", handleConnect);
      connection.off("disconnect", handleDisconnect);
      connection.off("connect_error", handleConnectError);
      connection.off("chat:delta", handleChatDelta);
      connection.off("chat:response", handleChatResponse);
      connection.off("chat:error", handleChatError);
      connection.disconnect();
    };
  }, [url]);

  function sendMessage(message: string) {
    const content = message.trim();
    if (!socket?.connected || !content || pendingRequestId) return false;

    const requestId = crypto.randomUUID();
    setMessages((current) => [
      ...current,
      { id: `${requestId}-user`, role: "user", content },
    ]);
    setPendingRequestId(requestId);
    setIsStreamingResponse(false);
    socket.emit("chat:send", { requestId, message: content });
    return true;
  }

  return {
    socket,
    status,
    messages,
    isResponding: pendingRequestId !== null,
    isStreamingResponse,
    sendMessage,
  };
}
