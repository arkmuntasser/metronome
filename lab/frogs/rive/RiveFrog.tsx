import RiveCanvas, { type Artboard, type File, type LinearAnimationInstance, type Node, type RiveCanvas as Rive, type WrappedRenderer } from '@rive-app/canvas-advanced';
import wasmUrl from '@rive-app/canvas-advanced/rive.wasm?url';
import { useEffect, useMemo, useRef } from 'react';
import { type Point, batonInBar, patternFor } from '../../../src/core';
import { RIG, toArt } from '../../../src/ui/frog/rig';
import { type FrogViewProps, useConductorLoop } from '../useConductorLoop';

/**
 * The Rive frog. `lab/public/frog.riv` is generated from the storybook SVG by
 * `lab/rive/build-frog.tsx` (no Rive editor involved), and played with Rive's own runtime
 * (the same engine the iOS app would use). The file's "idle" timeline plays on its own; the
 * parts that follow the music are named nodes this component moves every frame from the rig.
 */

const f = (n: number) => n.toFixed(1);
const TRAIL_LEN = 28;
const rad = (d: number) => (d * Math.PI) / 180;
const EYE = { cy: 121, r: 19 };

interface Loaded {
  rive: Rive;
  file: File;
  artboard: Artboard;
  renderer: WrappedRenderer;
  idle: LinearAnimationInstance | null;
  nodes: Record<string, Node | null>;
  last: number;
}

let runtime: Promise<Rive> | null = null;
const loadRuntime = () => (runtime ??= RiveCanvas({ locateFile: () => wasmUrl }));

export default function RiveFrog({ beatsPerBar, showGuide, getState, onStateChange }: FrogViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const loaded = useRef<Loaded | null>(null);
  const trailEl = useRef<SVGPolylineElement>(null);
  const flashEl = useRef<SVGCircleElement>(null);
  const trail = useRef<Point[]>([]);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      const rive = await loadRuntime();
      const res = await fetch(`${import.meta.env.BASE_URL}frog.riv`);
      if (!res.ok) throw new Error(`frog.riv: ${res.status}`);
      const file = await rive.load(new Uint8Array(await res.arrayBuffer()));
      if (cancelled) return;
      const artboard = file.defaultArtboard();
      const renderer = rive.makeRenderer(canvas.current!);
      const anim = artboard.animationByName('idle');
      const names = ['body', 'head', 'throat', 'mouthOpen', 'hat', 'baton', 'iris0', 'iris1', 'pupil0', 'pupil1', 'lid0', 'lid1', 'brow0', 'brow1'];
      const nodes: Record<string, Node | null> = {};
      for (const n of names) nodes[n] = artboard.node(n) ?? null;
      loaded.current = { rive, file, artboard, renderer, idle: anim ? new rive.LinearAnimationInstance(anim, artboard) : null, nodes, last: performance.now() };
      const fit = () => {
        const r = host.current!.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.current!.width = Math.max(1, Math.round(r.width * dpr));
        canvas.current!.height = Math.max(1, Math.round(r.height * dpr));
      };
      fit();
      ro = new ResizeObserver(fit);
      ro.observe(host.current!);
    })().catch((e) => console.warn('Rive frog failed to load', e));
    return () => {
      cancelled = true;
      ro?.disconnect();
      const l = loaded.current;
      loaded.current = null;
      if (l) {
        l.idle?.delete();
        l.artboard.delete();
        l.renderer.delete();
        l.file.unref?.();
      }
    };
  }, []);

  const pattern = useMemo(() => patternFor(beatsPerBar), [beatsPerBar]);
  const guide = useMemo(() => {
    const pts: string[] = [];
    for (let b = 0; b < beatsPerBar; b++)
      for (let i = 0; i < 24; i++) {
        const p = toArt(batonInBar(pattern, b, i / 24));
        pts.push(`${f(p.x)},${f(p.y)}`);
      }
    const first = toArt(pattern.ictus[0]);
    pts.push(`${f(first.x)},${f(first.y)}`);
    return pts.join(' ');
  }, [pattern, beatsPerBar]);

  useConductorLoop(getState, onStateChange, (_s, pose) => {
    const l = loaded.current;
    if (l) {
      const now = performance.now();
      const dt = Math.min(0.1, (now - l.last) / 1000);
      l.last = now;
      l.idle?.advance(dt);
      l.idle?.apply(1);

      const n = l.nodes;
      const set = (name: string, v: Partial<Pick<Node, 'x' | 'y' | 'rotation' | 'scaleX' | 'scaleY'>>) => {
        const node = n[name];
        if (node) Object.assign(node, v);
      };
      set('body', { scaleX: pose.chest, scaleY: 1 + (pose.chest - 1) * 0.6 });
      set('head', { x: 200 + pose.head.dx, y: 195 + pose.head.dy - (pose.chest - 1) * 60, rotation: rad(pose.head.rotate) });
      set('throat', { scaleY: (6 + 9 * pose.throat) / 8 });
      set('mouthOpen', { scaleY: pose.mouth });
      for (const i of [0, 1]) {
        set(`iris${i}`, { x: pose.pupils.dx, y: pose.pupils.dy });
        set(`pupil${i}`, { scaleX: pose.pupils.size, scaleY: pose.pupils.size });
        set(`lid${i}`, { y: 2 * EYE.r * pose.lids });
        set(`brow${i}`, { y: pose.brows * 1.2 });
      }
      set('hat', { y: 106 + pose.hat.dy, rotation: rad(pose.hat.rotate) });
      set('baton', { x: pose.baton.hand.x, y: pose.baton.hand.y, rotation: rad(pose.baton.batonAngle) });
      l.artboard.advance(dt);

      const c = canvas.current!;
      const r = l.renderer;
      r.clear();
      r.save();
      r.align(l.rive.Fit.contain, l.rive.Alignment.center, { minX: 0, minY: 0, maxX: c.width, maxY: c.height }, l.artboard.bounds);
      l.artboard.draw(r);
      r.restore();
      l.rive.resolveAnimationFrame();
    }

    const b = pose.baton;
    flashEl.current?.setAttribute('cx', f(b.tip.x));
    flashEl.current?.setAttribute('cy', f(b.tip.y));
    flashEl.current?.setAttribute('opacity', (0.55 * pose.flash).toFixed(3));
    const t = trail.current;
    t.push(b.tip);
    if (t.length > TRAIL_LEN) t.shift();
    trailEl.current?.setAttribute('points', t.map((p) => `${f(p.x)},${f(p.y)}`).join(' '));
  });

  return (
    <div ref={host} className="frog frog-canvas" role="img" aria-label="Frog conductor">
      <canvas ref={canvas} />
      <svg viewBox={`0 0 ${RIG.viewBox.w} ${RIG.viewBox.h}`} aria-hidden="true">
        {showGuide && (
          <g className="guide" pointerEvents="none">
            <polyline points={guide} />
            {pattern.ictus.map((p, i) => {
              const q = toArt(p);
              return (
                <text key={i} x={q.x} y={q.y + 14} textAnchor="middle">
                  {i + 1}
                </text>
              );
            })}
          </g>
        )}
        <polyline ref={trailEl} className="trail" points="" />
        <circle ref={flashEl} className="flash" r="16" opacity="0" />
      </svg>
    </div>
  );
}
