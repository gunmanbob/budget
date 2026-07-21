import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves project sites from /<repo-name>/, so the base path has to
// match. The deploy workflow sets PAGES_BASE automatically from the repo name.
// Local dev and custom domains fall through to '/'.
export default defineConfig({
  plugins: [react()],
  base: process.env.PAGES_BASE || '/',
  build: { outDir: 'dist', sourcemap: false },
});
