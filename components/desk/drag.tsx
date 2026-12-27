"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { Cover } from "@/components/ui/cover";
import type { Track } from "@/lib/music/service";
import styles from "./drag.module.css";
import { hangsUp, Swarm, type Point } from "./swarm";
import { SMALL } from "./use-small";

/** What is being dragged. */
export type Payload =
  | {
      readonly kind: "tracks";
      readonly from: string;
      readonly tracks: readonly Track[];
      /** A search result has no one place to move from, so it can only be copied. */
      readonly copyOnly?: boolean;
    }
  | { readonly kind: "artist"; readonly artist: string; readonly tracks: readonly Track[] }
  /** A whole playlist, to open somewhere. Its songs don't move. */
  | { readonly kind: "playlist"; readonly id: string; readonly name: string; readonly albums: readonly string[] };

/** Where it would land: a list for songs, a place on the desk for a playlist. */
export type Target =
  | { readonly kind: "list"; readonly id: string }
  | { readonly kind: "slot"; readonly index: number };

export interface Drag {
  readonly payload: Payload;
  /** False until the pointer has gone far enough to mean it. Nothing can be dropped before that. */
  readonly underway: boolean;
  readonly copy: boolean;
  readonly target: Target | null;
  /** Why it can't be dropped there, or null if it can. */
  readonly refusal: string | null;
  /** Whether the songs hang above the pointer rather than below it. */
  readonly up: boolean;
}

interface DragHandlers {
  /** Why this can't be dropped there. Null means it can. */
  check(payload: Payload, target: Target): string | null;
  /** Returns false if nothing came of it, and the songs swim home. */
  drop(payload: Payload, target: Target, copy: boolean): boolean;
  /** Something was dropped where it can't go. */
  refuse(reason: string): void;
}

/** Starts a drag once the pointer has moved far enough, or after a long press on a touch screen. */
type Begin = (event: ReactPointerEvent, payload: () => Payload | null) => void;

const DragContext = createContext<Drag | null>(null);
const BeginContext = createContext<Begin>(() => {});

export const useDrag = () => useContext(DragContext);
export const useBeginDrag = () => useContext(BeginContext);

/** How long a song takes to land, and how far behind it the next one is. */
export const LANDING_MS = 400;
export const LANDING_STAGGER_MS = 45;

const MAX_CARDS = 11;
/** More would hide the playlists on a phone. */
const MAX_CARDS_SMALL = 4;
const MOUSE_SLOP = 5;
const TOUCH_SLOP = 10;
/** A press that travels less than this is a shaky click, not a drag. */
const COMMIT_DISTANCE = 24;
/** Room beside a card, so the ones in the air don't leave the screen. */
const CARD_MARGIN = 22;
const LONG_PRESS_MS = 260;

interface Flight {
  readonly key: number;
  readonly cards: readonly Card[];
  readonly total: number;
}

interface Card {
  readonly key: string;
  readonly title: string;
  readonly detail: string;
  /** Null for the card that counts the rest. */
  readonly album: string | null;
  readonly origin: Point;
}

