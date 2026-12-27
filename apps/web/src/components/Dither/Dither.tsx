'use client';

import { type CSSProperties, useEffect, useRef, useState } from 'react';
import {
  type BayerSize,
  type ColorWeights,
  type DitherMode,
  parseColor,
  parsePaletteEntry,
  readPalette,
} from './bayer';
import { createRenderer, type DitherParams, type DitherRenderer } from './renderers';
import { Ripples } from './ripples';
import styles from './Dither.module.css';

export type { BayerSize, DitherMode } from './bayer';

/**
 * Dithering algorithm. `bayer` = ordered, `atkinson` = error diffusion
 * (computed on the CPU on load/resize; the pointer trail still boils in Bayer).
 */
export const DITHER_MODE: DitherMode = 'bayer';

/** On-screen size of one dithered pixel, in CSS px. */
// export const DITHER_CELL_SIZE = 2;
/** Side of the Bayer matrix. */
// export const DITHER_MATRIX_SIZE: BayerSize = 2;

/** On-screen size of one dithered pixel, in CSS px. */
export const DITHER_CELL_SIZE = 1;
/** Side of the Bayer matrix. */
export const DITHER_MATRIX_SIZE: BayerSize = 4;

/**
 * Channel weights for picking the nearest palette colour. Plain RGB [1, 1, 1]
 * mixes all palette colours into greys; luma weights [0.299, 0.587, 0.114]
 * match by brightness, so greys fall to the darkest colour and white only.
 */
export const DITHER_COLOR_WEIGHTS: ColorWeights = [1, 1, 1];

/**
 * How far the Bayer threshold pushes a pixel before it snaps to the nearest
 * palette colour (fraction of the full 0–255 range). Higher = more mixing
 * between palette colours, lower = flatter posterized areas.
 */
export const DITHER_SPREAD = 0.45;
/**
 * Saturation boost of the source before dithering (1 = unchanged). Photos are
 * mostly neutral, so without it they land on white and the near-grey palette
 * colours and read as washed out. Leaves white untouched, so fades stay clean.
 */
export const DITHER_SATURATION = 2;
/** Extra spread under the pointer trail — the dither "boils" where the mouse passes. */
export const DITHER_TRAIL_BOOST = 1.25;
/** How far a pointer ripple spreads before it dies out, in CSS px. */
export const DITHER_RIPPLE_RADIUS = 400;
/** Lifetime of one pointer ripple, in seconds. */
export const DITHER_RIPPLE_DURATION = 1.5;

/**
 * Bottom share of the image over which the trail fades to nothing, so the
 * pointer never lights up the image's lower edge where it melts into the page.
 */
export const DITHER_TRAIL_FADE_BOTTOM = 0.5;

type DitherProps = {
  /** Source image URL. Must be same-origin or served with CORS (canvas reads its pixels). */
  src: string;
  alt?: string;
  priority?: boolean;
  mode?: DitherMode;
  matrixSize?: BayerSize;
  /** On-screen size of one dithered pixel, in CSS px. */
  cellSize?: number;
  spread?: number;
  /**
   * Palette as CSS colours, each optionally with a weight ("#ff00dc 1.2").
   * Defaults to the `--dither-palette` token.
   */
  palette?: readonly string[];
  /**
   * React to the mouse: ripples spread from where it moves, raising the spread
   * along their crests, like rings on water. Only
   * on devices with a fine hovering pointer (off on phones/tablets), only with
   * WebGL, and never with prefers-reduced-motion.
   */
  interactive?: boolean;
  trailBoost?: number;
  rippleRadius?: number;
  rippleDuration?: number;
  /** Bottom share of the image (0–1) over which the trail fades out. */
  trailFadeBottom?: number;
  /**
   * Edge where the image melts into the page: the trail fades out toward it,
   * and a cover-fit crop keeps the opposite edge anchored. Defaults to bottom
   * (top cover); a bottom cover fades out at the top.
   */
  fadeEdge?: 'top' | 'bottom';
  /** Reserves the box before the image loads (e.g. "1800 / 1055"). */
  aspectRatio?: string;
  className?: string;
};

/**
 * Image scaled to the dither grid (1 px per cell, smoothed by the browser),
 * cover-fitted: when the box is taller than the image's aspect ratio (a CSS
 * min-height), it is cropped on the sides, anchored at the top — or at the
 * bottom with `anchorBottom`.
 */
function scaleImage(
  source: HTMLImageElement,
  width: number,
  height: number,
  anchorBottom: boolean,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    const scale = Math.max(width / source.naturalWidth, height / source.naturalHeight);
    const w = source.naturalWidth * scale;
    const h = source.naturalHeight * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, (width - w) / 2, anchorBottom ? height - h : 0, w, h);
    saturate(ctx, width, height, DITHER_SATURATION);
  }
  return canvas;
}

/**
 * Pushes each pixel away from its Rec. 601 luma by `amount`. Done on the pixel
 * data rather than with `ctx.filter`, which older Safari ignores. Throws if the
 * canvas is CORS-tainted, like the renderers' setImage.
 */
function saturate(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  if (amount === 1) return;
  const image = ctx.getImageData(0, 0, width, height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = luma + (d[i] - luma) * amount;
    d[i + 1] = luma + (d[i + 1] - luma) * amount;
    d[i + 2] = luma + (d[i + 2] - luma) * amount;
  }
  ctx.putImageData(image, 0, 0);
}

