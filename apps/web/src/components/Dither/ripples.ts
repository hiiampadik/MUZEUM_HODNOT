/** The map is kept at 1/SCALE of the image box's CSS size — it's soft anyway. */
const SCALE = 8;
/** A new ripple once the pointer has moved this share of the ripple radius. */
const SPAWN_SPACING = 0.35;
/** Oldest ripples are dropped beyond this many (fast strokes spawn a lot). */
const MAX_RIPPLES = 16;
/** Half-width of a crest, as a share of the ripple radius. */
const CREST_WIDTH = 0.16;
/** Intensity of a fresh crest (overlapping crests add up). */
const AMPLITUDE = 0.6;
/** The second, weaker crest trailing behind the first, like on water. */
const SECOND_CREST_GAP = 2.2; // in crest half-widths
const SECOND_CREST_AMPLITUDE = 0.45;
/** Longest frame step, so a ripple doesn't jump after a background tab. */
const MAX_STEP = 0.1;

type Ripple = { x: number; y: number; age: number };

/**
 * Water-like ripples spreading from where the pointer moved, as an intensity
 * map (alpha channel of a small canvas) uploaded to the dither shader as its
 * trail texture: the dither boils along the expanding rings.
 */
export class Ripples {
  readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private ripples: Ripple[] = [];
  private lastSpawn: { x: number; y: number } | null = null;

  constructor() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    this.ctx = ctx;
  }

  /** Size of the image box in CSS px. Clears the ripples. */
  resize(width: number, height: number) {
    this.canvas.width = Math.max(1, Math.ceil(width / SCALE));
    this.canvas.height = Math.max(1, Math.ceil(height / SCALE));
    this.ripples = [];
    this.lastSpawn = null;
  }

  /** Pointer at (x, y), in CSS px within the image box; spawns a ripple every so often. */
  move(x: number, y: number, radius: number) {
    const last = this.lastSpawn;
    if (last && Math.hypot(x - last.x, y - last.y) < radius * SPAWN_SPACING) return;
    this.ripples.push({ x, y, age: 0 });
    if (this.ripples.length > MAX_RIPPLES) this.ripples.shift();
    this.lastSpawn = { x, y };
  }

  /** Pointer left: the next move spawns a ripple straight away. */
  lift() {
    this.lastSpawn = null;
  }

  /**
   * Ages the ripples by `dt` seconds and redraws the map. `radius` is how far
   * a ripple travels within `duration`. Returns false once all have died out.
   */
  step(dt: number, duration: number, radius: number): boolean {
    const step = Math.min(dt, MAX_STEP);
    this.ripples = this.ripples.filter((r) => (r.age += step) < duration);

    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    const width = (radius * CREST_WIDTH) / SCALE;
    for (const ripple of this.ripples) {
      const t = ripple.age / duration;
      // Decelerates slightly and dies out quadratically, like a damped wave.
      const front = (radius * (1 - (1 - t) ** 1.5)) / SCALE + width;
      const amplitude = AMPLITUDE * (1 - t) ** 2;
      const cx = ripple.x / SCALE;
      const cy = ripple.y / SCALE;
      this.crest(cx, cy, front, width, amplitude);
      this.crest(
        cx,
        cy,
        front - SECOND_CREST_GAP * width,
        width,
        amplitude * SECOND_CREST_AMPLITUDE,
      );
    }
    return this.ripples.length > 0;
  }

  /** A soft ring peaking at radius `r`, `w` wide on each side. */
  private crest(cx: number, cy: number, r: number, w: number, alpha: number) {
    if (r <= 0 || alpha <= 0) return;
    const inner = Math.max(0, r - w);
    const outer = r + w;
    const peak = (r - inner) / (outer - inner);
    const gradient = this.ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(peak, `rgba(0, 0, 0, ${alpha})`);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(cx - outer, cy - outer, 2 * outer, 2 * outer);
  }
}
