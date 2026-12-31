import { type ReactNode, useId, useMemo, useRef } from 'react';
import { type Point, batonInBar, patternFor } from '../../src/core';
import { RIG, toArt } from '../../src/ui/frog/rig';
import { type FrogViewProps, useConductorLoop } from './useConductorLoop';

/**
 * The storybook frog: an elderly maestro in a teal tailcoat, half-moon spectacles and a
 * small top hat, sitting on a carved podium in front of velvet curtains.
 *
 * Drawn like an ink-and-gouache picture book, with cheap tricks that keep it fast on a phone:
 *  - ink line: every shape sits on a slightly offset ink copy of itself, so the outline is
 *    heavier on the shadow side (bottom right), like a brush line;
 *  - gouache shading: inside each shape, a shadow colour shows where a copy shifted towards
 *    the light does not cover it, plus pencil hatching in the shadow;
 *  - paper: a grain texture generated once, multiplied over the whole picture.
 * No SVG filters, so nothing expensive is recomputed when the frog moves.
 *
 * Same art space and rig as the classic frog (`rig.ts`), so the baton lands in the same place.
 */

const C = {
  ink: '#2b1d12',
  skin: '#8fa45b',
  skinShade: '#6a7f3e',
  skinLight: '#b9c886',
  belly: '#eadfae',
  bellyShade: '#cdbf86',
  coat: '#2f4c55',
  coatShade: '#1f343b',
  coatLight: '#4a6c74',
  lapel: '#264047',
  shirt: '#f7f0dc',
  shirtShade: '#ddd2b6',
  vest: '#c8963c',
  vestShade: '#9f7429',
  tie: '#8e2a22',
  tieShade: '#651b16',
  hat: '#2a2321',
  hatLight: '#4a403b',
  wood: '#8a5a32',
  woodShade: '#5e3a1d',
  woodDark: '#4a2c15',
  brass: '#d8b35a',
  brassShade: '#a8843a',
  curtain: '#7d2420',
  curtainShade: '#55150f',
  curtainLight: '#a13d2f',
  fringe: '#d6a84a',
  eye: '#fbf5e3',
  iris: '#d49a2c',
  irisRim: '#8a5a12',
  brow: '#efe7d2',
  blush: '#d9826a',
  cuff: '#f7f0dc',
};

const f = (n: number) => n.toFixed(1);
const TRAIL_LEN = 28;

const EYES = [
  { cx: 164, cy: 121 },
  { cx: 236, cy: 121 },
] as const;
const EYE_R = 19;

// ── shapes (art space) ──────────────────────────────────────────────────────────────────

const HEAD =
  'M120 186 C112 160 121 137 138 125 C135 104 149 91 164 91 C180 91 191 103 193 118 C198 116 202 116 207 118 C209 103 220 91 236 91 C251 91 265 104 262 125 C279 137 288 160 280 186 C272 211 240 225 200 225 C160 225 128 211 120 186 Z';
const BODY = 'M200 204 C150 204 124 242 122 296 C120 346 146 373 200 373 C254 373 280 346 278 296 C276 242 250 204 200 204 Z';
const COAT_L = 'M200 206 C152 206 125 244 123 296 C121 344 144 369 188 373 L190 318 L171 262 L184 216 Z';
const COAT_R = 'M200 206 C248 206 275 244 277 296 C279 344 256 369 212 373 L210 318 L229 262 L216 216 Z';
const SHIRT = 'M184 214 L216 214 L222 262 L200 300 L178 262 Z';
const VEST = 'M176 258 L200 296 L224 258 L232 300 L226 372 L174 372 L168 300 Z';
const LAPEL_L = 'M184 214 L169 262 L190 318 L186 280 L176 258 L192 236 Z';
const LAPEL_R = 'M216 214 L231 262 L210 318 L214 280 L224 258 L208 236 Z';
const TAIL_L = 'M132 318 C120 344 112 372 104 404 C118 398 128 394 140 396 C146 372 150 350 152 330 Z';
const TAIL_R = 'M268 318 C280 344 288 372 296 404 C282 398 272 394 260 396 C254 372 250 350 248 330 Z';
const HAUNCH_L = 'M118 352 C112 324 132 308 156 316 C178 324 182 352 168 368 C152 380 124 376 118 352 Z';
const HAUNCH_R = 'M282 352 C288 324 268 308 244 316 C222 324 218 352 232 368 C248 380 276 376 282 352 Z';
const FOOT_L =
  'M124 372 C118 372 110 378 108 386 C114 384 118 386 120 390 C124 386 130 386 134 390 C136 384 142 382 148 384 C152 378 158 374 160 370 C150 366 134 366 124 372 Z';