function canAnimatePointer() {
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Live dithering: the image is dithered to a fixed palette in the browser (no
 * pre-processing) — in a WebGL shader, or once on the CPU as a fallback. The
 * result is multiplied onto the page background (`--color-bg`) in the shader
 * itself, so the palette's white becomes the page colour: an image that fades
 * to white fades out into the page. No CSS blend modes involved.
 *
 * The pixels come from a separate crossOrigin request so reading them isn't
 * blocked by canvas tainting. If that fails (origin not on the CDN's CORS
 * allow-list) the plain image is shown instead; without JS, <noscript> shows it.
 */
export function Dither({
  src,
  alt = '',
  priority,
  mode = DITHER_MODE,
  matrixSize = DITHER_MATRIX_SIZE,
  cellSize = DITHER_CELL_SIZE,
  spread = DITHER_SPREAD,
  palette,
  interactive = false,
  trailBoost = DITHER_TRAIL_BOOST,
  rippleRadius = DITHER_RIPPLE_RADIUS,
  rippleDuration = DITHER_RIPPLE_DURATION,
  trailFadeBottom = DITHER_TRAIL_FADE_BOTTOM,
  fadeEdge = 'bottom',
  aspectRatio,
  className,
}: DitherProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<DitherRenderer | null>(null);
  const paramsRef = useRef<DitherParams | null>(null);
  const trailRef = useRef<Ripples | null>(null);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  // Renderer for the lifetime of the canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createRenderer(canvas);
    if (!renderer) {
      setFailed(true);
      return;
    }
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Load the pixel source.
  useEffect(() => {
    const img = new globalThis.Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    if (priority) img.setAttribute('fetchpriority', 'high');
    img.onload = () => setSource(img);
    img.onerror = () => setFailed(true);
    img.src = src;
    setSource(null);
    setReady(false);
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src, priority]);

  // Dither parameters. `palette` is tracked by value (a new array each render is fine).
  const paletteKey = palette?.join(',');
  useEffect(() => {
    const root = rootRef.current;
    const renderer = rendererRef.current;
    if (!root || !renderer) return;
    const entries = (palette ?? readPalette(root)).map(parsePaletteEntry);
    const params: DitherParams = {
      mode,
      matrixSize,
      spread,
      trailBoost,
      trailFadeBottom,
      trailFadeTop: fadeEdge === 'top',
      palette: entries.map((e) => parseColor(e.color)),
      paletteWeights: entries.map((e) => e.weight),
      colorWeights: DITHER_COLOR_WEIGHTS,
      background: parseColor(getComputedStyle(root).getPropertyValue('--color-bg')),
    };
    paramsRef.current = params;
    renderer.setParams(params);
    renderer.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, matrixSize, spread, trailBoost, trailFadeBottom, fadeEdge, paletteKey]);

  // Lay the image out on the dither grid — again whenever the box resizes.
  useEffect(() => {
    const root = rootRef.current;
    const renderer = rendererRef.current;
    if (!source || !root || !renderer) return;

    const layout = () => {
      // The box follows the image's aspect ratio, unless CSS makes it taller.
      const width = Math.max(1, Math.round(root.clientWidth / cellSize));
      const height = Math.max(1, Math.round(root.clientHeight / cellSize));
      try {
        renderer.setImage(scaleImage(source, width, height, fadeEdge === 'top'));
      } catch {
        setFailed(true); // tainted: CORS headers missing
        return;
      }
      trailRef.current?.resize(root.clientWidth, root.clientHeight);
      renderer.render();
      setReady(true);
    };

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(root);
    return () => ro.disconnect();
  }, [source, cellSize, fadeEdge]);

  // Pointer ripples: redraw every frame while any is spreading, idle otherwise.
  useEffect(() => {
    const root = rootRef.current;
    const renderer = rendererRef.current;
    if (!interactive || !root || !renderer?.interactive || !canAnimatePointer()) return;

    const trail = new Ripples();
    trail.resize(root.clientWidth, root.clientHeight);
    trailRef.current = trail;

    let raf = 0;
    let lastFrame = 0;

    const tick = (now: number) => {
      const dt = lastFrame ? (now - lastFrame) / 1000 : 0;
      lastFrame = now;
      if (trail.step(dt, rippleDuration, rippleRadius)) {
        renderer.setTrail(trail.canvas);
        renderer.render();
        raf = requestAnimationFrame(tick);
      } else {
        // All ripples died out: stop the loop.
        renderer.setTrail(null);
        renderer.render();
        raf = 0;
        lastFrame = 0;
      }
    };

    // The image usually sits behind the content (pointer-events: none), so
    // listen on the window and map the pointer into the image box.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = root.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const outside =
        x < -rippleRadius ||
        y < -rippleRadius ||
        x > rect.width + rippleRadius ||
        y > rect.height + rippleRadius;
      if (outside) {
        trail.lift();
        return;
      }
      trail.move(x, y, rippleRadius);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onLeave = (e: PointerEvent) => {
      if (!e.relatedTarget) trail.lift();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onLeave);
      cancelAnimationFrame(raf);
      trailRef.current = null;
      renderer.setTrail(null);
      renderer.render();
    };
  }, [interactive, rippleRadius, rippleDuration]);

  const style: CSSProperties = {
    aspectRatio: source ? `${source.naturalWidth} / ${source.naturalHeight}` : aspectRatio,
  };

  return (
    <div
      ref={rootRef}
      className={[styles.root, className].filter(Boolean).join(' ')}
      style={style}
      data-ready={ready || undefined}
      data-fallback={failed || undefined}
      data-fade-edge={fadeEdge}
    >
      {failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className={styles.fallback} />
      ) : (
        <>
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt} className={styles.fallback} />
          </noscript>
          <canvas
            ref={canvasRef}
            className={styles.canvas}
            role={alt ? 'img' : undefined}
            aria-label={alt || undefined}
            aria-hidden={alt ? undefined : true}
          />
        </>
      )}
    </div>
  );
}
