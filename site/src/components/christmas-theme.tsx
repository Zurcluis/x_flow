"use client";

import { useEffect, useRef } from "react";

type Flake = {
  x: number;
  y: number;
  r: number;
  speed: number;
  driftAmp: number;
  driftPhase: number;
  driftFreq: number;
  opacity: number;
};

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
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const count = width < 640 ? 24 : 36;
    const flakes: Flake[] = Array.from({ length: count }, (_, idx) => ({
      x: ((idx + 0.5) / count) * width + (Math.random() - 0.5) * 24,
      y: Math.random() * height,
      r: 1.8 + Math.random() * 2.2,
      speed: 24 + Math.random() * 28,
      driftAmp: 10 + Math.random() * 18,
      driftPhase: Math.random() * Math.PI * 2,
      driftFreq: 0.6 + Math.random() * 0.8,
      opacity: 0.45 + Math.random() * 0.4,
    }));

    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.shadowColor = "rgba(16, 18, 17, 0.35)";
      ctx.shadowBlur = 4;

      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.driftPhase += flake.driftFreq * dt;

        if (flake.y - flake.r > height) {
          flake.y = -flake.r - 4;
          flake.x = Math.random() * width;
        }

        const drawX = flake.x + Math.sin(flake.driftPhase) * flake.driftAmp;
        ctx.beginPath();
        ctx.arc(drawX, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${flake.opacity})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    window.addEventListener("resize", resize, { passive: true });

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        window.cancelAnimationFrame(rafId);
        ctx.clearRect(0, 0, width, height);
      }
    };
    motionQuery.addEventListener("change", onMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="christmas-snowfall" aria-hidden="true" />;
}
