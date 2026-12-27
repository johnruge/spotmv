"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { ArtistCard, ArtistGrid } from "@/components/desk/artist-card";
import pane from "@/components/desk/pane.module.css";
import { Toolbar } from "@/components/desk/toolbar";
import { Tray } from "@/components/desk/tray";
import { changesCount, formatLength, formatTime, playlists, songs } from "@/components/desk/words";
import { Brand } from "@/components/ui/brand";
import buttons from "@/components/ui/button.module.css";
import { albumsOf, Cover, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { DEMO_LIBRARY } from "@/lib/music/demo-library";
import type { TrackList } from "@/lib/music/plan";
import { artistsIn, searchLibrary } from "@/lib/music/search";
import { LIKED_SONGS } from "@/lib/music/service";
import { changedLists, project, type Lists } from "@/lib/music/staging";
import styles from "./preview.module.css";
import { moveArtist, playTour, START, type Places, type Scene } from "./tour";

const named = (name: string) => DEMO_LIBRARY.playlists.find((playlist) => playlist.name === name)!.id;
const PLACES: Places = {
  source: named("Everything, all at once"),
  empty: named("New playlist"),
  gathered: named("Gym, no skips"),
};
const OPEN = [PLACES.source, PLACES.empty, named("Road trip"), PLACES.gathered];

/** The demo's playlists, with a better name for the empty one. */
const PLAYLISTS = [
  { id: LIKED_SONGS, name: "Liked Songs", items: DEMO_LIBRARY.likedSongs },
  ...DEMO_LIBRARY.playlists
    .filter(({ owned }) => owned)
    .map(({ id, name, items }) => ({ id, name: id === PLACES.empty ? "Only SZA" : name, items })),
];
const LISTS: Lists = new Map(PLAYLISTS.map(({ id, items }) => [id, { id, items }]));
const nameOf = (id: string) => PLAYLISTS.find((playlist) => playlist.id === id)?.name ?? "";
const SZA = artistsIn([LISTS.get(PLACES.source)!]).find(({ name }) => name === "SZA")!.tracks.map(({ uri }) => uri);
const ADDED = "2025-06-01T12:00:00Z";
const ignore = () => {};

/**
 * The app at work, for the home page. It's drawn with the app's own parts and
 * worked out by its own rules, but nothing in it can be used: a script plays it.
 */
export function Preview() {
  const stage = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>(START);
  const [paused, setPaused] = useState(false);
  useTour(stage, hand, setScene, paused);

  const { lists, steps } = useMemo(
    () => project(LISTS, scene.changes.map((change, id) => ({ ...change, id, at: ADDED }))),
    [scene.changes],
  );
  useGlide(stage, lists, scene.grouping);

  return (
    <figure className={styles.preview}>
      <div ref={stage} className={styles.stage} data-density="comfortable" inert aria-hidden="true">
        <header className={styles.top}>
          <Brand />
          <div className={styles.search} data-at="search" data-open={scene.query !== null || undefined}>
            <Icon name="search" />
            {scene.query ? <b>{scene.query}</b> : "Search artists, songs and playlists"}
          </div>
          <Toolbar
            grouping={scene.grouping}
            count={4}
            density="comfortable"
            onGrouping={ignore}
            onCount={ignore}
            onDensity={ignore}
          />
          {scene.query && <Found lists={lists} query={scene.query} lifted={scene.lifted} />}
        </header>

        <div className={styles.library}>
          <p>Your library</p>
          <ul>
            {PLAYLISTS.map(({ id, name }) => {
              const { items } = lists.get(id)!;
              return (
                <li key={id} data-open={OPEN.includes(id) || undefined}>
                  <Mosaic albums={albumsOf(items)} liked={id === LIKED_SONGS} />
                  <span>
                    <b>{name}</b>
                    <small>{songs(items.length)}</small>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className={styles.panes} data-views="4">
          {OPEN.map((id) => (
            <Pane key={id} list={lists.get(id)!} scene={scene} />
          ))}
        </div>

        <div className={styles.tray}>
          <Tray
            steps={scene.saved ? [] : steps}
            lists={lists}
            nameOf={nameOf}
            canUndoSave={scene.saved}
            suggestion={null}
            onSuggestion={ignore}
            onTakeBack={ignore}
            onDiscard={ignore}
            onReview={ignore}
            onUndoSave={ignore}
          />
        </div>

        {scene.reviewing && <Review lists={lists} count={steps.length} />}
        {scene.saved && <p className={styles.toast}>Saved. {changesCount(steps.length)} made.</p>}

        <div ref={hand} className={styles.hand}>
          <div className={styles.held} />
          <svg width="30" height="30" viewBox="0 0 24 24">
            <path d="M5 3l14 8.5-6.2 1.3L9.5 19z" />
          </svg>
        </div>
      </div>
      <figcaption>
        <p key={scene.caption}>{scene.caption}</p>
        <button type="button" onClick={() => setPaused(!paused)}>
          {paused ? "Play" : "Pause"}
          <span className="visually-hidden"> the preview</span>
        </button>
      </figcaption>
    </figure>
  );
}

function Pane({ list, scene: { grouping, menu, lifted, over } }: { list: TrackList; scene: Scene }) {
  const { id, items } = list;
  const length = items.reduce((sum, { track }) => sum + track.durationMs, 0);
  return (
    <div className={`${pane.pane} ${styles.pane}`} data-pane={id} data-over={over === id ? "ready" : undefined}>
      <div className={pane.header}>
        <Mosaic albums={albumsOf(items)} className={pane.art} />
        <div className={pane.heading}>
          <h2>{nameOf(id)}</h2>
          <p>
            {songs(items.length)}
            {items.length > 0 && `, ${formatLength(length)}`}
          </p>
        </div>
        <div className={pane.tools}>
          <span className={pane.tool}><Icon name="search" /></span>
          <span className={pane.tool} data-at="sort"><Icon name="sort" /></span>
          <span className={pane.tool}><Icon name="more" /></span>
        </div>
      </div>
      <div className={`${pane.scroller} ${styles.scroller}`}>
        {items.length === 0 ? (
          <div className={pane.empty}>
            <Icon name="plus" size={26} />
            <h3>Nothing here yet</h3>
            <p>Drag some songs in to get it started.</p>
          </div>
        ) : grouping === "artists" ? (
          <Artists list={list} lifted={lifted} />
        ) : (
          <Songs list={list} />
        )}
      </div>
      {menu && id === PLACES.source && (
        <div className={styles.menu}>
          <small>Put the songs in order</small>
          <p data-at="shortest">Length, shortest first</p>
          <p>Title, A to Z</p>
          <p>Artist, A to Z</p>
          <p>Release date, newest first</p>
          <p>Date added, newest first</p>
        </div>
      )}
    </div>
  );
}

// More than fit, and no more than that.
const CARDS = 15;
const ROWS = 9;

function Artists({ list, lifted }: { list: TrackList; lifted: string | null }) {
  const artists = useMemo(() => artistsIn([list]).slice(0, CARDS), [list]);
  return (
    <ArtistGrid>
      {artists.map(({ name, tracks }) => {
        const at = `${list.id} ${name}`;
        return (
          <li key={name} data-glide={at} data-at={at} data-lifted={lifted === at || undefined}>
            <ArtistCard artist={name} tracks={tracks}>
              {songs(tracks.length)}
            </ArtistCard>
          </li>
        );
      })}
    </ArtistGrid>
  );
}

function Songs({ list }: { list: TrackList }) {
  return (
    <ul className={styles.songs}>
      {list.items.slice(0, ROWS).map(({ track: { uri, name, artists, album, durationMs } }, i) => (
        <li key={`${uri} ${i}`} data-glide={`${list.id} ${uri}`}>
          <Cover album={album} />
          <span>
            <b>{name}</b>
            <small>{artists.join(", ")}</small>
          </span>
          <small>{formatTime(durationMs)}</small>
        </li>
      ))}
    </ul>
  );
}

function Found({ lists, query, lifted }: { lists: Lists; query: string; lifted: string | null }) {
  const { artists } = useMemo(() => searchLibrary([], lists, query), [lists, query]);
  return (
    <div className={styles.found}>
      <small>Artists</small>
      <ArtistGrid>
        {artists.slice(0, 3).map(({ name, tracks, listCount }) => (
          <li key={name} data-at={`found ${name}`} data-lifted={lifted === `found ${name}` || undefined}>
            <ArtistCard artist={name} tracks={tracks}>
              {songs(tracks.length)} in {listCount} playlists
            </ArtistCard>
          </li>
        ))}
      </ArtistGrid>
    </div>
  );
}

function Review({ lists, count }: { lists: Lists; count: number }) {
  const changed = changedLists(LISTS, lists);
  // The ones that change most, as there isn't room for all of them.
  const most = changed.toSorted((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before)).slice(0, 6);
  return (
    <div className={styles.review}>
      <h3>Review your changes</h3>
      <dl>
        {most.map(({ listId, before, after }) => (
          <div key={listId}>
            <dt>
              <Mosaic albums={albumsOf(lists.get(listId)!.items)} liked={listId === LIKED_SONGS} />
              <span>{nameOf(listId)}</span>
            </dt>
            <dd>
              {before}
              <Icon name="send" size={14} />
              <b data-more={after > before || undefined}>{after}</b>
            </dd>
          </div>
        ))}
      </dl>
      <div className={styles.apply}>
        <small>
          {changesCount(count)} to {playlists(changed.length)}
        </small>
        <span className={buttons.primary} data-at="apply">Apply changes</span>
      </div>
    </div>
  );
}

/** Plays over and over while it can be seen. With less motion asked for, it shows how the first step ends. */
function useTour(
  stage: RefObject<HTMLDivElement | null>,
  hand: RefObject<HTMLDivElement | null>,
  setScene: (update: (scene: Scene) => Scene) => void,
  paused: boolean,
): void {
  const controls = useRef<{ setPaused(paused: boolean): void } | null>(null);

  useEffect(() => {
    const element = stage.current!;
    const pointer = hand.current!;
    const show = (change: Partial<Scene>) => setScene((scene) => ({ ...scene, ...change }));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (still.matches) {
      const frame = requestAnimationFrame(() => show({ changes: [moveArtist(PLACES, SZA)] }));
      return () => cancelAnimationFrame(frame);
    }

    let stopped = false;
    let asked = false;
    let seen = false;
    let started = false;
    let frozen: Animation[] = [];
    const running = () => element.getAnimations({ subtree: true }).filter(({ playState }) => playState === "running");
    const update = () => {
      const shouldRun = seen && !asked && !document.hidden;
      if (shouldRun && !started) {
        started = true;
        void loop();
      } else if (shouldRun) {
        frozen.forEach((animation) => animation.play());
        frozen = [];
      } else {
        const now = running();
        now.forEach((animation) => animation.pause());
        frozen = [...frozen, ...now];
      }
    };
    const loop = async () => {
      try {
        while (!stopped) {
          show(START);
          await playTour(element, pointer, PLACES, SZA, show);
        }
      } catch (error) {
        // Leaving the page cancels whatever it was waiting for.
        if (!stopped) throw error;
      }
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        seen = entry!.isIntersecting;
        update();
      },
      { threshold: 0.35 },
    );
    watcher.observe(element);
    document.addEventListener("visibilitychange", update);
    controls.current = {
      setPaused(next) {
        asked = next;
        update();
      },
    };
    return () => {
      stopped = true;
      watcher.disconnect();
      document.removeEventListener("visibilitychange", update);
      element.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    };
  }, [stage, hand, setScene]);

  useEffect(() => controls.current?.setPaused(paused), [paused]);
}

/** Slides whatever is still there to its new place, and fades in what has just arrived. */
function useGlide(stage: RefObject<HTMLDivElement | null>, lists: Lists, grouping: string): void {
  const before = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const now = new Map<string, { x: number; y: number }>();
    const first = before.current.size === 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const element of stage.current!.querySelectorAll<HTMLElement>("[data-glide]")) {
      const key = element.dataset.glide!;
      const place = { x: element.offsetLeft, y: element.offsetTop };
      const was = before.current.get(key);
      now.set(key, place);
      if (first || still || (was?.x === place.x && was.y === place.y)) continue;
      element.animate(
        was
          ? [{ transform: `translate(${was.x - place.x}px, ${was.y - place.y}px)` }, { transform: "none" }]
          : [{ opacity: 0, transform: "scale(0.85)" }, { opacity: 1, transform: "none" }],
        { duration: 550, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
    before.current = now;
  }, [stage, lists, grouping]);
}
