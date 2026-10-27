import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Use relative paths so Electron can load from dist/index.html
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: Number(process.env.VITE_PORT) || 5174,
    strictPort: true,
  },
  test: {
    fileParallelism: false,
    testTimeout: 10000
  }
})
