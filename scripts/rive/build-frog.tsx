/**
 * Regenerate public/frog.riv from the storybook frog's SVG:
 *
 *   npm run build:rive
 *
 * (A test checks the committed file is up to date with the art.)
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFrogRiv } from './frog-riv';

const { bytes, named } = buildFrogRiv();
const out = fileURLToPath(new URL('../../public/frog.riv', import.meta.url));
writeFileSync(out, bytes);
console.log(`wrote ${out}: ${bytes.length} bytes; moving parts: ${Object.keys(named).join(', ')}`);
