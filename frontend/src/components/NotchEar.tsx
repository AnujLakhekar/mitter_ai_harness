interface NotchEarProps {
  side: "left" | "right";
}

export default function NotchEar({ side }: NotchEarProps) {
  return <div aria-hidden="true" className={`notch-ear notch-ear--${side}`} />;
}
