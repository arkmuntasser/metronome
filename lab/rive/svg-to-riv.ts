/**
 * Compile an SVG drawing (as rendered by React) into a Rive artboard.
 *
 * Supports what our frog art uses: <g> with translate/rotate/scale transforms and opacity,
 * <path> (absolute M L H V C Q Z), <ellipse>, <circle>, <rect>, solid fills and strokes,
 * inherited paint attributes, clip-path="url(#…)" (as Rive clipping shapes), and gradients
 * (approximated by a flat colour). Patterns, images, text and CSS classes are skipped.
 *
 * Moving parts: an element with data-rive="name" becomes a Rive Node with that name, placed at
 * its data-pivot ("x y"), with the drawing offset back by the pivot, so the runtime can set the
 * node's x / y / rotation / scale exactly like the SVG version sets its transform.
 */
// @ts-expect-error plain JS module
import { RiveFile, TYPE, argb, parseSvgPath } from './riv.mjs';

type Attrs = Record<string, string>;
interface El {
  tag: string;
  attrs: Attrs;
  children: El[];
}

// ── a minimal XML parser (React's static markup is well-formed and simple) ──
export function parseXml(xml: string): El {
  const root: El = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const [, close, tag, rawAttrs, selfClose] = m;
    if (close) {
      stack.pop();
      continue;
    }
    const attrs: Attrs = {};
    for (const a of rawAttrs.matchAll(/([\w:-]+)="([^"]*)"/g))
      attrs[a[1]] = a[2].replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const el: El = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(el);
    if (!selfClose) stack.push(el);
  }
  return root;
}

// ── an intermediate tree; emitted to Rive in one pass at the end ──
interface RNode {
  type: number;
  props: Record<string, unknown>;
  children: RNode[];
  /** Keep children in SVG order (inside shapes: paths, then paints). Otherwise reversed for draw order. */
  ordered?: boolean;
  /** Filled in at emit time. */
  index?: number;
  /** A ClippingShape whose source is this RNode. */
  clipSource?: RNode;
}

interface Style {
  fill: string;
  stroke: string;
  strokeWidth: number;
  cap: number;
  join: number;
}

const CSS_VARS: Record<string, string> = { '--frog-ink': '#2a1d10', '--spot': '#fff6dc', '--gold': '#c9962e', '--accent': '#b5532d' };

export interface CompileResult {
  bytes: Uint8Array;
  /** name → artboard-local index of each named node (for keyed animations). */
  named: Record<string, number>;
}

