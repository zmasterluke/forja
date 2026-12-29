// Gera os PNGs a partir de public/icon.svg. Uso: node scripts/icons.mjs <caminho do playwright>
import { readFileSync } from 'node:fs'
const { default: pw } = await import(process.argv[2] ?? 'playwright')
const svg = readFileSync('public/icon.svg', 'utf8'), b = await pw.chromium.launch(), p = await b.newPage()
const shot = async (file, size, mask) => {
  // O ícone maskable ocupa toda a área e mantém o desenho dentro dos 80% centrais.
  const s = mask ? svg.replace('rx="112"', '').replace('<g>', '<g transform="translate(256 256) scale(.8) translate(-256 -248)">') : svg
  await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${s}`)
  await p.screenshot({ path: `public/${file}`, omitBackground: true })
}
await shot('icon-192.png', 192); await shot('icon-512.png', 512); await shot('icon-maskable-512.png', 512, true); await b.close()
