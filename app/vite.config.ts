/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      devOptions: { enabled: true },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Kućni budžet', short_name: 'Budžet', lang: 'sr-Latn', display: 'standalone', start_url: '/',
        background_color: '#f8fafc', theme_color: '#0f766e',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallback: '/index.html', maximumFileSizeToCacheInBytes: 6 * 1024 * 1024 },
    }),
  ],
  test: { environment: 'node', globals: true, clearMocks: true, restoreMocks: true, include: ['tests/**/*.test.{ts,tsx}'] },
})
