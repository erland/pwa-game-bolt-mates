import { defineConfig } from 'vite';

/** Bundles the game core into one script for JavaScriptCore in the tvOS app. */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'tvos/BoltMates/Resources',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    lib: {
      entry: 'src/native/bridge.ts',
      name: 'BoltMates',
      formats: ['iife'],
      fileName: () => 'core.js',
    },
  },
});
