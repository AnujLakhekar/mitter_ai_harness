import { useEffect, useState } from "react";
import resizeNotch from "../libs/Resizer";
import { useSocket } from "../hooks/useSocket";
import ChatPanel from "./ChatPanel";
import NotchEar from "./NotchEar";
import NotchPill from "./NotchPill";
import "./Notch.css";

const PILL_WIDTH = 220;
const PILL_HEIGHT = 38;
const EAR_SIZE = 14;
const PANEL_WIDTH = 360;
const PANEL_HEIGHT = 430;

export default function Notch() {
  const {
    status,
    messages,
    isResponding,
    isStreamingResponse,
    sendMessage,
  } = useSocket();
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const width = isExpanded ? PANEL_WIDTH : PILL_WIDTH + EAR_SIZE * 2;
    const height = isExpanded ? PANEL_HEIGHT : PILL_HEIGHT;
    resizeNotch(width, height);
  }, [isExpanded]);

  return (
    <main className="notch">
      <div className="notch-header">
        <NotchEar side="left" />
        <NotchPill
          status={status}
          isResponding={isResponding}
          isStreamingResponse={isStreamingResponse}
          expanded={isExpanded}
          onToggle={() => setIsExpanded((expanded) => !expanded)}
        />
        <NotchEar side="right" />
      </div>
      {isExpanded && (
        <ChatPanel
          messages={messages}
          disabled={status !== "connected"}
          isResponding={isResponding}
          isStreamingResponse={isStreamingResponse}
          onSend={sendMessage}
        />
      )}
    </main>
  );
}
