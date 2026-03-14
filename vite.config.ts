import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// configuração base do vite para o front do dame
export default defineConfig({
  plugins: [react()],
})
