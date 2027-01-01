"use client";

import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";

const DELAY_MS = 200;
const RUN_MS = 1600;

export default function Tally({
  to,
  suffix = "",
}: {
  to: number;
  suffix?: string;
}) {
  const shown = useRef<HTMLSpanElement>(null);
  const last = useRef(to);

  useLayoutEffect(() => {
    const el = shown.current;
    const from = last.current;
    last.current = to;
    if (!el || from === to || prefersReducedMotion()) return;
    const write = (n: number) => {
      el.textContent = `${Math.round(n)}${suffix}`;
    };
    write(from);
    const start = performance.now() + DELAY_MS;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / RUN_MS));
      write(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      write(to);
    };
  }, [to, suffix]);

  return <span ref={shown}>{`${to}${suffix}`}</span>;
}
