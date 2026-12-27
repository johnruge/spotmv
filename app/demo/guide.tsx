"use client";

import { useEffect, useRef } from "react";
import type { Progress } from "@/components/desk/desk";
import { LIKED_SONGS } from "@/lib/music/service";
import styles from "./guide.module.css";

interface Step {
  readonly says: string;
  /** What the pointer goes to first, and where it takes it, if it drags. */
  readonly from: string;
  readonly to?: string;
}

const STEPS: Record<Progress, Step> = {
  start: {
    says: "Drag this to another playlist",
    from: '[data-slot] button[data-uris], [data-slot] [data-uri]',
    to: "[data-drop-list]",
  },
  waiting: { says: "Check it before it’s saved", from: '[data-guide="review"]' },
  saved: { says: "Changed your mind? Put it all back", from: '[data-guide="undo"]' },
  done: { says: "You can sort a playlist too", from: '[data-slot] [data-guide="sort"]' },
};

/** How long after the last touch or click the pointer comes back. */
const QUIET = 3500;
/** How far into something tall the pointer goes. */
const REACH = 240;

/**
 * A pointer that acts out the next thing to try, over and over until it's been
 * done. It's only a drawing: it changes nothing, and gets out of the way as soon
 * as the real one is used.
 */
export function Guide({ progress }: { progress: Progress }) {
  const layer = useRef<HTMLDivElement>(null);
  const step = STEPS[progress];

  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    let stopped = false;
    let resumeAt = performance.now() + (progress === "start" ? 900 : 1200);
    let playing: AbortController | null = null;

    const interrupt = () => {
      resumeAt = performance.now() + QUIET;
      playing?.abort();
    };
    const run = async () => {
      while (!stopped) {
        await wait(150);
        if (stopped || performance.now() < resumeAt || isBusy()) continue;
        const route = findRoute(step);
        if (!route) continue;
        playing = new AbortController();
        await play(element, route, playing.signal);
        resumeAt = Math.max(resumeAt, performance.now() + 900);
      }
    };
    void run();
    const events = ["pointerdown", "keydown", "wheel", "resize"] as const;
    for (const type of events) window.addEventListener(type, interrupt, { capture: true, passive: true });
    return () => {
      stopped = true;
      playing?.abort();
      for (const type of events) window.removeEventListener(type, interrupt, true);
    };
  }, [step, progress]);

  return (
    <div ref={layer} className={styles.layer} aria-hidden="true">
      <div className={styles.glow} />
      <div className={styles.hand}>
        <div className={styles.held} />
        <svg className={styles.pointer} width="28" height="28" viewBox="0 0 24 24">
          <path d="M5 3l14 8.5-6.2 1.3L9.5 19z" />
        </svg>
        <p>
          <span className={styles.mouse}>{step.says}</span>
          {/* On a touch screen, dragging starts with a long press. */}
          <span className={styles.touch}>{step.to ? "Hold, then drag it to a playlist" : step.says}</span>
        </p>
      </div>
    </div>
  );
}

interface Route {
  readonly source: HTMLElement;
  readonly from: DOMRect;
  readonly target: DOMRect | null;
}

function findRoute({ from, to }: Step): Route | null {
  const source = [...document.querySelectorAll<HTMLElement>(from)].find(isInView);
  if (!source) return null;
  if (!to) return { source, from: source.getBoundingClientRect(), target: null };
  const home = source.closest<HTMLElement>("[data-drop-list]")?.dataset.dropList;
  const others = [...document.querySelectorAll<HTMLElement>(to)].filter(
    (list) => list.dataset.dropList !== home && isInView(list),
  );
  // An open playlist is easier to see than its row in the library, and an empty one best of all.
  const open = others.filter((list) => list.dataset.slot);
  const target =
    open.find((list) => !list.querySelector("[data-uri], [data-uris]")) ??
    open[0] ??
    others.find((list) => list.dataset.dropList !== LIKED_SONGS);
  return target ? { source, from: source.getBoundingClientRect(), target: target.getBoundingClientRect() } : null;
}

