import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site at /<repo>/ ; dev serves at /
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'production' ? '/data-center-water-map/' : '/',
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
