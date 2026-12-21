import { chromium } from 'playwright'
const base = process.argv[2] || 'http://127.0.0.1:8199/', out = 'D:/claude/arbeit/al-399/shots'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1000 } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
const go = async (v, s) => { await p.evaluate(([v, s]) => { location.hash = '/' + v + '/' + s }, [v, s]); await p.waitForTimeout(300) }
await p.goto(base + '?variant=a'); await p.waitForTimeout(600)
await go('c', 'text')
await p.click('#new-root [data-act=p-only]'); await p.click('#new-root [data-act=p-tab][data-v=right]')
await p.click('#web-root [data-act=w-only]')
await p.screenshot({ path: `${out}/st-c-only.png` })
await go('a', 'text')
await p.click('#new-root .dl-fold >> nth=1'); await p.click('#web-root .awin .dl-fold >> nth=1')
await p.click('#new-root .subhead .inf')
await p.screenshot({ path: `${out}/st-a-fold-bubble.png` })
await p.click('#new-root [data-act=p-back]'); await p.click('#web-root [data-act=w-close]')
await p.screenshot({ path: `${out}/st-a-sheet.png` })
await go('b', 'gross'); await p.click('#web-root [data-part=b-web-inline] .winf')
await p.screenshot({ path: `${out}/st-b-bubble.png` })
await b.close()
