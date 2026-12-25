// The anim code imports without file extensions, which plain Node refuses, so
// the TypeScript is loaded through Vite (already installed).
import { resolve } from 'node:path'
import { createServer } from 'vite'

export const ROOT = resolve(import.meta.dirname, '..', '..')
// the end-to-end check points this somewhere else, so it never touches a real run
export const DATA = process.env.SWING_DATA ?? resolve(ROOT, '.video-test', 'swing')

export async function withModules(paths, fn) {
  const server = await createServer({
    root: ROOT, configFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  })
  try {
    return await fn(...(await Promise.all(paths.map((p) => server.ssrLoadModule(p)))))
  } finally {
    await server.close()
  }
}