const FOOT_R =
  'M276 372 C282 372 290 378 292 386 C286 384 282 386 280 390 C276 386 270 386 266 390 C264 384 258 382 252 384 C248 378 242 374 240 370 C250 366 266 366 276 372 Z';
const HAT_CROWN = 'M181 66 C190 63 210 63 219 66 L216 104 C206 107 194 107 184 104 Z';
const PODIUM_TOP = 'M70 366 C70 362 74 360 78 360 L322 360 C326 360 330 362 330 366 L330 376 C330 379 327 381 324 381 L76 381 C73 381 70 379 70 376 Z';
const PODIUM_FRONT = 'M82 380 L318 380 L332 456 L68 456 Z';
const PODIUM_PANEL = 'M104 392 L296 392 L306 444 L94 444 Z';
const CURTAIN_L =
  'M-4 -4 L150 -4 C140 18 118 30 96 40 C70 52 46 80 34 120 C26 150 22 190 24 240 L24 470 L-4 470 Z';
const CURTAIN_R =
  'M404 -4 L250 -4 C260 18 282 30 304 40 C330 52 354 80 366 120 C374 150 378 190 376 240 L376 470 L404 470 Z';
const VALANCE = 'M-4 -4 L404 -4 L404 22 C380 34 352 34 334 22 C312 36 284 36 266 22 C244 36 220 36 200 24 C180 36 156 36 134 22 C116 36 88 36 66 22 C48 34 20 34 -4 22 Z';

/** One gouache shape: ink underlay, base fill, a shadow where light doesn't reach, optional hatching and highlight. */
function Inked({
  d,
  fill,
  shade,
  light,
  hatch = false,
  shadeOffset = [-6, -8],
  ink = 2.2,
  children,
}: {
  d: string;
  fill: string;
  shade?: string;
  light?: string;
  hatch?: boolean;
  shadeOffset?: [number, number];
  ink?: number;
  children?: ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <g>
      <path d={d} fill={C.ink} transform="translate(1.6 2.4)" />
      <clipPath id={`c${id}`}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#c${id})`}>
        <path d={d} fill={shade ?? fill} />
        {hatch && <path d={d} fill="url(#hatch)" />}
        <path d={d} fill={fill} transform={`translate(${shadeOffset[0]} ${shadeOffset[1]})`} />
        {light && <path d={d} fill={light} opacity="0.55" transform="translate(-6 -8) scale(0.97)" style={{ transformBox: 'fill-box', transformOrigin: '30% 30%' }} />}
        {children}
      </g>
      <path d={d} fill="none" stroke={C.ink} strokeWidth={ink} strokeLinejoin="round" />
    </g>
  );
}

/** A grain texture, made once per page load (cheaper than an SVG turbulence filter on every frame). */
function usePaperGrain(): string {
  return useMemo(() => {
    if (typeof document === 'undefined') return '';
    const size = 160;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (!g) return '';
    const img = g.createImageData(size, size);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < size * size; i++) {
      const v = 200 + rnd() * 55 - (rnd() < 0.04 ? 50 : 0);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v * 0.97;
      img.data[i * 4 + 2] = v * 0.9;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    try {
      return c.toDataURL('image/png');
    } catch {
      return '';
    }
  }, []);
}

