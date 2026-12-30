import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  // Two pages: the site and the tracking page. The prerender build has its own entry
  build: isSsrBuild ? {} : { rollupOptions: { input: ['index.html', 'track.html'] } },
}))
