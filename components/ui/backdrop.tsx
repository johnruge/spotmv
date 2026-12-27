"use client";

import { useEffect, useRef } from "react";
import styles from "./backdrop.module.css";

const GAP = 22;
/** How far from the pointer dots notice it. */
const REACH = 170;
/** The waves are slow, so drawing them more often than this wouldn't show. */
const FRAME_MS = 1000 / 30;

/** A sheet of small grey dots with slow waves running through it. They swell near the pointer. */
export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: -REACH, y: -REACH };
    // Trails behind the pointer, so the dots move like something heavier than a cursor.
    const swell = { ...pointer };
    let frame = 0;
    let last = 0;

    const draw = (now: number) => {
      const { innerWidth: width, innerHeight: height } = window;
      context.clearRect(0, 0, width, height);
      const time = now / 1000;
      for (let x = GAP / 2; x < width; x += GAP) {
        for (let y = GAP / 2; y < height; y += GAP) {
          const wave =
            Math.sin(x * 0.006 + y * 0.003 + time * 0.45) + Math.sin(x * -0.003 + y * 0.008 + time * 0.3);
          const near = Math.max(0, 1 - Math.hypot(x - swell.x, y - swell.y) / REACH);
          // 0 in the dips and 1 on the crests.
          const lift = Math.max(0, wave / 2) ** 1.5;
          context.globalAlpha = Math.min(0.62, 0.13 + lift * 0.3 + near * 0.3);
          const size = 1.7 + lift * 0.9 + near * 1.3;
          context.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // A little slack, because two frames at 60 Hz come to almost exactly FRAME_MS.
      // Songs in the air need every frame to themselves.
      if (now - last < FRAME_MS - 4 || document.documentElement.hasAttribute("data-dragging")) return;
      last = now;
      swell.x += (pointer.x - swell.x) * 0.14;
      swell.y += (pointer.y - swell.y) * 0.14;
      draw(now);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      const scale = Math.min(window.devicePixelRatio, 2);
      element.width = window.innerWidth * scale;
      element.height = window.innerHeight * scale;
      context.scale(scale, scale);
      context.fillStyle = "#2b3036";
      draw(last);
      if (!still.matches) frame = requestAnimationFrame(tick);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };

    start();
    window.addEventListener("resize", start);
    window.addEventListener("pointermove", onPointerMove);
    still.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", start);
      window.removeEventListener("pointermove", onPointerMove);
      still.removeEventListener("change", start);
    };
  }, []);

  return (
    <div className={styles.backdrop} aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
