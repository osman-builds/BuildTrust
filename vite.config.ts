import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icons/favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
      ],
      manifest: {
        id: '/',
        name: 'BuildTrust — Global Renovation Milestone Escrow',
        short_name: 'BuildTrust',
        description:
          'Global renovation milestone escrow, verified site progress, and intelligent scope protection.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#0F172A',
        background_color: '#09090B',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,woff2}'],
        globIgnores: ['**/*.map', '**/images/avatars/**', '**/images/sites/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/docs\//, /^\/robots\.txt$/, /^\/sitemap\.xml$/],
        runtimeCaching: [
          {
            // Never cache private signed evidence files, auth/session/CSRF, webhooks, sandbox, or PDF certificates
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/v1/evidence/') ||
              url.pathname.startsWith('/api/v1/auth/') ||
              url.pathname.startsWith('/api/v1/webhooks/') ||
              url.pathname.startsWith('/api/v1/sandbox/') ||
              url.pathname.endsWith('/certificate'),
            handler: 'NetworkOnly',
          },
          {
            // NetworkFirst strictly for read-only project/health/openapi endpoints
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/v1/projects') ||
              url.pathname === '/api/v1/health' ||
              url.pathname === '/api/v1/openapi.json',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'buildtrust-api-cache',
              networkTimeoutSeconds: 5,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 15,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // CacheFirst for app shell assets, images, icons, and fonts (never /api/)
            urlPattern: ({ request, url }) =>
              !url.pathname.startsWith('/api/') &&
              (request.destination === 'image' ||
                request.destination === 'font' ||
                request.destination === 'style' ||
                request.destination === 'script' ||
                url.pathname.startsWith('/images/') ||
                url.pathname.startsWith('/icons/')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'buildtrust-shell-cache',
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    sourcemap: mode === 'development',
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/docs': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
}));
