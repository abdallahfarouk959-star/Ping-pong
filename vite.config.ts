import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { GAME_BRAND, SUBTITLE } from './src/core/constants.ts'

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [
    react(), tailwindcss(),
    { name: 'title', transformIndexHtml: html => html.replace('__TITLE__', GAME_BRAND + ' · ' + SUBTITLE) },
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: GAME_BRAND + ' ' + SUBTITLE, short_name: GAME_BRAND, start_url: './',
        display: 'standalone', theme_color: '#0B0D10', background_color: '#0B0D10',
        icons: [192, 512].map(n => ({ src: 'icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png' })),
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,png,webmanifest}'],
        navigateFallback: 'index.html', cleanupOutdatedCaches: true,
        runtimeCaching: [{
          urlPattern: ({ url }) =>
            (url.origin === 'https://storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/pose_landmarker/pose_landmarker_lite/')) ||
            (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@mediapipe/tasks-vision@1.5.0/wasm/vision_wasm')),
          handler: 'CacheFirst',
          options: { cacheName: 'velox-pose-lite-v1', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 5 } },
        }],
      },
    }),
  ],
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'three-core', test: /three[\/]build[\/]three.core/ },
    { name: 'three-webgl', test: /three[\/]build[\/]three.module/ },
    { name: 'fiber', test: /@react-three|react-reconciler/ },
    { name: 'motion', test: /framer-motion|motion-dom/ },
  ] } } } },
})
