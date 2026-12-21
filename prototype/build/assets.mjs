import fs from 'fs'
const G = JSON.parse(fs.readFileSync('glyphs.json', 'utf8'))
const F = JSON.parse(fs.readFileSync('frags.json', 'utf8'))
G.Compare = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2.5 4.5a2 2 0 0 1 2-2H9a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H4.5a2 2 0 0 1-2-2Zm2.3 3h3.9v1.7H4.8Zm0 4h3.9v1.7H4.8Zm0 4h2.6v1.7H4.8Z"/><path fill-rule="evenodd" d="M13 4.5a2 2 0 0 1 2-2h4.5a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2Zm2.3 3h3.9v1.7h-3.9Zm0 4h3.9v1.7h-3.9Zm0 4h2.6v1.7h-2.6Z"/></svg>'
G.Conflict = F.conflictTile.replace(/ width="\d+" height="\d+"/, '')
G.Chev = F.chev.replace(/ width="\d+" height="\d+"/, '')
G.WayPhone = F.wayPhone.replace(/ width="\d+" height="\d+"/, '')
G.WayCloud = F.wayCloud
const png = F.logo.replace(/^data:image\/png;base64,/, '')
fs.writeFileSync('../site/al-logo.png', Buffer.from(png, 'base64'))
const P = { statusbar: F.statusbar, tools: F.tools, nav: F.nav, fab: F.fab, webLogo: F.webLogo, webNav: F.webNav, webTiles: F.webTiles, webKeeps: F.webKeeps, webMore: F.webMore, webSortUp: F.webSortUp, webFilter: F.webFilter, htmlAttrs: F.htmlAttrs }
fs.writeFileSync('../site/assets.js', `window.ALG=${JSON.stringify(G)};\nwindow.ALF=${JSON.stringify(P)};\n`)
console.log(fs.statSync('../site/assets.js').size)
