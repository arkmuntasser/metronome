/**
 * A tiny writer for Rive's binary .riv format (runtime format 7), enough to build a vector
 * character in code: artboards, nodes, shapes, paths (ellipses, bezier point paths), fills,
 * strokes, clipping, and keyframed animations.
 *
 * Format (from Rive's open-source runtime, rive-app/rive-runtime):
 *   "RIVE", varuint major, varuint minor, varuint fileId, varuint property-key ToC (0-terminated)
 *   then objects: varuint typeKey, then (varuint propertyKey, value)* terminated by 0.
 *   Values: uint = varuint, double = float32 LE, string = varuint length + UTF-8, bool = byte,
 *   colour = uint32 LE (0xAARRGGBB). Components point at their parent by index in the artboard's
 *   object list (the artboard itself is 0). Animations follow the artboard's components.
 */

export const TYPE = {
  Backboard: 23,
  Artboard: 1,
  Node: 2,
  Shape: 3,
  Ellipse: 4,
  Rectangle: 7,
  PointsPath: 16,
  StraightVertex: 5,
  CubicDetachedVertex: 6,
  Fill: 20,
  Stroke: 24,
  SolidColor: 18,
  ClippingShape: 42,
  LinearAnimation: 31,
  KeyedObject: 25,
  KeyedProperty: 26,
  KeyFrameDouble: 30,
};

// name → [propertyKey, kind]   kinds: u uint, d double, s string, b bool, c colour
export const PROP = {
  name: [4, 's'],
  parentId: [5, 'u'],
  width: [7, 'd'],
  height: [8, 'd'],
  originX: [11, 'd'],
  originY: [12, 'd'],
  x: [13, 'd'],
  y: [14, 'd'],
  rotation: [15, 'd'],
  scaleX: [16, 'd'],
  scaleY: [17, 'd'],
  opacity: [18, 'd'],
  pathWidth: [20, 'd'],
  pathHeight: [21, 'd'],
  vertexX: [24, 'd'],
  vertexY: [25, 'd'],
  radius: [26, 'd'],
  isClosed: [32, 'b'],
  color: [37, 'c'],
  fillRule: [40, 'u'],
  thickness: [47, 'd'],
  cap: [48, 'u'],
  join: [49, 'u'],
  objectId: [51, 'u'],
  propertyKey: [53, 'u'],
  animationName: [55, 's'],
  fps: [56, 'u'],
  duration: [57, 'u'],
  loopValue: [59, 'u'],
  frame: [67, 'u'],
  interpolationType: [68, 'u'],
  value: [70, 'd'],
  inRotation: [84, 'd'],
  inDistance: [85, 'd'],
  outRotation: [86, 'd'],
  outDistance: [87, 'd'],
  sourceId: [92, 'u'],
  clipFillRule: [93, 'u'],
  clipIsVisible: [94, 'b'],
  pathOriginX: [123, 'd'],
  pathOriginY: [124, 'd'],
};

class Bytes {
  constructor() {
    this.parts = [];
  }
  byte(b) {
    this.parts.push(b & 0xff);
  }
  varuint(n) {
    n = Math.floor(n);
    if (n < 0) throw new Error(`negative varuint ${n}`);
    do {
      let b = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) b |= 0x80;
      this.byte(b);
    } while (n > 0);
  }
  f32(x) {
    const a = new DataView(new ArrayBuffer(4));
    a.setFloat32(0, x, true);
    for (let i = 0; i < 4; i++) this.byte(a.getUint8(i));
  }
  u32(x) {
    const a = new DataView(new ArrayBuffer(4));
    a.setUint32(0, x >>> 0, true);
    for (let i = 0; i < 4; i++) this.byte(a.getUint8(i));
  }
  str(s) {
    const b = new TextEncoder().encode(s);
    this.varuint(b.length);
    for (const x of b) this.byte(x);
  }
  toUint8Array() {
    return Uint8Array.from(this.parts);
  }
}

/** '#rrggbb' or '#rrggbbaa' → 0xAARRGGBB */
export function argb(hex, alpha = 1) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) : Math.round(alpha * 255);
  return ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

