import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    port: 5002,
    proxy: {
      '/api': 'http://localhost:5003',
      '/ws': {
        target: 'ws://localhost:5003',
        ws: true,
      },
    },
  },
})
