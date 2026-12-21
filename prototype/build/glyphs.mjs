import { GLYPHS } from './glyphs.data.ts'
import fs from 'fs'
const names = ['IconKeepLeft','IconKeepRight','IconKeepBoth','IconClose','IconBack','IconExpand','IconPreview','IconEye','IconInfo','IconWarning','IconPhone','IconConflict','IconCheck','IconFilter','IconGear','IconDashboard','IconSync','IconHistory','IconAnomalies','IconTrash','IconMore','IconSearch','IconLaptop','IconServer','IconFolder','IconMoveUp','IconMoveDown','IconSort','IconDownload']
const out = {}
for (const n of names) {
  const m = GLYPHS[n]; if (!m) { console.log('missing', n); continue }
  out[n] = `<svg viewBox="${m.box}" fill="currentColor" aria-hidden="true">` + m.groups.map(gr => `<g${gr.transform ? ` transform="${gr.transform}"` : ''}>${gr.parts.map(p => p.rect ? `<rect x="${p.rect[0]}" y="${p.rect[1]}" width="${p.rect[2]}" height="${p.rect[3]}" rx="${p.rect[4]}"/>` : `<path d="${p.d}"${p.evenodd ? ' fill-rule="evenodd"' : ''}${p.fill === 'none' ? ' fill="none"' : ''}${p.stroke ? ` stroke="currentColor" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`).join('')}</g>`).join('') + '</svg>'
}
fs.writeFileSync('glyphs.json', JSON.stringify(out))
console.log(Object.keys(out).length)
