import { chromium } from 'playwright'
const base = process.argv[2] || 'http://127.0.0.1:8199/'
const b = await chromium.launch()
const errors = []
const p = await b.newPage({ viewport: { width: 1920, height: 1000 } })
p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
p.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()) })
await p.goto(base + '?variant=a'); await p.waitForTimeout(600)
const audit = () => p.evaluate(() => {
  const out = []
  const scrollX = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return a } return null }
  for (const root of [document.getElementById('new-root'), document.getElementById('web-root')]) {
    const R = root.getBoundingClientRect()
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
      if (el.closest('.dl.nowrap,.picswipe,svg,.pops,.wpops')) continue
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1 && hasText) out.push(['clipped', root.id, el.className, el.textContent.trim().slice(0, 50)])
      if (el.matches('button,.btn,.badge,.glim-btn,.glim-badge,.seg button,.pfacts>*,td,th,dd,dt') && el.scrollWidth > el.clientWidth + 1 && !el.closest('.dl')) out.push(['spill', root.id, el.className, el.textContent.trim().slice(0, 50)])
      if (hasText && !scrollX(el) && (r.right > R.right + 1 || r.left < R.left - 1)) out.push(['outside', root.id, el.className, el.textContent.trim().slice(0, 50)])
    }
  }
  return out
})
const reach = () => p.evaluate(() => {
  const out = []
  const layers = []
  const ph = document.getElementById('new-root'), web = document.getElementById('web-root')
  layers.push(ph.querySelector('.sheet') || ph.querySelector('.cmpview')?.parentElement || ph)
  layers.push(web.querySelector('.awin') || web.querySelector('.wmain'))
  for (const layer of layers) for (const el of layer.querySelectorAll('button,[data-act]')) {
    if (el.closest('.dl.nowrap') && el.matches('.dl-fold')) {}
    el.scrollIntoView({ block: 'center', inline: 'nearest' })
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) { out.push(['zero', el.textContent.trim().slice(0, 40)]); continue }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (!hit || !(el === hit || el.contains(hit))) out.push(['covered', el.getAttribute('data-act') || el.className, el.textContent.trim().slice(0, 40), hit?.className])
  }
  return out
})
for (const mode of ['dark', 'light']) {
  await p.click(`#mode-switch [data-mode=${mode}]`)
  for (const v of ['a', 'b', 'c']) for (const s of ['text', 'bild', 'pdf', 'gross']) {
    await p.evaluate(([v, s]) => { location.hash = `/${v}/${s}` }, [v, s]); await p.waitForTimeout(250)
    const a = await audit(); if (a.length) console.log(v, s, mode, 'AUDIT', JSON.stringify(a.slice(0, 6)))
    if (mode === 'dark') { const r = await reach(); if (r.length) console.log(v, s, 'REACH', JSON.stringify(r.slice(0, 8))) }
  }
}
// Click through every control in the top layer of each state
for (const v of ['a', 'b', 'c']) for (const s of ['text', 'bild', 'pdf', 'gross']) {
  await p.evaluate(([v, s]) => { location.hash = `/${v}/${s}` }, [v, s]); await p.waitForTimeout(200)
  const acts = await p.evaluate(() => [...document.querySelectorAll('#new-root .sheet [data-act], #new-root .cmpview [data-act], #new-root .keepbar [data-act], #web-root .awin [data-act], #web-root .wmain [data-act]')].map((e, i) => (e.setAttribute('data-probe', i), i)))
  for (const i of acts) {
    const loc = p.locator(`[data-probe="${i}"]`)
    if (await loc.count() === 0) continue
    try { await loc.first().click({ timeout: 1500 }) } catch (e) { console.log(v, s, 'CLICKFAIL', i, (await loc.first().getAttribute('data-act'))) }
    await p.waitForTimeout(60)
  }
}
console.log(errors.length ? errors.join('\n') : 'no page errors')
await b.close()
