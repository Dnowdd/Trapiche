import { cn } from "@/lib/utils";

export function BoatShape() {
  return (
    <g fill="currentColor">
      <path d="M10 54C8 54 7 53 7.5 50.5C11 31 30 13 48 5C50 4 52 5 51 8C45 26 44 47 46 64C36 58 24 54 10 54Z" />
      <path d="M54 64C53 55 52 39 54 24C54.4 21.3 56 20.8 58 22C72 30 83 41 91 51C92.6 53 91.5 54 89 54C75 54 63 58 54 64Z" />
      <path d="M5 62C21 61 38 65 50 74C62 65 79 61 95 62C97.5 62.2 98.2 63.9 97 66L89 80C87 83 85 84 81 84C71 84 61 87 53 92Q50 94 47 92C39 87 29 84 19 84C15 84 13 83 11 80L3 66C1.8 63.9 2.5 62.2 5 62Z" />
    </g>
  );
}

export default function Boat({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 94"
      className={cn(
        "block h-auto origin-[50%_85%] animate-[heave_5.5s_ease-in-out_infinite]",
        className,
      )}
    >
      <BoatShape />
    </svg>
  );
}
