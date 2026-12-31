import {
  BackSide,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  type BufferGeometry,
  type Material,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Point } from '../../../src/core';
import type { FrogPose } from '../../../src/ui/frog/rig';

/**
 * A toon-shaded 3D frog conductor, modelled entirely in code from primitives (no Blender file):
 * spheres, cylinders and rounded boxes, cel shading from a 3-step gradient, ink outlines by the
 * "inverted hull" trick, and painted canvas textures for the face and waistcoat.
 *
 * World units: 1 = 100 art units. Art (x, y) on the z = 0 plane is ((x-200)/100, (380-y)/100),
 * and the camera is fitted so the art box 400 x 460 always shows like the SVG frogs (contain).
 */

const D = 12; // camera distance
const ART_W = 4;
const ART_H = 4.6;
const ART_CY = 1.5;
const BATON_Z = 0.85; // the baton floats in front of his chest

const INK = '#2b1d12';
const P = {
  skin: '#8fb050',
  skinDark: '#6a8a3a',
  belly: '#efe2b0',
  coat: '#2f5560',
  vest: '#d29a3a',
  shirt: '#f7f0dc',
  tie: '#9a2a22',
  hat: '#2a2321',
  wood: '#8a5a32',
  woodDark: '#5e3a1d',
  brass: '#d8b35a',
  curtain: '#8a2622',
  eye: '#fbf5e3',
  iris: '#e0a030',
  pupil: '#140d08',
  brow: '#f2ecdc',
};

export interface FrogScene {
  render(pose: FrogPose, wall: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export function createFrogScene(canvas: HTMLCanvasElement): FrogScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(25, 1, 0.1, 50);
  camera.position.set(0, ART_CY, D);
  camera.lookAt(0, ART_CY, 0);

  scene.add(new HemisphereLight(0xfff4dc, 0x5a3c22, 1.3));
  const key = new DirectionalLight(0xfff1d6, 2.4);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const rim = new DirectionalLight(0xffe2b0, 1.2);
  rim.position.set(4, 3, -4);
  scene.add(rim);

  // ── materials ──
  const gradient = new DataTexture(new Uint8Array([70, 150, 255]), 3, 1, RedFormat);
  gradient.minFilter = gradient.magFilter = NearestFilter;
  gradient.needsUpdate = true;
  const disposables: { dispose(): void }[] = [gradient];
  const toon = (color: string, extra: Partial<ConstructorParameters<typeof MeshToonMaterial>[0]> = {}) => {
    const m = new MeshToonMaterial({ color: new Color(color), gradientMap: gradient, ...extra });
    disposables.push(m);
    return m;
  };
  const outlineMat = (thickness: number) => {
    const m = new ShaderMaterial({
      uniforms: { thickness: { value: thickness }, ink: { value: new Color(INK) } },
      vertexShader: `uniform float thickness;
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * thickness, 1.0); }`,
      fragmentShader: `uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 1.0); }`,
      side: BackSide,
    });
    disposables.push(m);
    return m;
  };
  const outline = outlineMat(0.022);
  const outlineThin = outlineMat(0.012);

  const geo = <G extends BufferGeometry>(g: G) => {
    disposables.push(g);
    return g;
  };
  const sphere = geo(new SphereGeometry(1, 48, 32));
  const smallSphere = geo(new SphereGeometry(1, 20, 14));

  /** A mesh with an ink outline (inverted hull) as its child. */
  const inked = (g: BufferGeometry, m: Material, opts: { thin?: boolean; none?: boolean } = {}) => {
    const mesh = new Mesh(g, m);
    if (!opts.none) mesh.add(new Mesh(g, opts.thin ? outlineThin : outline));
    return mesh;
  };
  const place = <T extends Object3D>(o: T, pos: [number, number, number], scale?: [number, number, number] | number, rot?: [number, number, number]) => {
    o.position.set(...pos);
    if (scale !== undefined) typeof scale === 'number' ? o.scale.setScalar(scale) : o.scale.set(...scale);
    if (rot) o.rotation.set(...rot);
    return o;
  };

  /** Paint a texture with the 2D canvas. Sphere UVs: u = 0.25 is the front (+z), v = 0 the top. */
  const painted = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    disposables.push(t);
    return t;
  };

