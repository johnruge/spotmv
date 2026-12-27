import type { Change } from "@/lib/music/staging";

/** What the picture of the app shows at one moment. */
export interface Scene {
  readonly caption: string;
  readonly changes: readonly Change[];
  readonly grouping: "artists" | "songs";
  /** What has been typed in the search, or null while it's closed. */
  readonly query: string | null;
  readonly menu: boolean;
  readonly reviewing: boolean;
  readonly saved: boolean;
  /** The part that's in the air, and the playlist it's over. */
  readonly lifted: string | null;
  readonly over: string | null;
}

export const START: Scene = {
  caption: "Drag an artist and all their songs go along",
  changes: [],
  grouping: "artists",
  query: null,
  menu: false,
  reviewing: false,
  saved: false,
  lifted: null,
  over: null,
};

/** Where everything happens, by the id each playlist has in the demo's library. */
export interface Places {
  readonly source: string;
  readonly empty: string;
  readonly gathered: string;
}

export const moveArtist = ({ source, empty }: Places, uris: readonly string[]): Change => ({
  kind: "move",
  from: source,
  to: empty,
  uris,
});

/**
 * Acts out the main things the app can do, once. Everything it waits for is an
 * animation, so that pausing the animations pauses all of it. Cancelling them
 * makes it throw.
 */
export async function playTour(
  stage: HTMLElement,
  hand: HTMLElement,
  places: Places,
  uris: readonly string[],
  show: (change: Partial<Scene>) => void,
): Promise<void> {
  const held = hand.firstElementChild as HTMLElement;
  const find = (at: string) => {
    const element = stage.querySelector<HTMLElement>(at);
    return element && element.offsetWidth > 0 ? element : null;
  };
  const wait = (ms: number) => hand.animate([], ms).finished;

  let here = { x: stage.clientWidth * 0.62, y: stage.clientHeight * 0.62 };
  const put = ({ x, y }: typeof here) => `translate(${x}px, ${y}px)`;
  const goTo = async (element: HTMLElement, ms = 750) => {
    const frame = stage.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const there = {
      x: box.left - frame.left + box.width / 2,
      y: box.top - frame.top + Math.min(box.height / 2, 150),
    };
    // A little off the straight line, as a hand would go.
    const middle = { x: (here.x + there.x) / 2, y: (here.y + there.y) / 2 - Math.abs(there.x - here.x) * 0.08 };
    const moving = hand.animate([{ transform: put(here) }, { transform: put(middle) }, { transform: put(there) }], {
      duration: ms,
      easing: "cubic-bezier(0.45, 0, 0.25, 1)",
    });
    here = there;
    hand.style.transform = put(there);
    await moving.finished;
  };
  const click = async (at: string) => {
    const element = find(at);
    if (!element) return false;
    await goTo(element);
    await wait(120);
    await hand.animate([{ scale: 1 }, { scale: 0.82 }, { scale: 1 }], 240).finished;
    return true;
  };
  let changes: readonly Change[] = [];
  const drag = async (at: string, to: string, change: Change, then: Partial<Scene> = {}) => {
    const card = find(`[data-at="${at}"] button`);
    const target = find(`[data-pane="${to}"]`);
    if (!card || !target) return;
    await goTo(card);
    await wait(200);
    const covers = card.firstElementChild as HTMLElement;
    // In a box like the one it came from, so that it's drawn the same way.
    const copy = document.createElement("div");
    copy.className = card.className;
    copy.style.width = `${card.offsetWidth}px`;
    copy.append(covers.cloneNode(true));
    held.replaceChildren(copy);
    held.style.opacity = "1";
    show({ lifted: at });
    await held.animate([{ scale: 1, rotate: "0deg" }, { scale: 1.08, rotate: "-5deg" }], 220).finished;
    held.style.scale = "1.08";
    held.style.rotate = "-5deg";
    // The search steps aside for what was picked out of it.
    show(then);
    const crossing = goTo(target, 1300);
    await wait(750);
    show({ over: to });
    await crossing;
    await wait(200);
    changes = [...changes, change];
    show({ changes, lifted: null, over: null });
    await held.animate([{ scale: 1.08, opacity: 1 }, { scale: 0.5, opacity: 0 }], 260).finished;
    held.removeAttribute("style");
    held.replaceChildren();
  };

  hand.style.transform = put(here);
  await hand.animate([{ opacity: 0 }, { opacity: 1 }], 400).finished;
  hand.style.opacity = "1";

  await drag(`${places.source} SZA`, places.empty, moveArtist(places, uris));
  await wait(1100);

  if (find('[data-at="search"]')) {
    show({ caption: "Search for one, and gather them from every playlist" });
    await click('[data-at="search"]');
    for (const query of ["", "d", "da", "daf", "daft"]) {
      show({ query });
      await wait(110);
    }
    await wait(500);
    const gather: Change = { kind: "collect", artist: "Daft Punk", to: places.gathered, copy: false };
    await drag("found Daft Punk", places.gathered, gather, { query: null });
    await wait(1100);
  }

  show({ caption: "Sort a playlist by length, artist, date and more" });
  if (await click(`[data-pane="${places.source}"] [data-at="sort"]`)) {
    show({ menu: true });
    await wait(350);
    await click('[data-at="shortest"]');
    changes = [...changes, { kind: "sort", listId: places.source, key: "duration", descending: false }];
    show({ menu: false, grouping: "songs", changes });
    await wait(1700);
  }

  show({ caption: "See what will change before anything is saved" });
  await click('[data-guide="review"]');
  show({ reviewing: true });
  await wait(1700);
  await click('[data-at="apply"]');
  show({ reviewing: false, saved: true });
  await wait(1000);

  show({ caption: "And if you change your mind, undo it all" });
  await click('[data-guide="undo"]');
  show({ saved: false, changes: [], grouping: "artists" });
  await wait(900);
  await hand.animate([{ opacity: 1 }, { opacity: 0 }], 300).finished;
  hand.style.opacity = "0";
  await wait(700);
}
