// Builds the Play and F-Droid images in fastlane/metadata/android from the
// captures in store/captures/<locale>/: eight phone screenshots at 1080x1920
// and the 1024x500 feature graphic. Each capture sits in the phone of
// scripts/frame_screenshots.py on the dark relief background, under a caption.
// The first picture has no capture: it is a wall of the provider tiles, drawn
// from the app's own marks.
//
// The captures are plain screenshots of the app in dark mode, 1236x2718, with
// the status bar in demo mode. Name them after the SHOTS below.
//
// Every page is rendered at twice the size and scaled down in a second page,
// which keeps the captions sharp.
//
// Captions are set in the house typeface, read as TTF from HOUSE_FONTS
// (default %LOCALAPPDATA%\halleluja-fonts). The provider tiles keep the phone's
// own face, fetched to the OS temp dir.
//
// Deps: uv, and playwright-core installed globally with its Chromium.
// Run: node store/render.mjs

import { execFileSync, execSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { BRANDS, GLYPHS } from '../web/src/lib/glyphs.data.ts'

const require = createRequire(import.meta.url)
const globalRoot = execSync('npm root -g').toString().trim()
const { chromium } = require(`${globalRoot}/playwright-core`)

const here = dirname(fileURLToPath(import.meta.url))
const root = dirname(here)
const metadata = join(root, 'fastlane', 'metadata', 'android')

const CAPTIONS = {
  'de-DE': {
    sub: 'ArrowLoop für Android',
    tagline: 'Synchronisiere alles überallhin.<br>Über 60 Clouds und Server.',
    everywhere: 'Synchronisiere alles <em>überallhin</em>',
    everywhereSub: 'Zwei-Wege-Sync mit über 60 Clouds und Servern',
    smb: 'Windows-Freigabe',
    s3: 'S3-kompatibel',
    overview: 'Was läuft, <em>was wartet</em>',
    plan: 'Du siehst jeden Pfeil, <em>bevor er fliegt</em>',
    jobs: 'Handy und Cloud, <em>hin und zurück</em>',
    targets: 'Dein Speicher. <em>Nicht unserer.</em>',
    history: 'Jede Datei hat <em>ein Alibi</em>',
    conflicts: 'Beide geändert? <em>Du entscheidest.</em>',
    trash: 'Gelöscht?<br><em>Nur umgezogen.</em>',
  },
  'en-US': {
    sub: 'ArrowLoop for Android',
    tagline: 'Sync it everywhere.<br>Over 60 clouds and servers.',
    everywhere: 'Sync it<br><em>everywhere</em>',
    everywhereSub: 'Two-way sync with over 60 clouds and servers',
    smb: 'Windows share',
    s3: 'S3 compatible',
    overview: "What's running, <em>what's waiting</em>",
    plan: 'See every arrow <em>before it flies</em>',
    jobs: 'Phone to cloud <em>and back again</em>',
    targets: 'Your storage. <em>Not ours.</em>',
    history: 'Every file <em>has an alibi</em>',
    conflicts: 'Changed on both sides? <em>You decide.</em>',
    trash: 'Deleted? <em>Just moved out.</em>',
  },
}

// The pages in the order of the store page, after the provider wall.
const SHOTS = ['overview', 'plan', 'jobs', 'conflicts', 'history', 'targets', 'trash']

// The provider wall, row by row, best known first. Every second row is shifted
// right and the wall fades out to the right, so the lesser names go last.
// `lit` draws a tile in its brand's colour, as under a finger. `key` and `sub`
// name a translated name or second line in CAPTIONS.
const WALL = [
  [{ name: 'Google Drive', mark: 'IconGoogleDrive', lit: true }, { name: 'OneDrive', mark: 'IconOnedrive' }, { name: 'Dropbox', mark: 'IconDropbox' }, { name: 'Linode', mark: 'IconLinode' }],
  [{ name: 'iCloud Drive', mark: 'IconICloud' }, { name: 'Proton Drive', mark: 'IconProtonDrive', lit: true }, { name: 'MEGA', mark: 'IconMega' }, { name: 'Linkbox', mark: 'IconLinkbox' }],
  [{ name: 'Nextcloud', mark: 'IconNextcloud' }, { name: 'SMB', sub: 'smb', mark: 'IconFolder' }, { name: 'SFTP', mark: 'IconServer' }, { name: 'Ceph', mark: 'IconCeph' }],
  [{ name: 'WebDAV', mark: 'IconLink' }, { name: 'Backblaze B2', mark: 'IconBackblaze' }, { name: 'Box', mark: 'IconBox' }, { name: 'Garage', mark: 'IconGarage' }],
  [{ name: 'pCloud', mark: 'IconPcloud' }, { name: 'Cloudflare R2', mark: 'IconCloudflare', lit: true }, { name: 'OpenCloud', mark: 'IconOpencloud' }, { name: 'SeaweedFS', mark: 'IconSeaweedfs' }],
  [{ name: 'ownCloud', mark: 'IconOwncloud' }, { name: 'Google Photos', mark: 'IconGooglePhotos' }, { name: 'Wasabi', mark: 'IconWasabi' }, { name: 'Oracle Cloud', mark: 'IconOracleCloud' }],
  [{ name: 'Koofr', mark: 'IconKoofr' }, { name: 'Seafile', mark: 'IconSeafile' }, { name: 'MinIO', mark: 'IconMinio', lit: true }, { name: 'Storj', mark: 'IconStorj' }],
  [{ name: 'Jottacloud', mark: 'IconJottacloud' }, { name: 'FTP', mark: 'IconTransfer' }, { name: 'Synology C2', mark: 'IconSynology' }, { name: 'Huawei Drive', mark: 'IconHuaweiCloud' }],
  [{ key: 's3', mark: 'IconBuckets' }, { name: 'Hetzner', mark: 'IconHetzner' }, { name: 'Internxt', mark: 'IconInternxt' }, { name: 'Yandex Disk', mark: 'IconYandex' }],
  [{ name: 'IONOS HiDrive', mark: 'IconIonos' }, { name: 'Azure Blob', mark: 'IconAzure' }, { name: 'Mail.ru Cloud', mark: 'IconMailru' }, { name: 'PikPak', mark: 'IconPikpak' }],
  [{ name: 'Google Cloud', mark: 'IconGoogleCloud' }, { name: 'DigitalOcean', mark: 'IconDigitalOcean' }, { name: 'OVHcloud', mark: 'IconOvh' }, { name: 'Zoho WorkDrive', mark: 'IconZoho' }],
  [{ name: 'Filen', mark: 'IconFilen' }, { name: 'IDrive e2', mark: 'IconIdrive' }, { name: 'Scaleway', mark: 'IconScaleway' }, { name: 'Pixeldrain', mark: 'IconPixeldrain' }],
  [{ name: 'put.io', mark: 'IconPutio' }, { name: 'OpenDrive', mark: 'IconOpendrive' }, { name: 'SugarSync', mark: 'IconSugarsync' }, { name: 'Gofile', mark: 'IconGofile' }],
  [{ name: '1Fichier', mark: 'IconFichier' }, { name: 'FileLu', mark: 'IconFilelu' }, { name: 'ShareFile', mark: 'IconCitrix' }, { name: 'Ulož.to', mark: 'IconUlozto' }],
]

async function cached(file, url) {
  const path = join(tmpdir(), `ArrowLoop-${file}`)
  if (!existsSync(path)) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${file}: fetch ${res.status}`)
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  }
  return readFileSync(path)
}

const dataUrl = (buf, type) => `data:${type};base64,${buf.toString('base64')}`
// The house typeface is licensed, so it is read from a local folder and never committed.
const fonts = process.env.HOUSE_FONTS ?? join(process.env.LOCALAPPDATA ?? tmpdir(), 'halleluja-fonts')
const breeSerif = dataUrl(readFileSync(join(fonts, 'bree-serif-regular.ttf')), 'font/ttf')
const bree = dataUrl(readFileSync(join(fonts, 'bree-light.ttf')), 'font/ttf')
// The phone's own face, for the provider tiles.
const roboto = dataUrl(await cached('Roboto.ttf', 'https://github.com/google/fonts/raw/main/ofl/roboto/Roboto%5Bwdth%2Cwght%5D.ttf'), 'font/ttf')
const logo = dataUrl(readFileSync(join(root, 'docs', 'assets', 'logo.svg')), 'image/svg+xml')

const STYLE = `
@font-face { font-family: "Bree Serif"; src: url(${breeSerif}); font-weight: 400; }
@font-face { font-family: Bree; src: url(${bree}); font-weight: 300; }
@font-face { font-family: Roboto; src: url(${roboto}); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; overflow: hidden; font: 300 16px Bree, sans-serif; background: #0c0c0b; }
.backdrop, .backdrop * { position: absolute; }
.backdrop { inset: 0; overflow: hidden; }
.wall { inset: 0; background: radial-gradient(55% 60% at 62% 35%, #26231d, #0f0e0c 72%); }
.mark { transform: rotate(-10deg); opacity: .2;
  filter: grayscale(1) brightness(.36) contrast(1.2) drop-shadow(-2px -2px 0 rgba(255,255,255,.16)) drop-shadow(12px 18px 26px rgba(0,0,0,.85)); }
.vignette { inset: 0; box-shadow: inset 0 0 200px rgba(0,0,0,.6); }
h1 { font-family: "Bree Serif", serif; font-weight: 400; color: #f4f4f4; text-wrap: balance; }
h1 em { font-style: normal; color: #FCC419; }
.sub { color: #9d9481; }
.phones { position: absolute; filter: drop-shadow(0 18px 30px rgba(0,0,0,.5)); }
`

const backdrop = (w, left, top) =>
  `<div class="backdrop"><div class="wall"></div><img class="mark" src="${logo}" style="width:${w};left:${left};top:${top}"><div class="vignette"></div></div>`

/** The phones showing `names`, side by side, as an image `h` tall centred on `x`. */
function phones(locale, names, { x, y, h }) {
  const folder = mkdtempSync(join(tmpdir(), 'phones-'))
  try {
    const file = join(folder, 'phones.png')
    execFileSync('uv', [
      'run', '--no-project', '--python', '3.13', '--with', 'bpy', '--with', 'pillow',
      '--extra-index-url', 'https://download.blender.org/pypi/',
      'python', join(root, 'scripts', 'frame_screenshots.py'), '--width', '3360',
      'phones', ...names.map((name) => join(here, 'captures', locale, `${name}.png`)), file,
    ])
    return `<img class="phones" src="${dataUrl(readFileSync(file), 'image/png')}" style="left:${x}px;top:${y}px;height:${h}px;transform:translateX(-50%)">`
  } finally {
    rmSync(folder, { recursive: true })
  }
}

// The caption of a store picture, on top of a phone or the wall.
const COPY_STYLE = `
body { width: 1080px; height: 1920px; }
.copy { position: absolute; left: 88px; right: 88px; top: 84px; display: flex; flex-direction: column; gap: 24px; }
h1 { font-size: 78px; line-height: 1.12; }
.sub { font-size: 34px; }
`

const copy = (caption, sub) => `${backdrop('78%', '-16%', '-5%')}
<div class="copy"><h1>${caption}</h1><p class="sub">${sub}</p></div>`

const screenshot = (phone, caption, sub) => `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}${COPY_STYLE}</style></head><body>
${copy(caption, sub)}
${phone}
</body></html>`

/**
 * A provider's mark as the phone draws it (`whole` and `Drawn` in
 * mobile/src/glyphs.tsx), in the dark theme. `lit` is the tile's ink and
 * colour while a finger is on it.
 */
function markSvg(name, lit) {
  const brand = BRANDS[name]
  if (!brand) {
    const color = lit ? lit.ink : '#c6c6c6'
    const parts = (g) =>
      g.parts
        .map((p) =>
          p.rect
            ? `<rect x="${p.rect[0]}" y="${p.rect[1]}" width="${p.rect[2]}" height="${p.rect[3]}" rx="${p.rect[4]}" fill="${color}"/>`
            : `<path d="${p.d}" fill="${p.fill === 'none' ? 'none' : color}" fill-rule="evenodd"${p.stroke ? ` stroke="${color}" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`,
        )
        .join('')
    const glyph = GLYPHS[name]
    return `<svg viewBox="${glyph.box}">${glyph.groups.map((g) => `<g${g.transform ? ` transform="${g.transform}"` : ''}>${parts(g)}</g>`).join('')}</svg>`
  }
  const drawing = lit && brand.lit ? brand.lit : brand
  const rest = brand.fill === null ? undefined : typeof brand.fill === 'string' ? brand.fill : brand.fill.dark
  const fill = lit && (drawing !== brand || (rest && rest !== 'none')) ? lit.ink : rest
  let body = drawing.svg.replace(/\[\[(ink|cut)\|([^\]]*)\]\]/g, (_, role, own) => (!lit ? own : role === 'ink' ? lit.ink : lit.cut))
  for (const [slot, pair] of Object.entries(brand.vars)) body = body.split(`{{${slot}}}`).join(pair.dark)
  return `<svg viewBox="${drawing.box}"${fill ? ` fill="${fill}"` : ''}>${body}</svg>`
}

/** The phone's README button for one provider, at the store picture's scale. */
function tile({ name, key, sub, mark, lit }, text) {
  const own = lit && BRANDS[mark].tile
  const look = own ? `background:${own.color};color:${own.ink}` : ''
  const second = sub ? `<small>${text[sub]}</small>` : ''
  return `<div class="tile" style="${look}">${markSvg(mark, own && { ink: own.ink, cut: own.color })}<div class="name"><b data-fit>${key ? text[key] : name}</b>${second}</div></div>`
}

const WALL_STYLE = `
.row { display: flex; gap: 23px; }
.row:nth-child(even) { margin-left: 156px; }
/* mobile/src/ui.tsx's ReadmeButton, 160 by 46.6 there, at 1.8 times. */
.tile { position: relative; flex: none; width: 288px; height: 84px; border-radius: 42px; background: #393939; color: #f4f4f4;
  box-shadow: 0 2px 4px rgba(0,0,0,.3), 0 12px 26px rgba(0,0,0,.45); }
.tile svg { position: absolute; left: 43px; top: 19.5px; width: 58px; height: 45px; }
.tile .name { position: absolute; left: 113px; right: 18px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; white-space: nowrap; }
.tile b { font: 700 25px/1.2 Roboto, sans-serif; }
.tile small { font: 400 20px/1.4 Roboto, sans-serif; }
`

const wallRows = (text) => WALL.map((row) => `<div class="row">${row.map((p) => tile(p, text)).join('')}</div>`).join('')

function wallShot(text) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}${COPY_STYLE}${WALL_STYLE}
.wallstage { position: absolute; left: 0; right: 0; top: 388px; bottom: 0; perspective: 2400px; perspective-origin: 0 30%;
  -webkit-mask-image: linear-gradient(to right, #000 72%, transparent 99%); }
.fade { position: absolute; inset: 0; -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 4%, #000 80%, transparent 99%); }
.plane { position: absolute; left: 88px; top: 46px; display: flex; flex-direction: column; gap: 23px;
  transform-origin: 0 0; transform: rotateY(-16deg) rotateX(4deg); }
</style></head><body>
${copy(text.everywhere, text.everywhereSub)}
<div class="wallstage"><div class="fade"><div class="plane">${wallRows(text)}</div></div></div>
</body></html>`
}

function featureGraphic(pair, tagline) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}
body { width: 1024px; height: 500px; }
.copy { position: absolute; left: 70px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; gap: 18px; }
.copy img { width: 84px; }
.name { font: 400 66px/1 "Bree Serif", serif; color: #f4f4f4; }
.sub { font-size: 25px; line-height: 1.35; }
</style></head><body>
${backdrop('46%', '-9%', '-4%')}
<div class="copy"><img src="${logo}"><div class="name">ArrowLoop</div><p class="sub">${tagline}</p></div>
${pair}
</body></html>`
}

/** Renders `html` at twice `width` x `height` and writes it scaled down to `file`. */
async function render(browser, html, width, height, file) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.load('400 1em "Bree Serif"'))
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())]))
  // A name too long for its tile shrinks, as the phone's adjustsFontSizeToFit does.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-fit]')) {
      const room = el.parentElement.clientWidth
      let size = parseFloat(getComputedStyle(el).fontSize)
      while (el.scrollWidth > room && size > 10) el.style.fontSize = `${--size}px`
    }
  })
  const big = await page.screenshot()
  await page.close()

  const small = await browser.newPage({ viewport: { width, height } })
  await small.setContent(`<body style="margin:0"><img src="${dataUrl(big, 'image/png')}" style="display:block;width:${width}px;height:${height}px">`)
  await small.locator('img').evaluate((img) => img.decode())
  await small.screenshot({ path: file })
  await small.close()
}

const browser = await chromium.launch()
try {
  for (const [locale, text] of Object.entries(CAPTIONS)) {
    const images = join(metadata, locale, 'images')
    await render(browser, wallShot(text), 1080, 1920, join(images, 'phoneScreenshots', '1.png'))
    for (const [i, name] of SHOTS.entries()) {
      const phone = phones(locale, [name], { x: 540, y: 388, h: 1476 })
      await render(browser, screenshot(phone, text[name], text.sub), 1080, 1920, join(images, 'phoneScreenshots', `${i + 2}.png`))
    }
    const pair = phones(locale, ['overview', 'plan'], { x: 780, y: 34, h: 432 })
    await render(browser, featureGraphic(pair, text.tagline), 1024, 500, join(images, 'featureGraphic.png'))
    console.log(`wrote ${locale}`)
  }
} finally {
  await browser.close()
}
