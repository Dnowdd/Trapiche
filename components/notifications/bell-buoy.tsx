import { BoatShape } from "@/components/shared/boat";

export default function BellBuoy({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 128"
      className={className}
      fill="none"
    >
      <clipPath id="buoy-horizon">
        <path d="M0 0h260v94H0z" />
      </clipPath>
      <circle
        cx="182"
        cy="88"
        r="40"
        fill="#f5dd5c"
        clipPath="url(#buoy-horizon)"
      />
      <svg
        x="176"
        y="61"
        width="36"
        height="34"
        viewBox="0 0 100 94"
        color="var(--ink)"
      >
        <BoatShape />
      </svg>
      <g className="origin-[84px_98px] animate-[heave_6s_ease-in-out_infinite]">
        <path
          d="M66 78 79 28M102 78 89 28M71 60h26"
          stroke="var(--ink)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M84 30v9" stroke="var(--ink)" strokeWidth="3" />
        <path
          d="M72 58c3-3 3-7 3.500-11 .6-5 4-8.500 8.500-8.500s7.900 3.500 8.500 8.500c.5 4 .5 8 3.500 11Z"
          fill="#b98b45"
        />
        <circle cx="84" cy="62" r="3.500" fill="#b98b45" />
        <circle cx="84" cy="21" r="7" fill="#b5452b" />
        <path
          d="M52 78h64a4 4 0 0 1 4 4.500l-3 17H51l-3-17a4 4 0 0 1 4-4.500Z"
          fill="#b5452b"
        />
        <path d="M49 85h70l-1 6H50Z" fill="#fff8d5" />
      </g>
      <g fill="var(--sea)">
        <rect x="16" y="94" width="228" height="8" rx="4" />
        <rect x="48" y="107" width="148" height="6" rx="3" opacity="0.6" />
        <rect x="88" y="118" width="76" height="5" rx="2.500" opacity="0.35" />
      </g>
    </svg>
  );
}
