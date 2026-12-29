import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * Ultra-slim Spotify Car Thing hardware build target (`npm run build:device`).
 * Strips desktop simulator workbench, ?raw fork patches, screenshots, and 8.8MB demo JPEGs
 * so the flashed Chromium kiosk UI fits easily inside Superbird eMMC / RAM budgets.
 */
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'rename-device-html-to-index',
      closeBundle() {
        const outDir = path.resolve(import.meta.dirname, 'dist-device');
        const srcHtml = path.join(outDir, 'device.html');
        const dstHtml = path.join(outDir, 'index.html');
        if (fs.existsSync(srcHtml)) {
          fs.renameSync(srcHtml, dstHtml);
        }
      },
    },
  ],
  publicDir: false,
  define: {
    'import.meta.env.VITE_MEDIATHANG_DEVICE': JSON.stringify('1'),
  },
  build: {
    outDir: 'dist-device',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'device.html'),
    },
  },
});
