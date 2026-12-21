import { chromium } from 'playwright'
import fs from 'fs'
const b = await chromium.launch(); const p = await b.newPage()
const out = {}
await p.setContent(fs.readFileSync('../ref/sheet.html', 'utf8'))
Object.assign(out, await p.evaluate(() => {
  const q = (s) => document.querySelector(s)
  return {
    statusbar: q('.statusbar').outerHTML,
    logo: q('.apphead img.mark').getAttribute('src'),
    tools: q('.apphead .tools').outerHTML,
    nav: q('nav.nav').outerHTML,
    fab: q('.fab').innerHTML,
    conflictTile: q('.card.tap .tile').innerHTML,
    chev: q('.card.tap .chev').innerHTML,
    wayPhone: q('.well .way svg').outerHTML,
    wayCloud: document.querySelectorAll('.well .way svg')[1].outerHTML,
  }
}))
await p.setContent(fs.readFileSync('../ref/live/root.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, ''))
Object.assign(out, await p.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const nav = [...document.querySelectorAll('aside a')].map(a => ({ href: a.getAttribute('href'), svg: a.querySelector('svg').outerHTML, style: a.getAttribute('style') }))
  const tiles = [...document.querySelectorAll('[data-new=tile-rows] button')].map(t => t.querySelector('svg').outerHTML)
  const keeps = [...document.querySelectorAll('.glim-conflict .glim-btn-glyph')].slice(0, 3).map(s => s.innerHTML)
  return { webLogo: q('aside > button svg').outerHTML, webNav: nav, webTiles: tiles, webKeeps: keeps, webMore: q('[data-testid=page-actions] .glim-btn-glyph').innerHTML, webSortUp: q('[data-head=file] svg').outerHTML, webFilter: q('[data-head=job] svg').outerHTML, htmlAttrs: [...document.documentElement.attributes].map(a => [a.name, a.value]) }
}))
fs.writeFileSync('frags.json', JSON.stringify(out))
console.log(Object.keys(out), out.webNav.length, out.webTiles.length, out.logo.length)
await b.close()
