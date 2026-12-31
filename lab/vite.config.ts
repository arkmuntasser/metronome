import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The frog lab: a local-only page for iterating on frog art experiments, driven by the real
 * timing engine and rig from src/. Not part of the live app's build.
 *
 *   npm run lab
 */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  plugins: [react()],
  server: { port: 5174 },
});
