import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

function isBrowserKey(value: string) {
  if (value.startsWith('sb_publishable_')) return value.length > 'sb_publishable_'.length
  try {
    const parts = value.split('.')
    return parts.length === 3 && JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}

function checkBuildEnvironment(mode: string) {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !isBrowserKey(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable or legacy anon key.')
  }
  if (process.env.NETLIFY !== 'true') return

  const value = env.VITE_SUPABASE_URL?.trim()
  const url = value ? URL.parse(value) : null
  if (!url || url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('Set VITE_SUPABASE_URL to the HTTPS Supabase project base URL in Netlify.')
  }
  if (!key) throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY in the Netlify build environment.')
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build') checkBuildEnvironment(mode)
  return { plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Slick Pick Sales',
        short_name: 'Slick Pick',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#4f0e5c',
        background_color: '#f8f5fa',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,ttf,webmanifest}'],
      },
    }),
  ] }
})