export function DragProvider({ check, drop, refuse, children }: DragHandlers & { children: ReactNode }) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const pointer = useRef<Point>({ x: 0, y: 0 });
  const swarm = useRef<Swarm | null>(null);
  const stop = useRef<(() => void) | null>(null);
  /** Works out the target again, for when things move under a pointer that doesn't. */
  const retarget = useRef<(() => void) | null>(null);
  const flights = useRef(0);

  // The latest handlers, for listeners that outlive a render.
  const handlers = useRef<DragHandlers>({ check, drop, refuse });
  useLayoutEffect(() => {
    handlers.current = { check, drop, refuse };
  });

  // Moves the cards on every frame, without going through React.
  useLayoutEffect(() => {
    if (!flight || !layer.current) return;
    const cards = cardsIn(layer.current);
    const school = new Swarm(flight.cards.map(({ origin }) => origin));
    swarm.current = school;
    const room = (cards[0]?.offsetWidth ?? 0) + CARD_MARGIN;
    let last = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const { x, y } = pointer.current;
      school.step({ x: Math.min(x, window.innerWidth - room), y }, now - last, window.innerHeight);
      last = now;
      cards.forEach((card, i) => {
        const fish = school.fish[i]!;
        card.style.transform = `translate(${fish.x}px, ${fish.y}px) rotate(${fish.tilt}deg)`;
      });
      if (retarget.current && scrollNearEdge(pointer.current)) retarget.current();
      if (swarm.current === school) frame = requestAnimationFrame(draw);
    };
    draw(last);
    return () => cancelAnimationFrame(frame);
  }, [flight]);

  useEffect(() => () => stop.current?.(), []);

  const begin = useCallback<Begin>((event, getPayload) => {
    // Control-click opens the menu on a Mac, which would swallow the release.
    if (event.button !== 0 || !event.isPrimary || event.ctrlKey) return;
    stop.current?.();

    const touch = event.pointerType === "touch";
    const source = event.currentTarget as HTMLElement;
    const { pointerId } = event;
    const start = { x: event.clientX, y: event.clientY };
    pointer.current = start;
    let current: Drag | null = null;
    let lifted: HTMLElement[] = [];
    let timer = 0;
    let copyKey = false;
    let underway = false;

    const update = () => {
      if (!current) return;
      const { payload } = current;
      const { x, y } = pointer.current;
      underway ||= Math.hypot(x - start.x, y - start.y) > COMMIT_DISTANCE;
      if (underway) retarget.current = update;
      const target = underway ? targetAt(pointer.current, payload) : null;
      const next: Drag = {
        payload,
        underway,
        copy: copyKey || (payload.kind === "tracks" && payload.copyOnly === true),
        target,
        refusal: target && handlers.current.check(payload, target),
        up: hangsUp(y, window.innerHeight),
      };
      if (!sameDrag(current, next)) {
        current = next;
        setDrag(next);
      }
    };

    const lift = () => {
      const payload = getPayload();
      if (!payload) return finish();
      const found = findOrigins(payload, source);
      lifted = found.lifted;
      for (const element of lifted) element.toggleAttribute("data-lifted", true);
      document.documentElement.toggleAttribute("data-dragging", true);
      window.getSelection()?.removeAllRanges();
      current = { payload, underway: false, copy: false, target: null, refusal: null, up: false };
      setDrag(current);
      setFlight({
        key: (flights.current += 1),
        cards: found.cards,
        total: payload.kind === "playlist" ? 0 : payload.tracks.length,
      });
      update();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      // The button was let go somewhere this page couldn't see.
      if (!touch && (e.buttons & 1) === 0) return onCancel();
      pointer.current = { x: e.clientX, y: e.clientY };
      copyKey = e.altKey;
      if (current) return update();
      const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (touch ? distance > TOUCH_SLOP : distance > MOUSE_SLOP) {
        // On a touch screen, moving before the long press means scrolling.
        if (touch) finish();
        else lift();
      }
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!current) return finish();
      copyKey = e.altKey;
      update();
      const { payload, target, copy, refusal } = current;
      // A shaky click is still a click, if it ends where it began. A long press isn't.
      const isClick = !underway && !touch && source.contains(document.elementFromPoint(e.clientX, e.clientY));
      if (!isClick) swallowNextClick();
      const origins = swarmOrigins(layer.current);
      let landed = false;
      if (target && refusal === null) {
        // Draw the result now, so the songs can land on the rows they become.
        flushSync(() => {
          landed = handlers.current.drop(payload, target, copy);
        });
      }
      finish(landed ? { target: target! } : { origins });
      if (target && refusal !== null) handlers.current.refuse(refusal);
    };

    // While songs are in the air, no other shortcut should do anything.
    const onKey = (e: KeyboardEvent) => {
      if (!current) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") onCancel();
      if (e.key !== "Alt") return;
      copyKey = e.type === "keydown";
      update();
    };

    const onCancel = () => {
      if (!current) return finish();
      swallowReleaseOf(pointerId);
      finish({ origins: swarmOrigins(layer.current) });
    };
    // Without this the page would scroll under a finger that is dragging.
    const onTouchMove = (e: TouchEvent) => {
      if (current && e.cancelable) e.preventDefault();
    };
    const onContextMenu = (e: Event) => {
      if (touch) e.preventDefault();
      else if (!current) finish();
    };

    const finish = (ending?: Ending) => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onCancel);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("contextmenu", onContextMenu);
      document.documentElement.removeAttribute("data-dragging");
      for (const element of lifted) element.removeAttribute("data-lifted");
      stop.current = null;
      retarget.current = null;
      if (!current) return;
      current = null;
      setDrag(null);
      swarm.current = null;

      const key = flights.current;
      const end = () => setFlight((now) => (now?.key === key ? null : now));
      if (ending && layer.current) void land(layer.current, ending).then(end);
      else end();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("contextmenu", onContextMenu);
    stop.current = () => finish();
    if (touch) timer = window.setTimeout(lift, LONG_PRESS_MS);
  }, []);

  return (
    <BeginContext value={begin}>
      <DragContext value={drag}>
        {children}
        {flight &&
          createPortal(
            <div ref={layer} key={flight.key} className={styles.layer} data-several={flight.cards.length > 1 || undefined} aria-hidden="true">
              {flight.cards.map((card, i) => (
                <DragCard key={card.key} card={card} depth={i} />
              ))}
              <Badge drag={drag} total={flight.total} pointer={pointer} />
            </div>,
            document.body,
          )}
      </DragContext>
    </BeginContext>
  );
}

