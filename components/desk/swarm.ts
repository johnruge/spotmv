/** How dragged songs move: each one follows the one before it, like fish in a school. */

export interface Point {
  x: number;
  y: number;
}

interface Fish extends Point {
  /** Tilts into the direction it is moving. */
  tilt: number;
}

/** Where the first card sits relative to the pointer, below it or above it. */
const LEAD = { x: 14, below: 10, above: -50 };
/** How far each card hangs from the one before it, so every one can be read. */
const HANG = 39;
/** How tall each of those cards is. */
const CARD_HEIGHT = 36;
const GATHER_MS = 260;
const STAGGER_MS = 28;

/** Whether the cards hang above the pointer, because there's more room there. */
export const hangsUp = (y: number, height: number) => y > height * 0.55;

export class Swarm {
  readonly fish: Fish[];
  private age = 0;

  constructor(origins: readonly Point[]) {
    this.fish = origins.map(({ x, y }) => ({ x, y, tilt: 0 }));
  }

  /**
   * Moves every card on by `ms`, with the first one chasing the pointer and the
   * rest in a column below it, or above it where there's more room.
   */
  step(pointer: Point, ms: number, height: number): void {
    // A long gap, such as a hidden tab, would otherwise make everything jump.
    const elapsed = Math.min(ms, 40);
    this.age += elapsed;
    const up = hangsUp(pointer.y, height);
    const lead = up && this.fish.length > 1 ? LEAD.above : LEAD.below;
    const room = (up ? pointer.y : height - pointer.y - CARD_HEIGHT) - Math.abs(lead);
    const hang = Math.min(HANG, room / Math.max(1, this.fish.length - 1)) * (up ? -1 : 1);
    let target: Point = { x: pointer.x + LEAD.x, y: pointer.y + lead };

    this.fish.forEach((fish, i) => {
      // Cards leave their rows one after another, slowly at first.
      const gathered = clamp((this.age - i * STAGGER_MS) / GATHER_MS, 0, 1);
      const pull = (i === 0 ? 0.03 : 0.024) * gathered * gathered;
      const ease = 1 - Math.exp(-pull * elapsed);
      const dx = (target.x - fish.x) * ease;
      const dy = (target.y - fish.y) * ease;
      fish.x += dx;
      fish.y += dy;

      // The faster it goes, the more it leans and sways.
      const speed = Math.hypot(dx, dy) / Math.max(elapsed, 1);
      const sway = Math.sin(this.age / 90 - i * 0.8) * Math.min(speed * 2.4, 5);
      const lean = clamp((dx / Math.max(elapsed, 1)) * 5, -9, 9) + sway;
      fish.tilt += (lean - fish.tilt) * (1 - Math.exp(-0.014 * elapsed));
      target = { x: fish.x, y: fish.y + hang };
    });
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
