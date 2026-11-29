import { useEffect } from "react";
import resizeNotch from "../libs/Resizer";
import { useSocket } from "../hooks/useSocket";
import NotchEar from "./NotchEar";
import NotchPill from "./NotchPill";
import "./Notch.css";

const PILL_WIDTH = 220;
const PILL_HEIGHT = 38;
const EAR_SIZE = 14;

export default function Notch() {
  const { status } = useSocket();

  useEffect(() => {
    resizeNotch(PILL_WIDTH + EAR_SIZE * 2, PILL_HEIGHT);
  }, []);

  return (
    <main className="notch">
      <NotchEar side="left" />
      <NotchPill status={status} />
      <NotchEar side="right" />
    </main>
  );
}