function DragCard({ card, depth }: { card: Card; depth: number }) {
  return (
    <div
      className={styles.card}
      data-card={card.key}
      data-origin-x={card.origin.x}
      data-origin-y={card.origin.y}
      style={{ zIndex: MAX_CARDS - depth }}
    >
      {card.album !== null && <Cover album={card.album} />}
      <span className={styles.text}>
        <b>{card.title}</b>
        <small>{card.detail}</small>
      </span>
    </div>
  );
}

/** How many songs there are, and what letting go would do. */
function Badge({ drag, total, pointer }: { drag: Drag | null; total: number; pointer: { current: Point } }) {
  const badge = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const follow = () => {
      const { x, y } = pointer.current;
      if (badge.current) badge.current.style.transform = `translate(${x}px, ${y}px)`;
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [pointer]);

  if (!drag || total === 0) return null;
  return (
    <div ref={badge} className={styles.badge} data-refused={drag.refusal !== null || undefined}>
      {drag.copy && drag.refusal === null ? `+${total}` : total}
    </div>
  );
}

/** Songs either land on a target, or swim back to where they were picked up. */
type Ending = { readonly target: Target } | { readonly origins: readonly Point[] };

async function land(layer: HTMLElement, ending: Ending): Promise<void> {
  const cards = cardsIn(layer);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  await Promise.allSettled(
    cards.map((card, i) => {
      const from = getComputedStyle(card).transform;
      const home = "origins" in ending;
      const to = home ? { ...ending.origins[i]!, shrink: false } : landingSpot(ending, card.dataset.card!);
      const end = `translate(${to.x}px, ${to.y}px) scale(${to.shrink ? 0.2 : 1})`;
      return card.animate(
        [
          { transform: from, opacity: 1 },
          { transform: end, opacity: to.shrink ? 0.2 : 1, offset: 0.9 },
          { transform: end, opacity: 0 },
        ],
        {
          duration: home ? 340 : LANDING_MS + 60,
          delay: home ? 0 : i * LANDING_STAGGER_MS,
          easing: "cubic-bezier(0.3, 0.9, 0.3, 1)",
          fill: "both",
        },
      ).finished;
    }),
  );
}

/** The row a song became, if it can be seen. Otherwise the middle of whatever took it. */
function landingSpot({ target }: { target: Target }, uri: string) {
  if (target.kind === "slot") {
    const slot = document.querySelector(`[data-slot="${target.index}"]`)?.getBoundingClientRect();
    return { x: (slot?.left ?? 0) + 16, y: (slot?.top ?? 0) + 16, shrink: false };
  }
  // The same list can be in the sidebar and on the desk. Aim for the one under the pointer.
  const element = document.querySelector<HTMLElement>("[data-landing]");
  const name = CSS.escape(uri);
  // On its own, or as one of an artist's, whichever can be seen.
  const rows = [`[data-uri="${name}"]`, `[data-uris~="${name}"]`].flatMap((selector) => [
    ...(element?.querySelectorAll<HTMLElement>(selector) ?? []),
  ]);
  const row = rows.find(isVisible);
  if (row) {
    const { left, top } = row.getBoundingClientRect();
    return { x: left, y: top, shrink: false };
  }
  const box = (element?.querySelector("[data-landing-spot]") ?? element)?.getBoundingClientRect();
  return box
    ? { x: box.left + box.width / 2 - 100, y: box.top + box.height / 2 - 24, shrink: true }
    : { x: 0, y: 0, shrink: true };
}

