import { chromium } from 'playwright'
const base = process.argv[2] || 'http://127.0.0.1:8198/', shot = process.argv[3]
const b = await chromium.launch({ args: ['--ignore-certificate-errors'] }); const p = await b.newPage({ viewport: { width: 1920, height: 1000 } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
for (const v of ['a', 'b', 'c']) {
  await p.goto(base + '?variant=' + v); await p.waitForTimeout(2500)
  const n = await p.evaluate(() => [...document.querySelectorAll('.pwdot')].filter((d) => d.getBoundingClientRect().width > 0).length)
  console.log(v, 'route', await p.evaluate(() => location.hash), 'dots', n)
  if (shot) await p.screenshot({ path: `${shot}-${v}.png` })
}
await b.close()
