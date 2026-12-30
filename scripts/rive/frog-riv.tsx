/** @jsxRuntime automatic */
/** @jsxImportSource react */
/**
 * The Rive frog file, built from the storybook frog's SVG (see build-frog.tsx).
 *
 * The art is rendered with React (the exact markup the SVG frog draws), compiled to Rive by
 * svg-to-riv.ts, and given a timeline animation that lives inside the .riv file (curtain
 * tassels and the buttonhole flower swaying). Everything that follows the music (baton, head,
 * eyes, hat) is driven by the rig at runtime, by node name.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { StorybookFrog } from '../../src/ui/frog/StorybookFrog';
import { type AnimationSpec, type CompileResult, compileSvg } from './svg-to-riv';

const ROTATION = 15; // Rive property key: TransformComponent.rotation (radians)
const deg = (d: number) => (d * Math.PI) / 180;

/** A smooth looping sway as linear keyframes. */
function sway(frames: number, amplitude: number, phase = 0): [number, number][] {
  const keys: [number, number][] = [];
  for (let f = 0; f <= frames; f += 6) keys.push([f, amplitude * Math.sin((2 * Math.PI * f) / frames + phase)]);
  return keys;
}

export function buildFrogRiv(): CompileResult {
  const markup = renderToStaticMarkup(<StorybookFrog beatsPerBar={4} showGuide={false} getState={() => null} />);
  return compileSvg(markup, {
    artboard: 'Frog',
    width: 400,
    height: 460,
    animations: (n): AnimationSpec[] => [
      {
        name: 'idle',
        fps: 60,
        duration: 240,
        loop: true,
        tracks: [
          { object: n.tassel0, properties: { [ROTATION]: sway(240, deg(6)) } },
          { object: n.tassel1, properties: { [ROTATION]: sway(240, deg(6), 1.3) } },
          { object: n.flower, properties: { [ROTATION]: sway(240, deg(10), 0.6) } },
        ],
      },
    ],
  });
}
