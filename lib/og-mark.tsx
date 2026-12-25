import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

const mark = readFileSync(
  join(process.cwd(), "public/trapiche-mark.svg"),
  "base64",
);

export function markImage(px: number, rounded: boolean) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#ffe767",
        borderRadius: rounded ? px * 0.22 : 0,
      }}
    >
      <div
        style={{
          width: px * 0.8,
          height: px * 0.8,
          backgroundImage: `url(data:image/svg+xml;base64,${mark})`,
          backgroundSize: "100% 100%",
        }}
      />
    </div>,
    { width: px, height: px },
  );
}
