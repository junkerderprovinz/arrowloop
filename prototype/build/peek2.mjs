import { chromium } from 'playwright'
import fs from 'fs'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true })
await p.emulateMedia({ colorScheme: 'dark' })
await p.goto('https://arrowloop-test.bottich.lol/conflicts', { waitUntil: 'load' }); await p.waitForTimeout(3000)
fs.writeFileSync('D:/claude/arbeit/al-399/ref/live/root.html', await p.evaluate(() => document.documentElement.outerHTML))
console.log(await p.evaluate(() => [document.documentElement.getAttribute('data-theme'), [...document.documentElement.attributes].map(a => a.name + '=' + a.value).join(' ')]))
await p.goto('https://arrowloop-test.bottich.lol/settings', { waitUntil: 'load' }).catch(()=>{}); await p.waitForTimeout(2000)
await p.screenshot({ path: 'D:/claude/arbeit/al-399/ref/web-settings.png' })
await b.close()
