import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
) as { version?: string }

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version || '0.0.0'),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'AMAN Invoice',
        short_name: 'AMAN Invoice',
        description: 'Penawaran, tagihan, dan kwitansi jadi lebih mudah.',
        lang: 'id',
        theme_color: '#0B8F4D',
        background_color: '#F8FAFC',
        display: 'standalone',
        start_url: './',
        // Sebelumnya hanya favicon.svg bawaan template (mark ungu #863bff, tidak
        // sesuai brand) dengan purpose 'any maskable' sekaligus. Chrome memang
        // menerima SVG sizes="any", tapi PNG 192/512 jauh lebih andal saat
        // di-install, dan 'maskable' butuh berkas TERPISAH karena logonya harus
        // dikecilkan supaya tidak terpotong saat launcher memangkasnya jadi bulat.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
