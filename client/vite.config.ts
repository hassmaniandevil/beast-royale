import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: '.',
  publicDir: 'assets',
  server: {
    port: 5173,
    open: false,
    cors: true,
    proxy: {
      '/menagerie-socket': { target: 'ws://127.0.0.1:3001', ws: true },
    },
  },
  preview: {
    proxy: {
      '/menagerie-socket': { target: 'ws://127.0.0.1:3001', ws: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: {
        menagerie: resolve(__dirname, 'index.html'),
        online: resolve(__dirname, 'online.html'),
      },
    },
  },
  resolve: {
    alias: {
      '@beast-royale/shared': resolve(__dirname, '../shared/src'),
    },
  },
  optimizeDeps: {
    include: ['pixi.js'],
  },
});
