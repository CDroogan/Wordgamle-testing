import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path';
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    VitePWA({
      // autoUpdate: a new deploy takes effect on next page load without
      // anyone needing to uninstall/reinstall - see onNeedRefresh in
      // main.jsx, which forces that reload instead of leaving a stale
      // version cached until the person happens to fully close the tab.
      registerType: 'autoUpdate',
      // injectManifest (a hand-written src/sw.js, precache list injected
      // into it at build time) instead of generateSW (a fully
      // auto-generated one) - generateSW has no way to add a push event
      // handler at all, and that handler is the entire point now.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        // Activate a new service worker (and hand it control of open
        // pages) immediately rather than waiting for every tab to close -
        // paired with onNeedRefresh's reload, this is what keeps a deploy
        // from silently going stale on someone's device.
        swSrc: 'src/sw.js',
        rollupFormat: 'iife',
        // The app's main JS bundle is already over workbox's 2 MiB default
        // precache limit (a pre-existing bundle-size issue, not something
        // introduced here) - raised so precaching doesn't just skip it.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      devOptions: {
        enabled: false,
      },
      manifest: {
        name: 'WordGAMLE',
        short_name: 'WordGAMLE',
        description: 'Track and compare daily word game results with your group.',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#330072',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    })
  ],
  server: {
    host: '0.0.0.0',
    hmr: {
      overlay: false
    }
  }
})