  const faceTex = painted(1024, 512, (g, w, h) => {
    g.fillStyle = P.skin;
    g.fillRect(0, 0, w, h);
    const cx = w * 0.25;
    // pale jaw and throat
    g.fillStyle = P.belly;
    g.beginPath();
    g.ellipse(cx, h * 0.95, w * 0.2, h * 0.36, 0, 0, Math.PI * 2);
    g.fill();
    // freckles
    g.fillStyle = P.skinDark;
    for (const [dx, dy, r] of [
      [-70, 0.36, 7],
      [-58, 0.42, 5],
      [72, 0.37, 6],
      [60, 0.43, 5],
      [-110, 0.3, 5],
      [112, 0.31, 5],
    ])
      g.beginPath(), g.arc(cx + dx, h * dy, r, 0, Math.PI * 2), g.fill();
    // blush
    g.fillStyle = 'rgba(217,120,96,0.45)';
    for (const s of [-1, 1]) g.beginPath(), g.ellipse(cx + s * 120, h * 0.6, 36, 16, 0, 0, Math.PI * 2), g.fill();
    // nostrils
    g.strokeStyle = INK;
    g.lineCap = 'round';
    g.lineWidth = 6;
    for (const s of [-1, 1]) g.beginPath(), g.arc(cx + s * 18, h * 0.44, 7, Math.PI * 1.1, Math.PI * 1.9), g.stroke();
    // long contented smile
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(cx - 175, h * 0.56);
    g.bezierCurveTo(cx - 100, h * 0.7, cx + 100, h * 0.7, cx + 175, h * 0.56);
    g.stroke();
    g.lineWidth = 6;
    for (const s of [-1, 1]) g.beginPath(), g.moveTo(cx + s * 182, h * 0.53), g.lineTo(cx + s * 170, h * 0.585), g.stroke();
  });

  const vestTex = painted(1024, 512, (g, w, h) => {
    g.fillStyle = P.vest;
    g.fillRect(0, 0, w, h);
    const cx = w * 0.25;
    // shirt front V with a wing collar
    g.fillStyle = P.shirt;
    g.beginPath();
    g.moveTo(cx - 90, 0);
    g.lineTo(cx + 90, 0);
    g.lineTo(cx + 60, h * 0.3);
    g.lineTo(cx, h * 0.5);
    g.lineTo(cx - 60, h * 0.3);
    g.closePath();
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.stroke();
    g.beginPath();
    g.moveTo(cx, h * 0.18);
    g.lineTo(cx, h * 0.48);
    g.strokeStyle = 'rgba(43,29,18,0.35)';
    g.lineWidth = 3;
    g.stroke();
    // waistcoat buttons and a watch chain
    for (const v of [0.56, 0.66, 0.76]) {
      g.fillStyle = P.brass;
      g.beginPath();
      g.arc(cx, h * v, 11, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.stroke();
    }
    g.strokeStyle = P.brass;
    g.setLineDash([8, 6]);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx - 70, h * 0.6);
    g.quadraticCurveTo(cx - 10, h * 0.75, cx + 50, h * 0.62);
    g.stroke();
    g.setLineDash([]);
  });

