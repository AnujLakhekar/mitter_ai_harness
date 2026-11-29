import type { ReactNode } from "react";

interface ShimmerTextProps {
  active: boolean;
  children: ReactNode;
}

export default function ShimmerText({ active, children }: ShimmerTextProps) {
  return (
    <span className={active ? "shimmer-text shimmer-text--active" : "shimmer-text"}>
      {children}
    </span>
  );
}
