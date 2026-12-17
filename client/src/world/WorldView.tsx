import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CATALOG_BY_ID } from '../../../src/shared/island';
import { WorldRenderer, type Avoid, type Editor, type Hit } from './renderer';
import type { Plot, World } from './world';
import { cardTitle } from './cards';
import { shortDate } from '../lib/forest';

/** Night from 7pm to 6am, local time. */
export function isNightNow() {
  const h = new Date().getHours();
  return h >= 19 || h < 6;
}

export function useNight(mode: 'auto' | boolean = 'auto') {
  const [night, setNight] = useState(() => (mode === 'auto' ? isNightNow() : mode));
  useEffect(() => {
    if (mode !== 'auto') {
      setNight(mode);
      return;
    }
    const id = window.setInterval(() => setNight(isNightNow()), 60_000);
    return () => window.clearInterval(id);
  }, [mode]);
  return night;
}

interface Props {
  world: World | null;
  className?: string;
  interactive?: boolean;
  /** Glide to this plot at this CSS scale; null shows the whole island. */
  focus?: { date: string; scale: number } | null;
  /** Emit growth sparks from today's plot. */
  live?: boolean;
  selected?: string | null;
  onSelect?: (plot: Plot | null) => void;
  night?: 'auto' | boolean;
  label: string;
  children?: ReactNode;
  /** Show Mio wandering the island or tending the grove. */
  companion?: 'island' | 'grove' | null;
  /** "!" over Mio: she has a new chapter to tell. */
  companionAlert?: boolean;
  /** Build mode (see Editor in renderer.ts); null when not building. */
  editor?: Editor | null;
  onCompanion?: () => void;
  onStageUp?: (stage: number) => void;
  /** Screen space covered by HUD panels, in CSS px. */
  insets?: { left?: number; right?: number; top?: number; bottom?: number };
  /** Panels floating over the map that the scenery should keep clear of. */
  avoid?: Avoid[];
  /** Expose the renderer (zoom buttons etc.). */
  onReady?: (r: WorldRenderer) => void;
}

/**
 * The island on a canvas, with a pixel tooltip for whatever is under the
 * pointer. Everything visual lives in the renderer; this only wires React in.
 */
export default function WorldView({ world, className, interactive = true, focus, live, selected, onSelect, night = 'auto', label, children, onReady, insets, avoid, companion = null, companionAlert = false, editor = null, onCompanion, onStageUp }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = useRef<WorldRenderer | null>(null);
  const [tip, setTip] = useState<{ hit: Hit; x: number; y: number } | null>(null);
  const isNight = useNight(night);
  const nightRef = useRef(isNight);
  nightRef.current = isNight;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onCompanionRef = useRef(onCompanion);
  onCompanionRef.current = onCompanion;
  const onStageUpRef = useRef(onStageUp);
  onStageUpRef.current = onStageUp;

  useEffect(() => {
    const canvas = ref.current!;
    const renderer = new WorldRenderer(canvas, {
      interactive,
      onSelect: p => onSelectRef.current?.(p),
      onHover: (hit, at) => setTip(hit && at ? { hit, ...at } : null),
      onCompanion: () => onCompanionRef.current?.(),
      onStageUp: st => onStageUpRef.current?.(st),
    });
    r.current = renderer;
    renderer.setNight(nightRef.current);
    renderer.resize();
    renderer.start();
    onReady?.(renderer);
    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      renderer.destroy();
      r.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    r.current?.setInteractive(interactive);
  }, [interactive]);

  useEffect(() => {
    r.current?.setNight(isNight);
  }, [isNight]);

  useEffect(() => {
    if (world) r.current?.setWorld(world);
  }, [world]);

  useEffect(() => {
    if (world) r.current?.setCompanion(companion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companion, !!world]);

  useEffect(() => {
    r.current?.setCompanionAlert(companionAlert);
  }, [companionAlert]);

  useEffect(() => {
    r.current?.setEditor(editor);
  }, [editor]);

  const fKey = focus ? `${focus.date}@${focus.scale}` : 'all';
  useEffect(() => {
    if (!world || !r.current) return;
    if (focus) r.current.focusOn(focus.date, focus.scale);
    else r.current.fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fKey, !!world]);

  const aKey = JSON.stringify(avoid ?? []);
  useEffect(() => {
    r.current?.setAvoid(JSON.parse(aKey));
  }, [aKey]);

  const iKey = insets ? `${insets.left ?? 0},${insets.right ?? 0},${insets.top ?? 0},${insets.bottom ?? 0}` : '';
  useEffect(() => {
    r.current?.setInsets(insets ?? {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iKey]);

  useEffect(() => {
    r.current?.setSelected(selected ?? null);
  }, [selected]);

  useEffect(() => {
    r.current?.setLive(live && world ? world.plots.find(p => p.today)?.date ?? null : null);
  }, [live, world]);

  return (
    <div className={(className?.includes('absolute') ? '' : 'relative ') + 'overflow-hidden bg-cobalt ' + (className ?? '')}>
      <canvas ref={ref} className="absolute inset-0 w-full h-full block outline-hidden" tabIndex={interactive ? 0 : -1} role="img" aria-label={label} />
      {tip && <Tooltip {...tip} />}
      {children}
    </div>
  );
}

function Tooltip({ hit, x, y }: { hit: Hit; x: number; y: number }) {
  let title = '';
  let sub = '';
  if (hit.plot) {
    const p = hit.plot;
    title = p.today ? 'Today' : `Day ${p.n} · ${shortDate(p.date)}`;
    sub = p.today && p.stage === 0 ? 'Start a session to plant it' : cardTitle(p).full;
  } else if (hit.companion) {
    title = 'Mio';
    sub = 'Tap to talk';
  } else if (hit.prop) {
    const item = hit.prop.item ? CATALOG_BY_ID[hit.prop.item] : null;
    title = item ? item.name : 'Cabin';
    sub = item ? item.blurb : 'Home base. Grandma built it.';
  }
  return (
    <div
      className="pointer-events-none absolute z-10 ff-tip"
      style={{ left: x, top: y, transform: `translate(${x > 240 ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      <div className="font-dot text-[16px] leading-none">{title}</div>
      <div className="font-mono text-[11px] mt-1 opacity-80">{sub}</div>
    </div>
  );
}
