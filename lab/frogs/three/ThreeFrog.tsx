import { useEffect, useMemo, useRef } from 'react';
import { type Point, batonInBar, patternFor } from '../../../src/core';
import { RIG, toArt } from '../../../src/ui/frog/rig';
import { type FrogViewProps, useConductorLoop } from '../useConductorLoop';
import { type FrogScene, createFrogScene } from './scene';

/**
 * The 3D frog (Three.js, toon shaded). The scene is built from code in `scene.ts`; this
 * component sizes the canvas, feeds it the rig's pose every frame, and draws the guide,
 * trail and ictus flash in an SVG layer on top, in the same art space as the other frogs,
 * so the baton tip lines up exactly with them.
 */

const f = (n: number) => n.toFixed(1);
const TRAIL_LEN = 28;

export default function ThreeFrog({ beatsPerBar, showGuide, getState, onStateChange }: FrogViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<FrogScene | null>(null);
  const trailEl = useRef<SVGPolylineElement>(null);
  const flashEl = useRef<SVGCircleElement>(null);
  const trail = useRef<Point[]>([]);

  useEffect(() => {
    const s = createFrogScene(canvas.current!);
    scene.current = s;
    const ro = new ResizeObserver(() => {
      const r = host.current!.getBoundingClientRect();
      s.resize(r.width, r.height);
    });
    ro.observe(host.current!);
    return () => {
      ro.disconnect();
      s.dispose();
      scene.current = null;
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

  useConductorLoop(getState, onStateChange, (_s, pose, wall) => {
    scene.current?.render(pose, wall);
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
