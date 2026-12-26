// Builds the private swing review check page. It holds no clip, frame or swing.
//   node tools/fetch-pose-model.mjs --full
//   npx vite build -c tools/swing-review/vite.config.ts
// The tracker's files are copied beside it as pose/ (tools/swing-review/build.mjs does all three).
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname)

export default defineConfig({
  root: here('./page'),
  base: './',
  plugins: [react()],
  build: { outDir: here('../../.video-test/review/page'), emptyOutDir: true, minify: false },
})
