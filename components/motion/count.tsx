"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";

export default function Count({
  to,
  suffix = "",
}: {
  to: number;
  suffix?: string;
}) {
  const shown = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  const final = `${to.toLocaleString("pt-BR")}${suffix}`;

  useEffect(() => {
    const el = shown.current;
    if (!el || still) return;
    const run = animate(0, to, {
      duration: Math.min(1.6, 0.5 + to / 40),
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        el.textContent = `${Math.round(n).toLocaleString("pt-BR")}${suffix}`;
      },
    });
    return () => run.stop();
  }, [to, suffix, still]);

  return (
    <>
      <span ref={shown} aria-hidden="true">
        {final}
      </span>
      <span className="sr-only">{final}</span>
    </>
  );
}
