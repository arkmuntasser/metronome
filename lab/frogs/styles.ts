/** The frog art experiments in the lab. */
export type FrogStyle = 'classic' | 'storybook' | 'rive' | 'three';
export const FROG_STYLES: { id: FrogStyle; label: string; hint: string }[] = [
  { id: 'classic', label: 'Classic', hint: 'The live app’s frog' },
  { id: 'storybook', label: 'Storybook', hint: 'Hand-inked SVG' },
  { id: 'rive', label: 'Rive', hint: 'Rive runtime, file generated in code' },
  { id: 'three', label: '3D', hint: 'Three.js, toon shaded' },
];
