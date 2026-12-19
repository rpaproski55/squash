// Builds the clip-coach artifact page: injects coach-prompt.md and
// coach-notes.md verbatim, so the page's promptVersion matches the files.
//   node tools/video-test/artifact/build.mjs <out.html>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = import.meta.dirname
const lit = (f) => JSON.stringify(readFileSync(join(dir, '..', f), 'utf8')).replace(/</g, '\\u003c')
const out = process.argv[2]
if (!out) { console.error('Usage: build.mjs <out.html>'); process.exit(1) }
const html = readFileSync(join(dir, 'page.html'), 'utf8')
  .replace('/*__PROMPT__*/""', () => lit('coach-prompt.md'))
  .replace('/*__NOTES__*/""', () => lit('coach-notes.md'))
if (html.includes('__PROMPT__') || html.includes('__NOTES__')) { console.error('Placeholders not replaced'); process.exit(1) }
writeFileSync(out, html)
console.log('Wrote', out)
