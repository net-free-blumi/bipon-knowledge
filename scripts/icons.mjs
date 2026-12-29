/** מייצר את כל האייקונים (אתר, אנדרואיד, גוגל פליי) מציור אחד. הרצה: node scripts/icons.mjs [תיקיית חנות] */
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const tiles = [['#4f46e5', 0, 0], ['#ec4899', 1, 0], ['#0ea5e9', 0, 1], ['#f59e0b', 1, 1], ['#10b981', 0, 2], ['#4f46e5', 1, 2]]
// טלפון שעל המסך שלו כרטיסיות צבעוניות, כמו האתר. קנבס 512, הציור במרכז
const phone = (mono) => `<g transform="translate(256 256)">
  <rect x="-94" y="-158" width="188" height="316" rx="38" fill="${mono ? 'none' : '#fff'}" ${mono ? 'stroke="#fff" stroke-width="20"' : ''}/>
  <rect x="-26" y="-142" width="52" height="10" rx="5" fill="${mono ? '#fff' : '#c7d2fe'}"/>
  ${tiles.map(([c, x, y]) => `<rect x="${x ? 6 : -70}" y="${-114 + y * 82}" width="64" height="70" rx="16" fill="${mono ? '#fff' : c}"/>`).join('')}
</g>`
const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#1e1b4b"/></linearGradient></defs><rect width="512" height="512" fill="url(#g)"/>`
const scaled = (s, inner) => `<g transform="translate(256 256) scale(${s}) translate(-256 -256)">${inner}</g>`
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">${inner}</svg>`
const art = {
  square: svg(bg + scaled(1.12, phone())),
  rounded: svg(`<clipPath id="c"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#c)">${bg}${scaled(1.12, phone())}</g>`),
  maskable: svg(bg + scaled(0.9, phone())),
  background: svg(bg),
  foreground: svg(scaled(0.8, phone())),
  mono: svg(scaled(0.8, phone(true))),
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
  await shot('rounded', 120 * k, `${res}/drawable-${d}/splash.png`)
}
if (process.argv[2]) await shot('square', 512, `${process.argv[2]}/icon-512.png`)
await browser.close()
