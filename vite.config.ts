import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative paths so the build works under https://<user>.github.io/<repo>/
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // Drawings too big to be inlined must also work offline.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,wav}'] },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Bolt Mates',
        short_name: 'Bolt Mates',
        description: 'Samarbetspussel med två små robotar',
        lang: 'sv',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        orientation: 'any',
        background_color: '#241a16',
        theme_color: '#241a16',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
