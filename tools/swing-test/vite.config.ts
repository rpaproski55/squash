// Builds the private swing test page. It holds no swing data.
//   npx vite build -c tools/swing-test/vite.config.ts
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname)

export default defineConfig({
  root: here('./page'),
  base: './',
  plugins: [react()],
  build: { outDir: here('../../.video-test/swing/page'), emptyOutDir: true, minify: false },
})
