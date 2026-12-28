"use client";

import * as m from "motion/react-m";
import Stage from "@/components/motion/stage";
import { BoatShape } from "@/components/shared/boat";
import { SeaBack, SeaFront } from "@/components/shared/sea";

const SAIL = 1.5;
const HOP = 0.7;

export default function Arrival({ onLanded }: { onLanded: () => void }) {
  return (
    <Stage>
      <div
        aria-hidden="true"
        className="relative size-full overflow-hidden bg-[#ffe767]"
      >
        <SeaBack far="h-[36%]" near="h-[32%]" />
        <svg viewBox="0 0 180 320" className="absolute z-1 inset-0 size-full">
          <m.circle
            cx="52"
            cy="84"
            r="26"
            fill="#fff8d5"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
          <g fill="#343600">
            <rect x="92" y="206" width="92" height="8" />
            <rect x="100" y="214" width="7" height="70" />
            <rect x="136" y="214" width="7" height="70" />
            <rect x="170" y="214" width="7" height="70" />
          </g>
          <rect
            x="140"
            y="160"
            width="10"
            height="46"
            rx="1.5"
            fill="#0f6476"
          />
          <rect
            x="152"
            y="152"
            width="12"
            height="54"
            rx="1.5"
            fill="#fff8d5"
          />
          <rect
            x="166"
            y="164"
            width="10"
            height="42"
            rx="1.5"
            fill="#343600"
          />
          <m.g
            initial={{ x: -100 }}
            animate={{ x: 0 }}
            transition={{ duration: SAIL, ease: [0.22, 1, 0.36, 1] }}
          >
            <m.g
              animate={{ y: [0, 3, 0], rotate: [-2, 2, -2] }}
              transition={{
                duration: 3.2,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{ transformOrigin: "44px 246px" }}
            >
              <svg
                x="-2"
                y="168"
                width="92"
                height="86.5"
                viewBox="0 0 100 94"
                color="#343600"
              >
                <BoatShape />
              </svg>
            </m.g>
          </m.g>
          <m.g
            initial={{ x: -100, y: 0, rotate: 0 }}
            animate={{
              x: [-100, 0, 0, 46, 88],
              y: [0, 0, 0, -86, -28],
              rotate: [0, 0, 0, 14, 0],
            }}
            transition={{
              duration: SAIL + HOP,
              times: [0, 0.6, 0.68, 0.84, 1],
              ease: ["circOut", "linear", "easeOut", "easeIn"],
            }}
            onAnimationComplete={onLanded}
          >
            <rect
              x="38"
              y="186"
              width="12"
              height="48"
              rx="1.5"
              fill="#a8412a"
            />
            <rect x="38" y="194" width="12" height="3" fill="#ffe767" />
            <rect x="38" y="224" width="12" height="3" fill="#ffe767" />
          </m.g>
        </svg>
        <SeaFront className="h-[27%]" />
      </div>
    </Stage>
  );
}