export class RiveFile {
  constructor() {
    this.objects = []; // { type, props: [[name, value]] }
    this.artboardStart = -1;
    this.add(TYPE.Backboard, {});
  }
  add(type, props) {
    this.objects.push({ type, props });
    return this.objects.length - 1;
  }
  /** Start an artboard; returns a builder whose ids are artboard-local indices. */
  artboard(name, width, height) {
    this.artboardStart = this.objects.length;
    this.add(TYPE.Artboard, { name, width, height, originX: 0, originY: 0 });
    const file = this;
    const local = (globalIndex) => globalIndex - file.artboardStart;
    return {
      root: 0,
      add(type, props, parent = 0) {
        return local(file.add(type, { ...props, parentId: parent }));
      },
      /** Raw object without a parent (animations and their keys). */
      raw(type, props) {
        return local(file.add(type, props));
      },
    };
  }
  toBytes() {
    const w = new Bytes();
    for (const c of 'RIVE') w.byte(c.charCodeAt(0));
    w.varuint(7); // major
    w.varuint(0); // minor
    w.varuint(0); // file id
    w.varuint(0); // empty property ToC: we only use properties every runtime knows
    for (const o of this.objects) {
      w.varuint(o.type);
      for (const [name, value] of Object.entries(o.props)) {
        if (value === undefined) continue;
        const def = PROP[name];
        if (!def) throw new Error(`unknown property ${name}`);
        const [key, kind] = def;
        w.varuint(key);
        if (kind === 'u') w.varuint(value);
        else if (kind === 'd') w.f32(value);
        else if (kind === 's') w.str(value);
        else if (kind === 'b') w.byte(value ? 1 : 0);
        else if (kind === 'c') w.u32(value);
      }
      w.varuint(0);
    }
    return w.toUint8Array();
  }
}

/**
 * Parse an absolute SVG path (M, L, C, Q, Z, H, V) into Rive vertices.
 * Returns [{ closed, verts: [{ x, y, in?: {x,y}, out?: {x,y} }] }], one per subpath.
 */
export function parseSvgPath(d) {
  const tokens = d.match(/[MLCQZHVmlcqzhv]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const subpaths = [];
  let cur = null;
  let i = 0;
  let cmd = '';
  let pen = { x: 0, y: 0 };
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    if (cmd !== cmd.toUpperCase()) throw new Error('relative SVG commands are not supported: ' + cmd);
    if (cmd === 'M') {
      pen = { x: num(), y: num() };
      cur = { closed: false, verts: [{ ...pen }] };
      subpaths.push(cur);
      cmd = 'L';
    } else if (cmd === 'L') {
      pen = { x: num(), y: num() };
      cur.verts.push({ ...pen });
    } else if (cmd === 'H') {
      pen = { x: num(), y: pen.y };
      cur.verts.push({ ...pen });
    } else if (cmd === 'V') {
      pen = { x: pen.x, y: num() };
      cur.verts.push({ ...pen });
    } else if (cmd === 'C') {
      const c1 = { x: num(), y: num() };
      const c2 = { x: num(), y: num() };
      pen = { x: num(), y: num() };
      cur.verts[cur.verts.length - 1].out = c1;
      cur.verts.push({ ...pen, in: c2 });
    } else if (cmd === 'Q') {
      const q = { x: num(), y: num() };
      const p0 = pen;
      pen = { x: num(), y: num() };
      cur.verts[cur.verts.length - 1].out = { x: p0.x + (2 / 3) * (q.x - p0.x), y: p0.y + (2 / 3) * (q.y - p0.y) };
      cur.verts.push({ ...pen, in: { x: pen.x + (2 / 3) * (q.x - pen.x), y: pen.y + (2 / 3) * (q.y - pen.y) } });
    } else if (cmd === 'Z') {
      cur.closed = true;
      const first = cur.verts[0];
      const last = cur.verts[cur.verts.length - 1];
      if (cur.verts.length > 1 && Math.hypot(first.x - last.x, first.y - last.y) < 0.01) {
        first.in = last.in;
        cur.verts.pop();
      }
      pen = { x: first.x, y: first.y };
      continue;
    }
  }
  return subpaths;
}