export function StorybookFrog({ beatsPerBar, showGuide, getState, onStateChange }: FrogViewProps) {
  const els = useRef<Record<string, SVGElement | null>>({});
  // A moving part. `data-rive` / `data-pivot` let lab/rive/build-frog.tsx compile this same
  // drawing into a Rive file, with each moving part as a named node rotating/scaling about its pivot.
  const part = (name: string, pivot?: string) => ({
    ref: (el: SVGElement | null) => {
      els.current[name] = el;
    },
    'data-rive': name,
    'data-pivot': pivot,
  });
  const set = (name: string, attr: string, value: string | number) => els.current[name]?.setAttribute(attr, String(value));
  const trail = useRef<Point[]>([]);
  const grain = usePaperGrain();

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
    const sy = 1 + (pose.chest - 1) * 0.6;
    set('body', 'transform', `translate(200 373) scale(${pose.chest.toFixed(4)} ${sy.toFixed(4)}) translate(-200 -373)`);
    set('head', 'transform', `translate(${f(pose.head.dx)} ${f(pose.head.dy - (pose.chest - 1) * 60)}) rotate(${f(pose.head.rotate)} 200 195)`);
    set('throat', 'ry', f(6 + 9 * pose.throat));
    EYES.forEach((e, i) => {
      const k = pose.pupils.size;
      set(`iris${i}`, 'transform', `translate(${f(pose.pupils.dx)} ${f(pose.pupils.dy)})`);
      set(`pupil${i}`, 'rx', f(6.5 * k));
      set(`pupil${i}`, 'ry', f(3.6 * k));
      const lidY = e.cy - EYE_R + 2 * EYE_R * pose.lids;
      set(`lid${i}`, 'transform', `translate(0 ${f(lidY - (e.cy - EYE_R))})`);
      set(`brow${i}`, 'transform', `translate(0 ${f(pose.brows * 1.2)})`);
    });
    set('mouthOpen', 'ry', f(8 * pose.mouth));
    set('hat', 'transform', `translate(0 ${f(pose.hat.dy)}) rotate(${f(pose.hat.rotate)} 200 106)`);

    const b = pose.baton;
    set('baton', 'transform', `translate(${f(b.hand.x)} ${f(b.hand.y)}) rotate(${f(b.batonAngle)})`);
    set('flash', 'cx', f(b.tip.x));
    set('flash', 'cy', f(b.tip.y));
    set('flash', 'opacity', (0.55 * pose.flash).toFixed(3));
    const t = trail.current;
    t.push(b.tip);
    if (t.length > TRAIL_LEN) t.shift();
    set('trail', 'points', t.map((p) => `${f(p.x)},${f(p.y)}`).join(' '));
  });

  return (
    <svg className="frog storybook" viewBox={`0 0 ${RIG.viewBox.w} ${RIG.viewBox.h}`} role="img" aria-label="Frog conductor">
      <defs>
        <radialGradient id="sb-spot" cx="50%" cy="48%" r="58%">
          <stop offset="0%" stopColor="var(--spot)" stopOpacity="1" />
          <stop offset="70%" stopColor="var(--spot)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--spot)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sb-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6b4526" stopOpacity="0.0" />
          <stop offset="100%" stopColor="#3d2512" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id="sb-baton" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#efe6cf" />
          <stop offset="100%" stopColor="#fffdf6" />
        </linearGradient>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <line x1="0" y1="0" x2="0" y2="5" stroke={C.ink} strokeWidth="1" opacity="0.35" />
        </pattern>
        <pattern id="woodgrain" width="60" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 4 C15 2 30 6 60 3 M0 10 C20 12 38 8 60 11" stroke={C.woodDark} strokeWidth="0.9" fill="none" opacity="0.45" />
        </pattern>
        {grain && (
          <pattern id="sb-grain" width="160" height="160" patternUnits="userSpaceOnUse">
            <image href={grain} width="160" height="160" />
          </pattern>
        )}
        {EYES.map((e, i) => (
          <clipPath id={`sb-eye${i}`} key={i}>
            <circle cx={e.cx} cy={e.cy} r={EYE_R} />
          </clipPath>
        ))}
      </defs>

      {/* ── the stage: spotlight, curtains, floorboards ── */}
      <ellipse cx="200" cy="250" rx="210" ry="240" fill="url(#sb-spot)" data-rive-skip="" />
      <rect x="-4" y="420" width="408" height="44" fill="url(#sb-floor)" />
      <path d="M-4 426 L404 426" stroke={C.ink} strokeWidth="1" opacity="0.25" />
      <ellipse cx="200" cy="458" rx="170" ry="10" fill={C.ink} opacity="0.22" />

      <Inked d={CURTAIN_L} fill={C.curtain} shade={C.curtainShade} shadeOffset={[-14, 0]} hatch>
        <path d="M30 60 C40 160 34 300 40 470 M64 44 C70 140 60 300 66 470 M100 36 C96 90 82 140 74 200" stroke={C.curtainShade} strokeWidth="9" fill="none" opacity="0.55" strokeLinecap="round" />
        <path d="M46 52 C54 160 48 300 52 470 M82 40 C84 130 76 300 82 470" stroke={C.curtainLight} strokeWidth="4" fill="none" opacity="0.6" strokeLinecap="round" />
      </Inked>
      <Inked d={CURTAIN_R} fill={C.curtain} shade={C.curtainShade} shadeOffset={[14, 0]} hatch>
        <path d="M370 60 C360 160 366 300 360 470 M336 44 C330 140 340 300 334 470 M300 36 C304 90 318 140 326 200" stroke={C.curtainShade} strokeWidth="9" fill="none" opacity="0.55" strokeLinecap="round" />
        <path d="M354 52 C346 160 352 300 348 470 M318 40 C316 130 324 300 318 470" stroke={C.curtainLight} strokeWidth="4" fill="none" opacity="0.6" strokeLinecap="round" />
      </Inked>
      {/* tie-backs with tassels */}
      {[
        [30, 236, 1],
        [370, 236, -1],
      ].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s} 1)`}>
          <g data-rive={`tassel${s > 0 ? 0 : 1}`}>
          <path d="M-8 -4 C6 -10 18 -6 22 2 C16 8 4 8 -8 4 Z" fill={C.fringe} stroke={C.ink} strokeWidth="1.6" />
          <path d="M16 4 L14 26 L24 26 L22 4 Z" fill={C.fringe} stroke={C.ink} strokeWidth="1.4" />
          <path d="M15 14 L23 14" stroke={C.brassShade} strokeWidth="1.2" />
          </g>
        </g>
      ))}
      <Inked d={VALANCE} fill={C.curtain} shade={C.curtainShade} shadeOffset={[0, -6]} />
      <path
        d="M-4 22 C20 34 48 34 66 22 C88 36 116 36 134 22 C156 36 180 36 200 24 C220 36 244 36 266 22 C284 36 312 36 334 22 C352 34 380 34 404 22"
        fill="none"
        stroke={C.fringe}
        strokeWidth="3"
        strokeDasharray="1.5 3"
        strokeLinecap="round"
      />

      {/* ── coat tails and haunches (behind the body) ── */}
      <Inked d={TAIL_L} fill={C.coat} shade={C.coatShade} />
      <Inked d={TAIL_R} fill={C.coat} shade={C.coatShade} />

      {/* ── podium ── */}
      <Inked d={PODIUM_FRONT} fill={C.wood} shade={C.woodShade} shadeOffset={[-12, -4]}>
        <path d={PODIUM_FRONT} fill="url(#woodgrain)" />
      </Inked>
      <Inked d={PODIUM_TOP} fill={C.wood} shade={C.woodShade} shadeOffset={[0, -4]}>
        <path d={PODIUM_TOP} fill="url(#woodgrain)" />
      </Inked>
      <Inked d={PODIUM_PANEL} fill={C.woodShade} shade={C.woodDark} shadeOffset={[3, 3]} ink={1.6}>
        <path d={PODIUM_PANEL} fill="url(#woodgrain)" opacity="0.7" />
      </Inked>
      <Inked d="M170 404 L230 404 L232 430 L168 430 Z" fill={C.brass} shade={C.brassShade} ink={1.6} />
      <text x="200" y="424" textAnchor="middle" fontSize="17" fill={C.woodDark} fontFamily="Georgia, 'Times New Roman', serif" fontStyle="italic">
        Maestro
      </text>

      <g {...part('body', '200 373')}>
        <Inked d={HAUNCH_L} fill={C.skin} shade={C.skinShade} hatch />
        <Inked d={HAUNCH_R} fill={C.skin} shade={C.skinShade} hatch />
        <Inked d={BODY} fill={C.belly} shade={C.bellyShade} />
        <Inked d={VEST} fill={C.vest} shade={C.vestShade} hatch />
        {/* watch chain + buttons */}
        <path d="M180 318 C188 334 204 334 214 322" fill="none" stroke={C.brass} strokeWidth="1.8" strokeDasharray="2.2 1.6" />
        <circle cx="214" cy="322" r="3" fill={C.brass} stroke={C.ink} strokeWidth="1" />
        {[312, 330, 348].map((y) => (
          <circle key={y} cx="200" cy={y} r="3.2" fill={C.brass} stroke={C.ink} strokeWidth="1.1" />
        ))}
        <Inked d={SHIRT} fill={C.shirt} shade={C.shirtShade} shadeOffset={[-3, -5]} ink={1.8} />
        <path d="M200 268 L200 296" stroke={C.shirtShade} strokeWidth="1.2" />
        <Inked d={COAT_L} fill={C.coat} shade={C.coatShade} light={C.coatLight} hatch />
        <Inked d={COAT_R} fill={C.coat} shade={C.coatShade} hatch />
        <Inked d={LAPEL_L} fill={C.lapel} shade={C.coatShade} shadeOffset={[-2, -3]} ink={1.6} />
        <Inked d={LAPEL_R} fill={C.lapel} shade={C.coatShade} shadeOffset={[-2, -3]} ink={1.6} />
        {/* a sprig in the buttonhole */}
        <g transform="translate(222 246)" data-rive="flower">
          <circle r="4.5" fill="#e8d36a" stroke={C.ink} strokeWidth="1.2" />
          <circle r="1.8" fill="#b8752a" />
          <path d="M-2 4 C-4 10 -2 14 2 16" stroke="#5c7a2e" strokeWidth="1.6" fill="none" />
        </g>
        {/* tail-coat buttons */}
        <circle cx="168" cy="330" r="2.8" fill={C.coatShade} stroke={C.ink} strokeWidth="1" />
        <circle cx="232" cy="330" r="2.8" fill={C.coatShade} stroke={C.ink} strokeWidth="1" />
      </g>

      {/* feet over the podium edge */}
      <Inked d={FOOT_L} fill={C.skin} shade={C.skinShade} shadeOffset={[-3, -4]} ink={1.8} />
      <Inked d={FOOT_R} fill={C.skin} shade={C.skinShade} shadeOffset={[-3, -4]} ink={1.8} />

      {/* ── head ── */}
      <g {...part('head', '200 195')}>
        <ellipse {...part('throat', '200 218')} cx="200" cy="218" rx="40" ry="8" fill={C.belly} stroke={C.ink} strokeWidth="2" />
        <Inked d={HEAD} fill={C.skin} shade={C.skinShade} light={C.skinLight} hatch shadeOffset={[-8, -10]}>
          {/* pale jaw, freckles */}
          <path d="M128 196 C150 222 250 222 272 196 C262 220 236 230 200 230 C164 230 138 220 128 196 Z" fill={C.belly} opacity="0.75" />
          {[
            [146, 150],
            [152, 158],
            [256, 152],
            [249, 160],
            [200, 132],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="2" fill={C.skinShade} opacity="0.8" />
          ))}
        </Inked>
        <ellipse cx="146" cy="182" rx="13" ry="6" fill={C.blush} opacity="0.35" />
        <ellipse cx="254" cy="182" rx="13" ry="6" fill={C.blush} opacity="0.35" />

        {/* mouth: a long, contented smile */}
        <ellipse {...part('mouthOpen', '200 196')} data-export-ry="8" cx="200" cy="196" rx="14" ry="0" fill="#5a1f14" stroke={C.ink} strokeWidth="1.5" />
        <path d="M134 180 C152 196 176 202 200 202 C224 202 248 196 266 180" fill="none" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
        <path d="M130 176 C132 180 134 181 137 182 M270 176 C268 180 266 181 263 182" stroke={C.ink} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <path d="M188 147 C190 145 193 145 194 148 M206 148 C207 145 210 145 212 147" stroke={C.ink} strokeWidth="2" strokeLinecap="round" fill="none" />

        {/* eyes: amber irises, horizontal pupils, heavy lids */}
        {EYES.map((e, i) => (
          <g key={i}>
            <circle cx={e.cx + 1.4} cy={e.cy + 2.2} r={EYE_R} fill={C.ink} />
            <g clipPath={`url(#sb-eye${i})`}>
              <circle cx={e.cx} cy={e.cy} r={EYE_R} fill={C.eye} />
              <path d={`M${e.cx - EYE_R} ${e.cy + 8} Q${e.cx} ${e.cy + 22} ${e.cx + EYE_R} ${e.cy + 8} L${e.cx + EYE_R} ${e.cy + EYE_R} L${e.cx - EYE_R} ${e.cy + EYE_R} Z`} fill="#e3d8bc" />
              <g {...part(`iris${i}`)}>
                <circle cx={e.cx} cy={e.cy + 2} r="11" fill={C.iris} stroke={C.irisRim} strokeWidth="2" />
                <circle cx={e.cx} cy={e.cy + 2} r="7" fill="none" stroke="#e8b850" strokeWidth="1.2" opacity="0.8" />
                <ellipse {...part(`pupil${i}`, `${e.cx} ${e.cy + 2}`)} cx={e.cx} cy={e.cy + 2} rx="6.5" ry="3.6" fill="#1a120b" />
                <circle cx={e.cx - 4} cy={e.cy - 3} r="2.6" fill="#fff" />
                <circle cx={e.cx + 4} cy={e.cy + 6} r="1.1" fill="#fff" opacity="0.8" />
              </g>
              {/* upper lid: slides down from the top */}
              <g {...part(`lid${i}`)}>
                <rect x={e.cx - EYE_R - 2} y={e.cy - 3 * EYE_R} width={2 * EYE_R + 4} height={2 * EYE_R} fill={C.skin} />
                <path d={`M${e.cx - EYE_R - 2} ${e.cy - EYE_R - 1} Q${e.cx} ${e.cy - EYE_R + 6} ${e.cx + EYE_R + 2} ${e.cy - EYE_R - 1}`} fill={C.skin} />
                <path d={`M${e.cx - EYE_R - 2} ${e.cy - EYE_R - 1} Q${e.cx} ${e.cy - EYE_R + 6} ${e.cx + EYE_R + 2} ${e.cy - EYE_R - 1}`} fill="none" stroke={C.ink} strokeWidth="2.4" />
                <path d={`M${e.cx - EYE_R} ${e.cy - EYE_R - 6} Q${e.cx} ${e.cy - EYE_R} ${e.cx + EYE_R} ${e.cy - EYE_R - 6}`} fill="none" stroke={C.skinShade} strokeWidth="2" />
              </g>
            </g>
            <circle cx={e.cx} cy={e.cy} r={EYE_R} fill="none" stroke={C.ink} strokeWidth="2.4" />
            {/* wispy old-maestro eyebrows */}
            <g {...part(`brow${i}`)}>
              <path
                d={
                  i === 0
                    ? 'M140 98 C146 88 160 84 176 90 C170 88 160 90 154 94 C162 90 172 92 178 96 C166 96 152 98 140 98 Z'
                    : 'M260 98 C254 88 240 84 224 90 C230 88 240 90 246 94 C238 90 228 92 222 96 C234 96 248 98 260 98 Z'
                }
                fill={C.brow}
                stroke={C.ink}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>
          </g>
        ))}

        {/* half-moon spectacles on the end of his nose */}
        <g fill="rgba(220,235,240,0.35)" stroke={C.brassShade} strokeWidth="2">
          <path d="M174 152 C174 164 194 166 194 152 Z" />
          <path d="M206 152 C206 166 226 164 226 152 Z" />
        </g>
        <path d="M194 153 C197 149 203 149 206 153" fill="none" stroke={C.brassShade} strokeWidth="1.8" />
        <path d="M226 154 C246 170 246 200 236 226" fill="none" stroke={C.brass} strokeWidth="1.1" strokeDasharray="1.5 1.5" />

        {/* top hat, cocked */}
        <g {...part('hat', '200 106')}>
          <g transform="rotate(-10 200 106)">
            <Inked d={HAT_CROWN} fill={C.hat} shade="#171312" light={C.hatLight} shadeOffset={[-5, 0]} ink={1.8} />
            <path d="M184 92 C194 95 206 95 216 92 L215.4 100 C205 103 195 103 184.6 100 Z" fill={C.tie} stroke={C.ink} strokeWidth="1.4" />
            <ellipse cx="200" cy="106" rx="29" ry="6.5" fill={C.hat} stroke={C.ink} strokeWidth="2" />
            <path d="M174 105 C186 109 214 109 226 105" stroke={C.hatLight} strokeWidth="1.5" fill="none" />
            <path d="M187 72 L188 96" stroke="#6a5e57" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          </g>
        </g>
      </g>

      {/* bow tie */}
      <g transform="translate(200 223)">
        <path d="M0 0 C-6 -6 -14 -12 -22 -10 C-26 -2 -26 4 -22 11 C-14 12 -6 6 0 0 Z" fill={C.tie} stroke={C.ink} strokeWidth="2" strokeLinejoin="round" />
        <path d="M0 0 C6 -6 14 -12 22 -10 C26 -2 26 4 22 11 C14 12 6 6 0 0 Z" fill={C.tie} stroke={C.ink} strokeWidth="2" strokeLinejoin="round" />
        <path d="M-18 -4 C-14 0 -14 4 -18 8 M18 -4 C14 0 14 4 18 8" stroke={C.tieShade} strokeWidth="1.5" fill="none" />
        <ellipse rx="5" ry="6" fill={C.tieShade} stroke={C.ink} strokeWidth="1.8" />
      </g>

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

      <polyline {...part('trail')} className="trail" points="" />
      <circle {...part('flash')} className="flash" r="16" opacity="0" />

      {/* ── baton in a floating, white-cuffed hand (local x runs up the baton) ── */}
      <g {...part('baton')}>
        <path d={`M12 -2.6 L${RIG.baton} -0.9 L${RIG.baton} 0.9 L12 2.6 Z`} fill={C.ink} transform="translate(0.8 1.2)" />
        <path d={`M12 -2.6 L${RIG.baton} -0.9 L${RIG.baton} 0.9 L12 2.6 Z`} fill="url(#sb-baton)" stroke={C.ink} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M-4 -4.5 C4 -6 12 -5 16 -3 L16 3 C12 5 4 6 -4 4.5 C-8 3 -8 -3 -4 -4.5 Z" fill="#9a6a3c" stroke={C.ink} strokeWidth="1.5" />
        {/* sleeve end and cuff */}
        <path d="M-46 -13 L-30 -12 L-30 12 L-46 13 C-50 6 -50 -6 -46 -13 Z" fill={C.coat} stroke={C.ink} strokeWidth="1.8" />
        <path d="M-32 -11 L-16 -10 C-14 -4 -14 4 -16 10 L-32 11 C-34 4 -34 -4 -32 -11 Z" fill={C.cuff} stroke={C.ink} strokeWidth="1.8" />
        <circle cx="-24" cy="6" r="1.6" fill={C.brass} />
        {/* fist with round fingertip pads wrapped over the handle */}
        <path d="M-18 -9 C-10 -14 4 -13 8 -6 C10 0 10 6 6 10 C0 14 -12 14 -18 9 C-21 4 -21 -4 -18 -9 Z" fill={C.skin} stroke={C.ink} strokeWidth="1.8" />
        <path d="M-10 9 C-6 12 0 12 4 8" stroke={C.skinShade} strokeWidth="2" fill="none" strokeLinecap="round" />
        {[-6, 0, 6].map((x) => (
          <circle key={x} cx={x} cy={-9} r="3.6" fill={C.skinLight} stroke={C.ink} strokeWidth="1.5" />
        ))}
        <circle cx="10" cy="3" r="3.8" fill={C.skinLight} stroke={C.ink} strokeWidth="1.5" />
      </g>

      {grain && <rect x="0" y="0" width="400" height="460" fill="url(#sb-grain)" style={{ mixBlendMode: 'multiply' }} opacity="0.22" pointerEvents="none" />}
    </svg>
  );
}
