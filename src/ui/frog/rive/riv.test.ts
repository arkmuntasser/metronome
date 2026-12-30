import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { RiveFile, TYPE, parseSvgPath } from '../../../../scripts/rive/riv.mjs';
import { buildFrogRiv } from '../../../../scripts/rive/frog-riv';

describe('Rive writer', () => {
  it('writes the RIVE header, runtime version 7', () => {
    const bytes: Uint8Array = new RiveFile().toBytes();
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIVE');
    expect(bytes[4]).toBe(7);
  });

  it('parses SVG paths into vertices with bezier handles', () => {
    const [sp] = parseSvgPath('M0 0 C10 0 20 10 20 20 L0 20 Z');
    expect(sp.closed).toBe(true);
    expect(sp.verts).toHaveLength(3);
    expect(sp.verts[0].out).toEqual({ x: 10, y: 0 });
    expect(sp.verts[1].in).toEqual({ x: 20, y: 10 });
    expect(sp.verts[2].in).toBeUndefined();
  });

  it('closing segment back to the start merges into the first vertex', () => {
    const [sp] = parseSvgPath('M0 0 L10 0 C10 10 0 10 0 0 Z');
    expect(sp.verts).toHaveLength(2);
    expect(sp.verts[0].in).toEqual({ x: 0, y: 10 });
  });

  it('gives every moving part the rig drives a named node', () => {
    const { named } = buildFrogRiv();
    for (const n of ['body', 'head', 'throat', 'mouthOpen', 'hat', 'baton', 'iris0', 'iris1', 'pupil0', 'pupil1', 'lid0', 'lid1', 'brow0', 'brow1'])
      expect(named[n], n).toBeGreaterThan(0);
    expect(TYPE.Node).toBe(2);
  });

  it('public/frog.riv is up to date with the storybook art (run `npm run build:rive`)', () => {
    const committed = new Uint8Array(readFileSync(new URL('../../../../public/frog.riv', import.meta.url)));
    expect(Buffer.from(buildFrogRiv().bytes).equals(Buffer.from(committed))).toBe(true);
  });
});
