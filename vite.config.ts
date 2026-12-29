import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vite'

/** Lista todos os arquivos do build dentro do service worker, para o app abrir offline já na segunda visita. */
const offline = (): Plugin => {
  let out = 'dist'
  return {
    name: 'offline', apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).filter((f) => !/italic|vietnamese|^\./.test(f)).sort()
      const hash = createHash('sha256'); for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      const sw = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files))
      writeFileSync(join(out, 'sw.js'), sw)
    },
  }
}
export default defineConfig({ base: './', plugins: [preact(), offline()] })
