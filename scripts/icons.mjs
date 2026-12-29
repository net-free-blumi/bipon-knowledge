/** מייצר את כל האייקונים (אתר, אנדרואיד, גוגל פליי) מציור אחד. הרצה: node scripts/icons.mjs [תיקיית חנות] */
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { logo, LOGO_BOX } from './logo.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

// ספר פתוח וזוהר, והלוגו של ביפון עולה מתוכו. קנבס 512, הציור במרכז
const at = (x, y, w, o) => `<g transform="translate(${x} ${y}) scale(${w / LOGO_BOX.w}) translate(${-LOGO_BOX.x} ${-LOGO_BOX.y})">${logo(o)}</g>`
const half = (y0, y1, lift) => `M256 ${y0}C214 ${y0 - lift} 148 ${y0 - lift - 6} 84 ${y0 - lift + 8}V${y1 - lift + 8}C148 ${y1 - lift - 6} 214 ${y1 - lift} 256 ${y1}Z`
const both = (d, l, r) => `<path d="${d}" fill="${l}"/><path d="${d}" fill="${r}" transform="matrix(-1 0 0 1 512 0)"/>`
const book = `<defs>
  <linearGradient id="pl" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".72" stop-color="#e3f4f8"/><stop offset="1" stop-color="#8cc3d6"/></linearGradient>
  <linearGradient id="cv" x1="0" x2="1"><stop offset="0" stop-color="#2fb3bf"/><stop offset="1" stop-color="#14707f"/></linearGradient>
  <linearGradient id="or" x1="0" x2="1"><stop offset="0" stop-color="#ffb04d"/><stop offset="1" stop-color="#f5760f"/></linearGradient></defs>
  ${both(half(392, 444, 30), 'url(#cv)', 'url(#cv)')}
  ${both(half(382, 428, 31), 'url(#or)', 'url(#or)')}
  ${both(half(372, 418, 32), 'url(#pl)', 'url(#pl)')}
  ${[0, 1].map((i) => `<g fill="none" stroke="#5aa9bd" stroke-opacity=".6" stroke-width="5" stroke-linecap="round" ${i ? 'transform="matrix(-1 0 0 1 512 0)"' : ''}><path d="M108 358C150 351 196 355 232 371"/><path d="M108 373C150 366 196 370 232 386"/></g>`).join('')}`
const front = `<radialGradient id="gl"><stop offset="0" stop-color="#5fe3ee" stop-opacity=".55"/><stop offset="1" stop-color="#5fe3ee" stop-opacity="0"/></radialGradient>
  <ellipse cx="256" cy="345" rx="200" ry="88" fill="url(#gl)"/>${book}
  <g style="filter:drop-shadow(0 5px 7px rgba(3,10,35,.55))">${at(88, 92, 336)}</g>`
const monoArt = `${both(half(378, 424, 32), '#fff', '#fff')}${at(88, 92, 336, { white: '#fff', teal: '#fff', orange: '#fff' })}`
// גלי הצבע מהשעון של ביפון
const wave = (d, w, c, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round"/>`
const flow = (dy) => (d) => d.replace(/(-?\d+) (-?\d+)/g, (_, x, y) => `${x} ${+y + dy}`)
const top = 'M-220 190C-150 190 -100 160 -60 118C40 20 100 118 180 34S300 -60 480 -230', low = 'M740 250C680 250 620 290 552 336C470 380 470 470 380 470S250 560 180 580S60 680 -20 700'
const ribbons = (d, k) => [[0, 60, '#0e5f9a', .75], [k * 12, 34, '#1f9fc4', .8], [k * 22, 13, '#dff4fa', .85], [k * 36, 9, '#ff8a1f', .95], [k * 47, 2.5, '#f6cf8a', .9], [k * -36, 2.5, '#f6cf8a', .7]].map(([dy, w, c, o]) => wave(flow(dy)(d), w, c, o)).join('')
const bg = `<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="256" cy="230" r="410"><stop offset="0" stop-color="#17408a"/><stop offset=".55" stop-color="#0c2358"/><stop offset="1" stop-color="#060f2e"/></radialGradient></defs><rect x="-200" y="-200" width="912" height="912" fill="url(#g)"/>${ribbons(top, -1)}${ribbons(low, 1)}`
const scaled = (s, inner) => `<g transform="translate(256 256) scale(${s}) translate(-256 -256)">${inner}</g>`
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">${inner}</svg>`
const inset = (inner) => scaled(0.667, inner) // באנדרואיד רואים רק את 72 מתוך 108 היחידות שבאמצע
const art = {
  square: svg(bg + front),
  rounded: svg(`<clipPath id="c"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#c)">${bg}${front}</g>`),
  maskable: svg(bg + scaled(0.84, front)),
  background: svg(inset(bg)),
  foreground: svg(inset(scaled(0.96, front))),
  mono: svg(inset(scaled(0.96, monoArt))),
}
const browser = await chromium.launch()
const page = await browser.newPage()
const shot = async (name, size, path) => {
  mkdirSync(path.replace(/\/[^/]+$/, ''), { recursive: true })
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<body style="margin:0;background:transparent">${art[name]}</body>`)
  await page.screenshot({ path, omitBackground: true })
}
await shot('rounded', 192, 'public/icons/icon-192.png')
await shot('rounded', 512, 'public/icons/icon-512.png')
await shot('maskable', 512, 'public/icons/maskable-512.png')
const res = 'android/app/src/main/res'
for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  await shot('rounded', 48 * k, `${res}/mipmap-${d}/ic_launcher.png`)
  await shot('background', 108 * k, `${res}/mipmap-${d}/ic_launcher_background.png`)
  await shot('foreground', 108 * k, `${res}/mipmap-${d}/ic_launcher_foreground.png`)
  await shot('mono', 108 * k, `${res}/mipmap-${d}/ic_launcher_monochrome.png`)
}
if (process.argv[2]) {
  await shot('square', 512, `${process.argv[2]}/icon-512.png`)
  const font = readFileSync('node_modules/@fontsource/heebo/files/heebo-hebrew-800-normal.woff2').toString('base64')
  await page.setViewportSize({ width: 1024, height: 500 })
  await page.setContent(`<style>@font-face{font-family:F;src:url(data:font/woff2;base64,${font})}body{margin:0;background:#0c2358;color:#fff;font-family:F;direction:rtl;overflow:hidden}
    svg{position:absolute;inset:0}div{position:absolute;right:70px;top:158px;width:440px}h1{font-size:66px;line-height:1.1;margin:0 0 18px}p{font-size:29px;margin:0;color:#d5ecf5}</style>
    <svg viewBox="0 0 1024 500" width="1024" height="500"><g transform="translate(0 -262) scale(2)">${bg.split('</defs>')[0]}</defs><rect width="512" height="512" fill="url(#g)"/></g><g transform="matrix(-1 0 0 1 1024 0)">${ribbons(top, -1)}</g><g transform="translate(512 -12)">${ribbons(low, 1)}</g><g transform="translate(20 -6)">${front}</g></svg>
    <div><h1>מאגר הידע ביפון</h1><p>כל המידע של העבודה במקום אחד</p></div>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `${process.argv[2]}/feature-1024x500.png` })
}
await browser.close()
