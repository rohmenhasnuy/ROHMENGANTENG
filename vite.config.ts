import path from 'path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'FIREBASE_DATABASE')
  return {
    plugins: [
      tanstackRouter({ target: 'react', autoCodeSplitting: true }),
      react(),
      tailwindcss(),
    ],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    // Alamat database bukan rahasia; web memakainya untuk membaca data realtime.
    define: {
      __DATABASE_URL__: JSON.stringify(
        (env.FIREBASE_DATABASE_URL ?? '').trim().replace(/\/+$/, '')
      ),
    },
  }
})
