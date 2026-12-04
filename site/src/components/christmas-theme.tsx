import type { CSSProperties } from "react";

type FlakeConfig = {
  id: number;
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
};

// Deterministic positions/timings prevent SSR/client hydration mismatches.
const SNOWFLAKES: FlakeConfig[] = [
  { id: 1, left: "4%", size: 4, opacity: 0.45, duration: "13s", delay: "-2s", drift: "18px" },
  { id: 2, left: "9%", size: 6, opacity: 0.35, duration: "17s", delay: "-9s", drift: "-22px" },
  { id: 3, left: "14%", size: 3, opacity: 0.5, duration: "11s", delay: "-5s", drift: "12px" },
  { id: 4, left: "19%", size: 5, opacity: 0.3, duration: "15s", delay: "-11s", drift: "-16px" },
  { id: 5, left: "24%", size: 7, opacity: 0.28, duration: "19s", delay: "-4s", drift: "24px" },
  { id: 6, left: "29%", size: 4, opacity: 0.42, duration: "12.5s", delay: "-7s", drift: "-14px" },
  { id: 7, left: "34%", size: 5, opacity: 0.38, duration: "16s", delay: "-13s", drift: "20px" },
  { id: 8, left: "39%", size: 3, opacity: 0.48, duration: "10.5s", delay: "-3s", drift: "-10px" },
  { id: 9, left: "44%", size: 6, opacity: 0.32, duration: "18s", delay: "-8s", drift: "22px" },
  { id: 10, left: "49%", size: 4, opacity: 0.44, duration: "14s", delay: "-1s", drift: "-18px" },
  { id: 11, left: "54%", size: 5, opacity: 0.36, duration: "15.5s", delay: "-10s", drift: "15px" },
  { id: 12, left: "59%", size: 7, opacity: 0.25, duration: "20s", delay: "-6s", drift: "-24px" },
  { id: 13, left: "64%", size: 3, opacity: 0.5, duration: "11.5s", delay: "-12s", drift: "12px" },
  { id: 14, left: "69%", size: 5, opacity: 0.34, duration: "16.5s", delay: "-4.5s", drift: "-19px" },
  { id: 15, left: "74%", size: 4, opacity: 0.42, duration: "13.5s", delay: "-9.5s", drift: "16px" },
  { id: 16, left: "79%", size: 6, opacity: 0.3, duration: "17.5s", delay: "-2.5s", drift: "-20px" },
  { id: 17, left: "84%", size: 3, opacity: 0.46, duration: "12s", delay: "-7.5s", drift: "11px" },
  { id: 18, left: "89%", size: 5, opacity: 0.38, duration: "14.5s", delay: "-14s", drift: "-15px" },
  { id: 19, left: "94%", size: 4, opacity: 0.4, duration: "13s", delay: "-6.5s", drift: "14px" },
  { id: 20, left: "97%", size: 6, opacity: 0.28, duration: "18.5s", delay: "-11.5s", drift: "-21px" },
  { id: 21, left: "11%", size: 4, opacity: 0.32, duration: "16s", delay: "-15s", drift: "18px" },
  { id: 22, left: "32%", size: 3, opacity: 0.4, duration: "12s", delay: "-8.5s", drift: "-12px" },
  { id: 23, left: "52%", size: 4, opacity: 0.35, duration: "14.5s", delay: "-3.5s", drift: "17px" },
  { id: 24, left: "72%", size: 5, opacity: 0.3, duration: "17s", delay: "-12.5s", drift: "-16px" },
  { id: 25, left: "86%", size: 4, opacity: 0.38, duration: "13.8s", delay: "-5.5s", drift: "15px" },
];

export function SantaHat() {
  return (
    <svg
      className="christmas-hat"
      viewBox="0 0 36 30"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M5 20C6.5 9.5 14.5 3.5 24 4.5C27.5 4.9 30.5 7 31.5 10.5C28 9.2 24.5 10 23 12.5C22.2 13.8 22.8 16.5 23.5 19.5L5 20Z"
        fill="#B91C1C"
      />
      <path
        d="M8.5 17.5C10.5 10 16.5 6 23.5 6.3C20.5 7.5 17.5 11.2 16.5 17.8L8.5 17.5Z"
        fill="#DC2626"
        opacity="0.7"
      />
      <rect x="2.5" y="18.5" width="23.5" height="6.2" rx="3.1" fill="#F2F2EE" />
      <circle cx="31.5" cy="11.2" r="3.6" fill="#F2F2EE" />
    </svg>
  );
}

export function ChristmasSnowfall() {
  return (
    <div className="christmas-snowfall" aria-hidden="true">
      {SNOWFLAKES.map((flake) => {
        const style = {
          left: flake.left,
          width: `${flake.size}px`,
          height: `${flake.size}px`,
          "--flake-opacity": flake.opacity,
          "--flake-duration": flake.duration,
          "--flake-delay": flake.delay,
          "--flake-drift": flake.drift,
        } as CSSProperties;

        return <span key={flake.id} className="christmas-flake" style={style} />;
      })}
    </div>
  );
}