  const woodTex = painted(512, 256, (g, w, h) => {
    g.fillStyle = P.wood;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60,34,15,0.45)';
    g.lineWidth = 2;
    for (let y = 6; y < h; y += 14) {
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + y) * 3);
      g.stroke();
    }
  });

  // ── stage: curtains, podium, shadow ──
  const curtainMat = toon(P.curtain, { side: DoubleSide });
  for (const s of [-1, 1]) {
    const g = geo(new PlaneGeometry(1.5, 5.2, 48, 1));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, Math.sin(x * 11 + s) * 0.09);
    }
    g.computeVertexNormals();
    scene.add(place(new Mesh(g, curtainMat), [s * 2.25, 1.6, -1.5], 1, [0, -s * 0.25, 0]));
  }
  {
    const g = geo(new PlaneGeometry(6.5, 0.5, 64, 1));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 7) * 0.06);
    g.computeVertexNormals();
    scene.add(place(new Mesh(g, curtainMat), [0, 3.72, -1.2]));
  }
  const shadowTex = painted(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(30,18,8,0.55)');
    r.addColorStop(1, 'rgba(30,18,8,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
  const shadowMat = new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  disposables.push(shadowMat);
  scene.add(place(new Mesh(geo(new CircleGeometry(1, 32)), shadowMat), [0, -0.86, 0.3], [1.9, 0.6, 1], [-Math.PI / 2, 0, 0]));

  const woodMat = toon('#ffffff', { map: woodTex });
  const woodDarkMat = toon(P.woodDark);
  scene.add(place(inked(geo(new RoundedBoxGeometry(2.6, 0.18, 1.25, 3, 0.05)), woodMat), [0, -0.02, 0.15]));
  scene.add(place(inked(geo(new RoundedBoxGeometry(2.3, 0.78, 1.05, 3, 0.04)), woodMat), [0, -0.48, 0.12]));
  scene.add(place(new Mesh(geo(new RoundedBoxGeometry(1.9, 0.52, 0.04, 2, 0.015)), woodDarkMat), [0, -0.48, 0.66]));
  scene.add(place(inked(geo(new RoundedBoxGeometry(0.62, 0.2, 0.04, 2, 0.015)), toon(P.brass), { thin: true }), [0, -0.46, 0.69]));

  // ── frog ──
  const skin = toon(P.skin);
  const frog = new Group();
  scene.add(frog);

  // haunches and feet
  for (const s of [-1, 1]) {
    frog.add(place(inked(sphere, skin), [s * 0.56, 0.32, 0.12], [0.36, 0.3, 0.42]));
    const foot = place(new Group(), [s * 0.5, 0.1, 0.6]);
    foot.add(place(inked(sphere, skin), [0, 0, 0], [0.24, 0.07, 0.17]));
    for (const t of [-1, 0, 1]) foot.add(place(inked(smallSphere, skin, { thin: true }), [t * 0.12 + s * 0.04, 0.01, 0.17 - Math.abs(t) * 0.04], 0.05));
    frog.add(foot);
  }

  // body (breathes from its base)
  const body = place(new Group(), [0, 0.07, 0]);
  frog.add(body);
  body.add(place(inked(sphere, toon('#ffffff', { map: vestTex })), [0, 0.9, 0.05], [0.72, 0.86, 0.56]));
  const gap = 0.95;
  const coatGeo = geo(new SphereGeometry(1, 48, 32, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0.32, Math.PI - 0.32));
  body.add(place(inked(coatGeo, toon(P.coat, { side: DoubleSide })), [0, 0.9, 0.05], [0.77, 0.9, 0.61]));
  // coat tails, behind
  for (const s of [-1, 1]) body.add(place(inked(geo(new ConeGeometry(0.16, 0.9, 16)), toon(P.coat)), [s * 0.5, 0.15, -0.2], 1, [0.2, 0, s * 0.25 + Math.PI]));
  // bow tie
  const tie = place(new Group(), [0, 1.73, 0.52]);
  const tieMat = toon(P.tie);
  for (const s of [-1, 1]) tie.add(place(inked(geo(new ConeGeometry(0.11, 0.2, 12)), tieMat, { thin: true }), [s * 0.1, 0, 0], [1, 1, 0.5], [0, 0, (s * Math.PI) / 2]));
  tie.add(place(inked(smallSphere, tieMat, { thin: true }), [0, 0, 0.02], [0.05, 0.06, 0.04]));
  body.add(tie);
  // buttonhole flower
  body.add(place(inked(smallSphere, toon('#f0d860'), { thin: true }), [0.33, 1.4, 0.5], 0.045));

  // head (pivots at the neck)
  const head = place(new Group(), [0, 1.75, 0.02]);
  body.add(head);
  head.add(place(inked(sphere, toon('#ffffff', { map: faceTex })), [0, 0.42, 0.05], [0.86, 0.58, 0.66]));
  const throat = place(new Mesh(sphere, toon(P.belly)), [0, 0.1, 0.3], [0.42, 0.12, 0.36]);
  head.add(throat);
  const mouth = place(new Mesh(smallSphere, toon('#5a1f14')), [0, 0.25, 0.66], [0.15, 0.001, 0.05]);
  head.add(mouth);

  interface Eye {
    look: Group;
    pupil: Mesh;
    lid: Mesh;
    brow: Group;
  }
  const eyes: Eye[] = [];
  const lidGeo = geo(new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2));
  const eyeWhite = toon(P.eye);
  const irisMat = toon(P.iris);
  const pupilMat = new MeshBasicMaterial({ color: P.pupil });
  const glintMat = new MeshBasicMaterial({ color: '#ffffff' });
  disposables.push(pupilMat, glintMat);
  for (const s of [-1, 1]) {
    const eye = place(new Group(), [s * 0.37, 0.9, 0.3], 1, [-0.1, s * 0.15, 0]);
    head.add(eye);
    eye.add(place(inked(sphere, skin), [0, -0.04, -0.06], 0.26));
    eye.add(place(inked(sphere, eyeWhite, { thin: true }), [0, 0, 0.04], 0.22));
    const look = place(new Group(), [0, 0, 0.04]);
    eye.add(look);
    look.add(place(new Mesh(smallSphere, irisMat), [0, 0, 0.19], [0.13, 0.13, 0.05]));
    const pupil = place(new Mesh(smallSphere, pupilMat), [0, 0, 0.225], [0.075, 0.042, 0.02]);
    look.add(pupil);
    look.add(place(new Mesh(smallSphere, glintMat), [-0.05, 0.05, 0.235], 0.022));
    const lid = place(new Mesh(lidGeo, skin), [0, 0, 0.04], 0.235);
    lid.material = toon(P.skin, { side: DoubleSide });
    lid.add(new Mesh(lidGeo, outlineThin));
    eye.add(lid);
    const brow = place(new Group(), [s * 0.03, 0.27, 0.12], 1, [0, 0, -s * 0.3]);
    brow.add(place(inked(smallSphere, toon(P.brow), { thin: true }), [0, 0, 0], [0.15, 0.045, 0.06]));
    brow.add(place(inked(smallSphere, toon(P.brow), { thin: true }), [s * 0.1, 0.03, 0], [0.07, 0.035, 0.05], [0, 0, s * 0.5]));
    eye.add(brow);
    eyes.push({ look, pupil, lid, brow });
  }

  // half-moon spectacles
  const brass = toon(P.brass);
  const lensGeo = geo(new TorusGeometry(0.085, 0.013, 8, 24, Math.PI));
  for (const s of [-1, 1]) head.add(place(new Mesh(lensGeo, brass), [s * 0.11, 0.6, 0.7], 1, [0, 0, Math.PI]));
  head.add(place(new Mesh(geo(new TorusGeometry(0.03, 0.01, 6, 12, Math.PI)), brass), [0, 0.59, 0.71]));

  // top hat
  const hat = place(new Group(), [0, 0.98, 0.08]);
  head.add(hat);
  const hatInner = place(new Group(), [0, 0, 0], 1, [0.05, 0, 0.17]);
  hat.add(hatInner);
  const hatMat = toon(P.hat);
  hatInner.add(place(inked(geo(new CylinderGeometry(0.33, 0.33, 0.035, 32)), hatMat), [0, 0, 0]));
  hatInner.add(place(inked(geo(new CylinderGeometry(0.205, 0.185, 0.46, 32)), hatMat), [0, 0.245, 0]));
  hatInner.add(place(new Mesh(geo(new CylinderGeometry(0.192, 0.19, 0.08, 32)), toon(P.tie)), [0, 0.07, 0]));

  // ── baton in a floating, white-cuffed hand (local +y runs up the baton) ──
  const batonGroup = new Group();
  scene.add(batonGroup);
  const batonGeo = geo(new CylinderGeometry(0.008, 0.022, 1, 12));
  batonGeo.translate(0, 0.5, 0);
  const baton = inked(batonGeo, toon('#fffaf0'), { thin: true });
  batonGroup.add(baton);
  batonGroup.add(place(inked(smallSphere, toon('#9a6a3c'), { thin: true }), [0, 0.03, 0], [0.035, 0.09, 0.035]));
  const hand = place(new Group(), [0, 0, 0.03]);
  batonGroup.add(hand);
  hand.add(place(inked(sphere, skin), [0, 0, 0], [0.1, 0.09, 0.09]));
  for (const t of [-1, 0, 1]) hand.add(place(inked(smallSphere, skin, { thin: true }), [-0.07, 0.04 * t, 0.07], 0.04));
  hand.add(place(inked(geo(new CylinderGeometry(0.075, 0.08, 0.12, 20)), toon(P.shirt)), [0, -0.15, 0]));
  hand.add(place(inked(geo(new CylinderGeometry(0.085, 0.09, 0.16, 20)), toon(P.coat)), [0, -0.29, 0]));

  // ── camera fitting and art → world mapping ──
  let aspect = 1;
  const resize = (w: number, h: number) => {
    if (w <= 0 || h <= 0) return;
    renderer.setSize(w, h, false);
    aspect = w / h;
    const visH = aspect > ART_W / ART_H ? ART_H : ART_W / aspect;
    camera.aspect = aspect;
    camera.fov = (2 * Math.atan(visH / 2 / D) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  };
  /** The world point at depth z that the camera sees exactly where art point p is. */
  const artToWorld = (p: Point, z: number) => {
    const onPlane = new Vector3((p.x - 200) / 100, (380 - p.y) / 100, 0);
    const k = (D - z) / D;
    return camera.position.clone().add(onPlane.sub(camera.position).multiplyScalar(k));
  };

  return {
    render(pose, wall) {
      body.scale.set(pose.chest, 1 + (pose.chest - 1) * 0.6, pose.chest);
      head.position.y = 1.75 - pose.head.dy / 100 - (pose.chest - 1) * 0.6;
      head.rotation.z = (-pose.head.rotate * Math.PI) / 180;
      // He turns his head a touch to follow the baton (cheap, and very "3D").
      head.rotation.y = pose.pupils.dx * 0.03;
      head.rotation.x = pose.pupils.dy * 0.015;
      throat.scale.y = 0.1 + 0.13 * pose.throat;
      mouth.scale.y = 0.001 + 0.08 * pose.mouth;
      for (const e of eyes) {
        e.look.rotation.y = pose.pupils.dx * 0.07;
        e.look.rotation.x = pose.pupils.dy * 0.07;
        e.pupil.scale.set(0.075 * pose.pupils.size, 0.042 * pose.pupils.size, 0.02);
        // lid: a hemisphere cap; -1.2 rad = wide open, +1.5 rad = shut
        e.lid.rotation.x = -1.25 + 2.75 * pose.lids;
        e.brow.position.y = 0.27 - pose.brows / 100;
      }
      hat.position.y = 0.98 - pose.hat.dy / 100;
      hat.rotation.z = (-pose.hat.rotate * Math.PI) / 180;
      frog.rotation.y = Math.sin(wall * 0.5) * 0.03;

      const h = artToWorld(pose.baton.hand, BATON_Z);
      const t = artToWorld(pose.baton.tip, BATON_Z);
      const dx = t.x - h.x;
      const dy = t.y - h.y;
      batonGroup.position.copy(h);
      batonGroup.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      baton.scale.y = Math.hypot(dx, dy);

      renderer.render(scene, camera);
    },
    resize,
    dispose() {
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