export function compileSvg(
  svgMarkup: string,
  opts: { artboard: string; width: number; height: number; animations?: (named: Record<string, number>) => AnimationSpec[] },
): CompileResult {
  const doc = parseXml(svgMarkup);
  const svg = doc.children.find((c) => c.tag === 'svg');
  if (!svg) throw new Error('no <svg>');

  // Collect defs: clip paths and gradients by id.
  const defs = new Map<string, El>();
  const walk = (e: El) => {
    if (e.attrs.id) defs.set(e.attrs.id, e);
    e.children.forEach(walk);
  };
  walk(svg);

  const colorOf = (v: string | undefined): { color: number } | null => {
    if (!v || v === 'none' || v === 'transparent') return null;
    const varMatch = v.match(/^var\((--[\w-]+)\)$/);
    if (varMatch) v = CSS_VARS[varMatch[1]] ?? '#000000';
    const url = v.match(/^url\(#(.+)\)$/);
    if (url) {
      const g = defs.get(url[1]);
      if (!g || !/Gradient$/.test(g.tag)) return null; // patterns: skipped
      const stops = g.children.filter((c) => c.tag === 'stop');
      // Rive has gradients too, but a flat colour is enough here: the last stop's colour at
      // the stops' average opacity.
      const last = stops[stops.length - 1];
      if (!last) return null;
      const c = colorOf(last.attrs['stop-color']);
      const a = stops.reduce((sum, st) => sum + parseFloat(st.attrs['stop-opacity'] ?? '1'), 0) / stops.length;
      return c && a > 0 ? { color: withAlpha(c.color, a) } : null;
    }
    const rgba = v.match(/^rgba?\(([^)]+)\)$/);
    if (rgba) {
      const [r, g, b, a = '1'] = rgba[1].split(',').map((x) => x.trim());
      return { color: ((Math.round(parseFloat(a) * 255) << 24) | (+r << 16) | (+g << 8) | +b) >>> 0 };
    }
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map((c) => c + c).join('');
    if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)) return { color: argb(v) };
    return null;
  };
  const withAlpha = (c: number, a: number) => ((Math.round(((c >>> 24) / 255) * a * 255) << 24) | (c & 0xffffff)) >>> 0;

  const CAP: Record<string, number> = { butt: 0, round: 1, square: 2 };
  const JOIN: Record<string, number> = { miter: 0, round: 1, bevel: 2 };

  /** Turn a transform attribute into a chain of nodes; returns [outermost, innermost]. */
  const transformChain = (t: string | undefined, dropScale: boolean): [RNode, RNode] | null => {
    if (!t) return null;
    const nodes: RNode[] = [];
    for (const m of t.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
      const a = m[2].split(/[\s,]+/).filter(Boolean).map(Number);
      if (m[1] === 'translate') nodes.push(node({ x: a[0], y: a[1] ?? 0 }));
      else if (m[1] === 'scale') {
        if (!dropScale) nodes.push(node({ scaleX: a[0], scaleY: a[1] ?? a[0] }));
      } else {
        const [deg, cx = 0, cy = 0] = a;
        nodes.push(node({ x: cx, y: cy, rotation: (deg * Math.PI) / 180 }));
        if (cx || cy) nodes.push(node({ x: -cx, y: -cy }));
      }
    }
    if (!nodes.length) return null;
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].children.push(nodes[i + 1]);
    return [nodes[0], nodes[nodes.length - 1]];
  };
  const node = (props: Record<string, unknown>): RNode => ({ type: TYPE.Node, props, children: [] });

  /** Geometry of a basic element as Rive path nodes, plus where the shape sits. */
  const geometry = (e: El): { at: { x: number; y: number }; paths: RNode[] } | null => {
    const n = (k: string, d = 0) => (e.attrs[k] !== undefined ? parseFloat(e.attrs[k]) : d);
    switch (e.tag) {
      case 'ellipse':
      case 'circle': {
        const rx = e.tag === 'circle' ? n('r') : n('rx');
        let ry = e.tag === 'circle' ? n('r') : n('ry');
        if (e.attrs['data-export-ry']) ry = parseFloat(e.attrs['data-export-ry']);
        return { at: { x: n('cx'), y: n('cy') }, paths: [{ type: TYPE.Ellipse, props: { pathWidth: 2 * rx, pathHeight: 2 * ry }, children: [] }] };
      }
      case 'rect': {
        const w = n('width');
        const h = n('height');
        return { at: { x: n('x') + w / 2, y: n('y') + h / 2 }, paths: [{ type: TYPE.Rectangle, props: { pathWidth: w, pathHeight: h }, children: [] }] };
      }
      case 'path': {
        const paths = parseSvgPath(e.attrs.d).map((sp: { closed: boolean; verts: { x: number; y: number; in?: { x: number; y: number }; out?: { x: number; y: number } }[] }) => ({
          type: TYPE.PointsPath,
          props: { isClosed: sp.closed },
          ordered: true,
          children: sp.verts.map((v) => {
            if (!v.in && !v.out) return { type: TYPE.StraightVertex, props: { vertexX: v.x, vertexY: v.y }, children: [] };
            const i = v.in ?? v;
            const o = v.out ?? v;
            return {
              type: TYPE.CubicDetachedVertex,
              props: {
                vertexX: v.x,
                vertexY: v.y,
                inRotation: Math.atan2(i.y - v.y, i.x - v.x),
                inDistance: Math.hypot(i.x - v.x, i.y - v.y),
                outRotation: Math.atan2(o.y - v.y, o.x - v.x),
                outDistance: Math.hypot(o.x - v.x, o.y - v.y),
              },
              children: [],
            };
          }),
        }));
        return { at: { x: 0, y: 0 }, paths };
      }
    }
    return null;
  };

  const shapeOf = (e: El, style: Style | null, name?: string): RNode | null => {
    const g = geometry(e);
    if (!g) return null;
    const shape: RNode = { type: TYPE.Shape, props: { name, x: g.at.x, y: g.at.y }, children: [...g.paths], ordered: true };
    if (style) {
      const fill = colorOf(style.fill);
      if (fill) shape.children.push({ type: TYPE.Fill, props: {}, children: [{ type: TYPE.SolidColor, props: { color: fill.color }, children: [] }] });
      const stroke = colorOf(style.stroke);
      if (stroke && style.strokeWidth > 0)
        shape.children.push({
          type: TYPE.Stroke,
          props: { thickness: style.strokeWidth, cap: style.cap, join: style.join },
          children: [{ type: TYPE.SolidColor, props: { color: stroke.color }, children: [] }],
        });
    }
    return shape;
  };

  const convert = (e: El, inherited: Style): RNode | null => {
    const a = e.attrs;
    if (a['data-rive-skip'] !== undefined || (a.class && e.tag !== 'svg')) return null;
    if (['defs', 'clipPath', 'pattern', 'text', 'image', 'polyline', 'linearGradient', 'radialGradient', 'title'].includes(e.tag)) return null;
    const style: Style = {
      fill: a.fill ?? inherited.fill,
      stroke: a.stroke ?? inherited.stroke,
      strokeWidth: a['stroke-width'] !== undefined ? parseFloat(a['stroke-width']) : inherited.strokeWidth,
      cap: a['stroke-linecap'] ? CAP[a['stroke-linecap']] : inherited.cap,
      join: a['stroke-linejoin'] ? JOIN[a['stroke-linejoin']] : inherited.join,
    };

    // Content: a group's children, or the element's own shape.
    let content: RNode[];
    if (e.tag === 'g' || e.tag === 'svg') content = e.children.map((c) => convert(c, style)).filter((x): x is RNode => !!x);
    else {
      if (colorOf(style.fill) === null && (colorOf(style.stroke) === null || style.strokeWidth <= 0)) return null;
      const s = shapeOf(e, style);
      if (!s) return null;
      content = [s];
    }
    if (!content.length) return null;

    // Wrap: transform chain → clip → named pivot node → content.
    const wrapper = node({});
    let inner = wrapper;
    const chain = transformChain(a.transform, !!a.style?.includes('transform-origin'));
    if (chain) {
      inner.children.push(chain[0]);
      inner = chain[1];
    }
    if (a.opacity !== undefined) {
      if (e.tag === 'g') wrapper.props.opacity = parseFloat(a.opacity);
      else content[0].props.opacity = parseFloat(a.opacity);
    }
    const clipRef = a['clip-path']?.match(/^url\(#(.+)\)$/);
    if (clipRef) {
      const clipEl = defs.get(clipRef[1]);
      const src = clipEl?.children[0] && shapeOf(clipEl.children[0], null);
      if (src) {
        const clipNode = node({});
        clipNode.clipSource = src;
        clipNode.children.push(src);
        inner.children.push(clipNode);
        inner = clipNode;
      }
    }
    const name = a['data-rive'];
    if (name) {
      const [px, py] = (a['data-pivot'] ?? '0 0').split(/\s+/).map(Number);
      const named = node({ name, x: px, y: py });
      const back = node({ x: -px, y: -py });
      named.children.push(back);
      inner.children.push(named);
      inner = back;
    }
    inner.children.push(...content);
    return wrapper;
  };

  const top = convert(svg, { fill: '#000000', stroke: 'none', strokeWidth: 1, cap: 0, join: 0 });
  if (!top) throw new Error('nothing to draw');

  // ── emit: pre-order; siblings reversed, because Rive draws earlier objects on top ──
  const file = new RiveFile();
  const ab = file.artboard(opts.artboard, opts.width, opts.height);
  const named: Record<string, number> = {};
  const clips: [number, RNode][] = [];
  const emit = (n: RNode, parent: number) => {
    const index: number = ab.add(n.type, n.props, parent);
    n.index = index;
    if (typeof n.props.name === 'string' && n.type === TYPE.Node) named[n.props.name] = index;
    if (n.clipSource) clips.push([index, n.clipSource]);
    const kids = n.ordered ? n.children : [...n.children].reverse();
    // Clip sources are emitted with the rest; the ClippingShape itself goes after, once indices exist.
    for (const c of kids) emit(c, index);
  };
  emit(top, ab.root);
  for (const [parent, src] of clips) ab.add(TYPE.ClippingShape, { sourceId: src.index, clipFillRule: 0, clipIsVisible: true }, parent);

  for (const anim of opts.animations?.(named) ?? []) {
    ab.raw(TYPE.LinearAnimation, { animationName: anim.name, fps: anim.fps, duration: anim.duration, loopValue: anim.loop ? 1 : 0 });
    for (const track of anim.tracks) {
      ab.raw(TYPE.KeyedObject, { objectId: track.object });
      for (const [propertyKey, keys] of Object.entries(track.properties)) {
        ab.raw(TYPE.KeyedProperty, { propertyKey: Number(propertyKey) });
        for (const [frame, value] of keys) ab.raw(TYPE.KeyFrameDouble, { frame, interpolationType: 1, value });
      }
    }
  }
  return { bytes: file.toBytes(), named };
}

export interface AnimationSpec {
  name: string;
  fps: number;
  duration: number;
  loop: boolean;
  tracks: { object: number; properties: Record<number, [frame: number, value: number][]> }[];
}