/** Whether the part the pointer goes to can be seen. */
function isInView(element: HTMLElement): boolean {
  const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0) return false;
  const x = (left + right) / 2;
  const y = Math.min((top + bottom) / 2, top + REACH);
  // Something else on top, or scrolled out of its box, and this isn't what's found there.
  return element.contains(document.elementFromPoint(x, y));
}

/** Dialogs and menus have the user's attention already. */
function isBusy(): boolean {
  return (
    document.hidden ||
    document.documentElement.hasAttribute("data-dragging") ||
    document.querySelector("dialog[open], [popover]:popover-open, input:focus, [data-dragging]") !== null
  );
}

async function play(layer: HTMLElement, { source, from, target }: Route, signal: AbortSignal): Promise<void> {
  const hand = layer.querySelector<HTMLElement>(`.${styles.hand}`)!;
  const held = layer.querySelector<HTMLElement>(`.${styles.held}`)!;
  const glow = layer.querySelector<HTMLElement>(`.${styles.glow}`)!;
  const running: Animation[] = [];
  const animate = (element: HTMLElement, frames: Keyframe[], duration: number, easing = "cubic-bezier(0.45, 0, 0.2, 1)") => {
    const animation = element.animate(frames, { duration, easing, fill: "forwards" });
    running.push(animation);
    return animation.finished;
  };
  const stop = () => running.forEach((animation) => animation.cancel());
  signal.addEventListener("abort", stop);

  const start = { x: from.left + from.width / 2, y: from.top + Math.min(from.height / 2, REACH) };
  const at = ({ x, y }: { x: number; y: number }) => `translate(${x}px, ${y}px)`;
  const end = target && { x: target.left + target.width / 2, y: target.top + Math.min(target.height / 2, REACH) };
  // The words sit under the pointer, moved over if they'd leave the screen on the way.
  const half = hand.querySelector("p")!.offsetWidth / 2 + 12;
  const xs = [start.x, end?.x ?? start.x];
  const shift = Math.max(0, half - Math.min(...xs)) || Math.min(0, window.innerWidth - half - Math.max(...xs));
  hand.style.setProperty("--shift", `${shift}px`);
  hand.dataset.lift = String(start.y + 90 > window.innerHeight);

  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(glow, from);
      await Promise.all([
        animate(glow, [{ opacity: 1 }, { opacity: 1 }], 4000),
        animate(hand, [{ transform: at(start), opacity: 1 }, { transform: at(start), opacity: 1 }], 4000),
      ]);
      return;
    }
    const before = { x: start.x + 60, y: start.y + (hand.dataset.lift === "true" ? -70 : 70) };
    await animate(hand, [{ transform: at(before), opacity: 0 }, { transform: at(start), opacity: 1 }], 700);
    await wait(500);
    signal.throwIfAborted();

    if (!end) {
      place(glow, from);
      await Promise.all([
        animate(hand, [{ transform: at(start) }, { transform: `${at(start)} scale(0.88)` }, { transform: at(start) }], 350),
        animate(glow, [{ opacity: 0 }, { opacity: 1 }], 350),
      ]);
      await wait(1800);
    } else {
      // Carries a copy of the covers. The real ones stay where they are.
      held.replaceChildren(coverOf(source));
      await animate(held, [{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], 250);
      const middle = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 30 };
      await animate(hand, [{ transform: at(start) }, { transform: at(middle) }, { transform: at(end) }], 1500);
      signal.throwIfAborted();
      place(glow, target);
      await animate(glow, [{ opacity: 0 }, { opacity: 1 }], 250);
      await animate(held, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.6 }], 350);
      await wait(900);
    }
    signal.throwIfAborted();
    await Promise.all([
      animate(hand, [{ opacity: 1 }, { opacity: 0 }], 300),
      animate(glow, [{ opacity: 1 }, { opacity: 0 }], 300),
    ]);
  } catch {
    // Interrupted, which is the point.
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    held.replaceChildren();
  }
}

function coverOf(source: HTMLElement): Node {
  // Inside a box like the one it came from, so it's drawn the same way.
  const box = document.createElement("div");
  box.className = source.className;
  box.style.width = `${source.offsetWidth}px`;
  box.append(source.firstElementChild!.cloneNode(true));
  return box;
}

function place(element: HTMLElement, { left, top, width, height }: DOMRect): void {
  Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