/** Lifts the songs off their own rows where those can be seen, and off the source otherwise. */
function findOrigins(payload: Payload, source: HTMLElement): { cards: Card[]; lifted: HTMLElement[] } {
  const start = source.getBoundingClientRect();
  if (payload.kind === "playlist") {
    const origin = { x: start.left, y: start.top };
    const card = { key: payload.id, title: payload.name, detail: "Playlist", album: payload.albums[0] ?? payload.name, origin };
    return { cards: [card], lifted: [] };
  }

  const wanted = new Set(payload.tracks.map(({ uri }) => uri));
  const scope: ParentNode =
    (payload.kind === "tracks" && source.closest("[data-drop-list]")) || document;
  const lifted = [...scope.querySelectorAll<HTMLElement>("[data-uri]")].filter((row) =>
    wanted.has(row.dataset.uri!),
  );
  if (source.dataset.uris) lifted.push(source);
  const places = new Map<string, Point>();
  for (const row of lifted) {
    const { uri } = row.dataset;
    if (!uri || places.has(uri) || !isVisible(row)) continue;
    const { left, top } = row.getBoundingClientRect();
    places.set(uri, { x: left, y: top });
  }

  // The song under the pointer leads, then the ones that can be seen leaving.
  const held = source.dataset.uri;
  const rank = ({ uri }: Track) => (uri === held ? 0 : places.has(uri) ? 1 : 2);
  const most = window.matchMedia(SMALL).matches ? MAX_CARDS_SMALL : MAX_CARDS;
  const few = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : most;
  // If they don't all fit, the last card says how many more there are.
  const shown = payload.tracks.length > few && few > 1 ? few - 1 : few;
  const cards: Card[] = payload.tracks
    .toSorted((a, b) => rank(a) - rank(b))
    .slice(0, shown)
    .map((track) => ({
      key: track.uri,
      title: track.name,
      detail: track.artists.join(", "),
      album: track.album,
      origin: places.get(track.uri) ?? { x: start.left, y: start.top },
    }));
  if (shown < few && payload.tracks.length > shown) {
    const origin = { x: start.left, y: start.top };
    cards.push({ key: "more", title: `and ${payload.tracks.length - shown} more`, detail: "", album: null, origin });
  }
  return { cards, lifted };
}

function targetAt({ x, y }: Point, payload: Payload): Target | null {
  const under = document.elementFromPoint(x, y);
  for (const element of document.querySelectorAll("[data-landing]")) {
    element.removeAttribute("data-landing");
  }
  if (payload.kind === "playlist") {
    const slot = under?.closest<HTMLElement>("[data-slot]");
    return slot ? { kind: "slot", index: Number(slot.dataset.slot) } : null;
  }
  const list = under?.closest<HTMLElement>("[data-drop-list]");
  if (!list) return null;
  list.toggleAttribute("data-landing", true);
  return { kind: "list", id: list.dataset.dropList! };
}

function sameDrag(a: Drag, b: Drag): boolean {
  const place = ({ target }: Drag) =>
    target && (target.kind === "list" ? `list ${target.id}` : `slot ${target.index}`);
  return a.underway === b.underway && a.copy === b.copy && a.up === b.up && a.refusal === b.refusal && place(a) === place(b);
}

function cardsIn(layer: HTMLElement): HTMLElement[] {
  return [...layer.querySelectorAll<HTMLElement>("[data-card]")];
}

function swarmOrigins(layer: HTMLElement | null): Point[] {
  return layer
    ? cardsIn(layer).map(({ dataset }) => ({ x: Number(dataset.originX), y: Number(dataset.originY) }))
    : [];
}

function isVisible(element: HTMLElement): boolean {
  const { left, top, bottom } = element.getBoundingClientRect();
  const box = element.closest("[data-scroller]")?.getBoundingClientRect();
  return (
    top >= Math.max(box?.top ?? 0, 0) - 8 &&
    bottom <= Math.min(box?.bottom ?? Infinity, window.innerHeight) + 8 &&
    left >= 0 &&
    left < window.innerWidth
  );
}

const EDGE = 56;

/**
 * Scrolls a list, or the desk on a small screen, when the pointer waits near its
 * edge. Returns whether anything moved.
 */
function scrollNearEdge({ x, y }: Point): boolean {
  let moved = false;
  let element = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-scroller]");
  while (element) {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const { scrollLeft, scrollTop } = element;
    element.scrollBy(push(x, left, right), push(y, top, bottom));
    moved ||= element.scrollLeft !== scrollLeft || element.scrollTop !== scrollTop;
    element = element.parentElement?.closest<HTMLElement>("[data-scroller]");
  }
  // In a short window the page itself scrolls.
  const page = document.scrollingElement;
  if (page && page.scrollHeight > page.clientHeight) {
    const { scrollTop } = page;
    page.scrollBy(0, push(y, 0, window.innerHeight));
    moved ||= page.scrollTop !== scrollTop;
  }
  return moved;
}

function push(at: number, start: number, end: number): number {
  // A short list keeps a middle where nothing moves.
  const edge = Math.min(EDGE, (end - start) / 5);
  if (at < start + edge) return -Math.ceil((start + edge - at) / 6);
  if (at > end - edge) return Math.ceil((at - end + edge) / 6);
  return 0;
}

/** Letting go also clicks whatever is under the pointer, which isn't what anyone means. */
function swallowNextClick(): void {
  const swallow = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, true), 0);
}

/** After a drag is cancelled with the button still down, letting go shouldn't click either. */
function swallowReleaseOf(pointerId: number): void {
  const stop = () => {
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointerdown", stop, true);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    stop();
    swallowNextClick();
  };
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointerdown", stop, true);
}
