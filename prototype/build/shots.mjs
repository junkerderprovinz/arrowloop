import { chromium } from 'playwright'
const a = process.argv.slice(2); const base = a[0] || 'http://127.0.0.1:8199/', out = a[1] || 'D:/claude/arbeit/al-399/shots', only = a[2] || ''
import fs from 'fs'; fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1000 } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
p.on('requestfailed', (r) => console.log('FAIL', r.url()))
p.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()) })
await p.goto(base + '?variant=a'); await p.waitForTimeout(800)
for (const mode of ['dark', 'light']) {
  await p.click(`#mode-switch [data-mode=${mode}]`)
  for (const v of ['a', 'b', 'c']) for (const s of ['text', 'bild', 'pdf', 'gross']) {
    if (only && !`${v}-${s}-${mode}`.includes(only)) continue
    await p.evaluate(([v, s]) => { location.hash = `/${v}/${s}` }, [v, s]); await p.waitForTimeout(350)
    await p.screenshot({ path: `${out}/${v}-${s}-${mode}.png` })
  }
}
await b.close()
