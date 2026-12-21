import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true })
for (const scheme of ['dark', 'light']) {
  await p.emulateMedia({ colorScheme: scheme })
  await p.goto('https://arrowloop-test.bottich.lol/conflicts', { waitUntil: 'networkidle' }).catch(e => console.log(e.message))
  await p.waitForTimeout(2000)
  console.log(p.url(), (await p.title()))
  await p.screenshot({ path: `D:/claude/arbeit/al-399/ref/web-${scheme}.png` })
}
await b.close()
