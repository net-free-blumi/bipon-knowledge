/**
 * ייצוא מקצועי של המאגר:
 *  – Excel מעוצב (RTL, כותרות קפואות, סינון, קישורים לכל כרטיסייה)
 *  – מסמך מלא (HTML) עם שער, תוכן עניינים והיררכיה – להדפסה/PDF ולפתיחה ב-Word
 *  – JSON מלא לגיבוי (data.ts → exportAll)
 */
import { callNative, isNative, saveNative } from './native'
import type { Block, KNode, Tag } from './types'
import { childrenOf, pathTo, type NodeMap } from './tree'
import { embedImages, isImageRef } from './images'
import { htmlToText, sanitize, youtubeEmbed } from './util'

const TYPE_LABEL: Record<Block['type'], string> = {
  text: 'טקסט', copy: 'טקסט להעתקה', code: 'קוד', select: 'טקסט לבחירה', link: 'קישור', image: 'תמונה',
  video: 'סרטון', table: 'טבלה', note: 'הערה', heading: 'כותרת', info: 'מידע', codes: 'רשימת קודים', phones: 'טלפונים', guide: 'מדריך',
}

export interface ExportItem { node: KNode; depth: number; path: KNode[] }

/** כל הכרטיסיות בסדר עץ (כמו תוכן עניינים) */
export function flattenTree(map: NodeMap, rootId: string | null): ExportItem[] {
  const out: ExportItem[] = []
  const walk = (pid: string | null, depth: number) => {
    for (const n of childrenOf(map, pid)) {
      out.push({ node: n, depth, path: pathTo(map, n.id) })
      walk(n.id, depth + 1)
    }
  }
  if (rootId) {
    const r = map.get(rootId)
    if (r) { out.push({ node: r, depth: 0, path: pathTo(map, r.id) }); walk(r.id, 1) }
  } else walk(null, 0)
  return out
}

export const blockPlain = (b: Block) => [blockPlainMain(b), ...(b.rows ?? []).map((r) => (r.label ? `${r.label}: ${r.value}` : r.value))].filter(Boolean).join('\n')

const blockPlainMain = (b: Block) => b.type === 'guide'
  ? (b.steps ?? []).map((s, i) => [`${b.numbered === false ? '' : `${i + 1}. `}${s.title}`, htmlToText(s.text), ...s.images.map((im) => im.caption)].filter(Boolean).join('\n')).join('\n')
  : b.type === 'codes' || b.type === 'phones'
  ? [b.content, ...(b.items ?? []).map((i) => `${i.title}: ${i.code}${i.note ? ` – ${i.note}` : ''}`)].filter(Boolean).join('\n')
  :   ['code', 'copy', 'heading', 'select', 'link', 'image', 'video'].includes(b.type) ? b.content : htmlToText(b.content)

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const stamp = () => new Date().toLocaleString('he-IL', { dateStyle: 'long', timeStyle: 'short' })
export const fileDate = () => new Date().toISOString().slice(0, 10)

export function download(name: string, data: BlobPart, type: string) {
  const blob = new Blob([data], { type })
  if (isNative) { void saveNative(name, blob); return }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

/* ------------------------------- Excel ------------------------------- */

export async function exportExcel(map: NodeMap, tags: Map<string, Tag>, rootId: string | null, title: string) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'מאגר הידע'
  wb.created = new Date()
  const origin = window.location.origin
  const items = flattenTree(map, rootId)

  const head = (ws: import('exceljs').Worksheet) => {
    const r = ws.getRow(1)
    r.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
    r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }
    r.alignment = { vertical: 'middle', horizontal: 'right' }
    r.height = 24
    ws.views = [{ rightToLeft: true, state: 'frozen', ySplit: 1 }]
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } }
    ws.eachRow((row, i) => {
      if (i === 1) return
      row.alignment = { vertical: 'top', wrapText: true, horizontal: 'right' }
      if (i % 2 === 0) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5FB' } }
    })
  }
  const link = (n: KNode) => ({ text: 'פתיחה', hyperlink: `${origin}/n/${n.id}` })

  // גיליון 1 – כרטיסיות
  const s1 = wb.addWorksheet('כרטיסיות')
  s1.columns = [
    { header: 'נתיב מלא', key: 'path', width: 46 },
    { header: 'שם', key: 'title', width: 30 },
    { header: 'רמה', key: 'depth', width: 7 },
    { header: 'אייקון', key: 'icon', width: 8 },
    { header: 'תגיות', key: 'tags', width: 26 },
    { header: 'תתי-כרטיסיות', key: 'kids', width: 13 },
    { header: 'פריטי תוכן', key: 'blocks', width: 11 },
    { header: 'נעוץ', key: 'pinned', width: 7 },
    { header: 'עודכן', key: 'updated', width: 18 },
    { header: 'עודכן ע״י', key: 'by', width: 28 },
    { header: 'קישור', key: 'link', width: 10 },
  ]
  for (const { node: n, depth, path } of items) {
    const row = s1.addRow({
      path: path.map((p) => p.title).join(' › '), title: n.title, depth: depth + 1, icon: n.icon,
      tags: n.tags.map((t) => `#${tags.get(t)?.name ?? t}`).join(' '), kids: childrenOf(map, n.id).length,
      blocks: n.blocks.length, pinned: n.pinned ? '✓' : '', updated: new Date(n.updatedAt), by: n.updatedBy, link: link(n),
    })
    row.getCell('title').font = { bold: depth === 0, size: depth === 0 ? 12 : 11 }
    row.getCell('updated').numFmt = 'dd/mm/yyyy hh:mm'
    row.getCell('link').font = { color: { argb: 'FF2563EB' }, underline: true }
  }
  head(s1)

  // גיליון 2 – כל התוכן
  const s2 = wb.addWorksheet('תוכן מלא')
  s2.columns = [
    { header: 'נתיב', key: 'path', width: 46 },
    { header: 'סוג', key: 'type', width: 14 },
    { header: 'תוכן', key: 'content', width: 80 },
    { header: 'כתובת', key: 'url', width: 34 },
    { header: 'תגיות', key: 'tags', width: 24 },
    { header: 'קישור', key: 'link', width: 10 },
  ]
  for (const { node: n, path } of items) {
    for (const b of n.blocks) {
      const row = s2.addRow({
        path: path.map((p) => p.title).join(' › '), type: TYPE_LABEL[b.type], content: blockPlain(b), url: isImageRef(b.url) ? '' : b.url ?? '',
        tags: b.tags.map((t) => `#${tags.get(t)?.name ?? t}`).join(' '), link: link(n),
      })
      if (b.type === 'code') row.getCell('content').font = { name: 'Consolas', size: 12, bold: true }
      if (b.type === 'note') row.getCell('type').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }
      row.getCell('link').font = { color: { argb: 'FF2563EB' }, underline: true }
    }
  }
  head(s2)

  // גיליון 3 – קודים (שליפה מהירה)
  const s3 = wb.addWorksheet('קודים')
  s3.columns = [
    { header: 'קוד', key: 'code', width: 30 },
    { header: 'הסבר / הערה צמודה', key: 'note', width: 60 },
    { header: 'נתיב', key: 'path', width: 46 },
  ]
  for (const { node: n, path } of items) {
    n.blocks.forEach((b, i) => {
      if (b.type === 'codes' || b.type === 'phones') {
        for (const it of b.items ?? []) {
          const row = s3.addRow({ code: it.code, note: [it.title, it.note].filter(Boolean).join(' – '), path: path.map((p) => p.title).join(' › ') })
          row.getCell('code').font = { name: 'Consolas', size: 12, bold: true }
          row.getCell('code').alignment = { horizontal: 'left', readingOrder: 'ltr' }
        }
        return
      }
      if (b.type !== 'code' && b.type !== 'copy') return
      const next = n.blocks[i + 1]
      const note = next && ['note', 'text', 'info'].includes(next.type) ? blockPlain(next) : ''
      const row = s3.addRow({ code: b.content, note, path: path.map((p) => p.title).join(' › ') })
      row.getCell('code').font = { name: 'Consolas', size: 12, bold: true }
      row.getCell('code').alignment = { horizontal: 'left', readingOrder: 'ltr' }
    })
  }
  head(s3)

  // גיליון 4 – תגיות
  const s4 = wb.addWorksheet('תגיות')
  s4.columns = [{ header: 'תגית', key: 'name', width: 24 }, { header: 'מספר פריטים', key: 'count', width: 14 }]
  const counts = new Map<string, number>()
  for (const { node: n } of items) for (const t of new Set([...n.tags, ...n.blocks.flatMap((b) => b.tags)])) counts.set(t, (counts.get(t) || 0) + 1)
  for (const [t, c] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const row = s4.addRow({ name: `#${tags.get(t)?.name ?? t}`, count: c })
    const color = tags.get(t)?.color?.replace('#', '')
    if (color) row.getCell('name').font = { bold: true, color: { argb: `FF${color.toUpperCase()}` } }
  }
  head(s4)

  const buf = await wb.xlsx.writeBuffer()
  download(`${title}-${fileDate()}.xlsx`, buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  return items.length
}

/* ------------------------- מסמך מלא (PDF / Word) ------------------------- */

function blockHtml(b: Block): string {
  const tagLine = b.tags.length ? `<div class="tags">${b.tags.map((t) => `<span>#${esc(t)}</span>`).join(' ')}</div>` : ''
  let body = ''
  switch (b.type) {
    case 'code': body = `<pre class="code" dir="ltr">${esc(b.content)}</pre>`; break
    case 'phones':
    case 'codes': body = `${b.content ? `<div class="bh">${esc(b.content)}</div>` : ''}<table class="codes">${(b.items ?? []).map((i) => `<tr><td class="ct">${esc(i.title)}${i.note ? `<div class="cn">${esc(i.note)}</div>` : ''}</td><td><pre class="code" dir="ltr">${esc(i.code)}</pre></td></tr>`).join('')}</table>`; break
    case 'copy':
    case 'select': body = `<div class="plain">${esc(b.content).replace(/\n/g, '<br>')}</div>`; break
    case 'heading': body = `<div class="bh">${esc(b.content)}</div>`; break
    case 'link': body = `<div>🔗 <a href="${esc(b.url ?? '')}">${esc(b.content || b.url || '')}</a><div class="url" dir="ltr">${esc(b.url ?? '')}</div></div>`; break
    case 'image': body = `<figure><img src="${esc(b.url ?? '')}" alt="">${b.content ? `<figcaption>${esc(b.content)}</figcaption>` : ''}</figure>`; break
    case 'guide': body = (b.steps ?? []).map((s, i) => {
      const align = s.align ?? b.style?.align
      const text = s.text ? `<div class="rich">${sanitize(s.text)}</div>` : ''
      const imgs = s.images.map((im) => `<figure style="text-align:${s.imgAlign ?? b.style?.align ?? 'center'}"><img src="${esc(im.url)}" alt="">${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}</figure>`).join('')
      const before = s.imgPos === 'top' || s.imgPos === 'right'
      return `<div class="step"${align ? ` style="text-align:${align}"` : ''}><div class="bh">${b.numbered === false ? '' : `${i + 1}. `}${esc(s.title)}</div>${before ? imgs + text : text + imgs}</div>`
    }).join(''); break
    case 'video': body = `<div>🎬 סרטון: <a href="${esc(b.url ?? '')}">${esc(b.content || b.url || '')}</a>${b.url && youtubeEmbed(b.url) ? ' (YouTube)' : ''}<div class="url" dir="ltr">${esc(b.url ?? '')}</div></div>`; break
    default: body = `<div class="rich">${sanitize(b.content)}</div>`
  }
  return `<div class="blk ${b.type}"${b.style?.align ? ` style="text-align:${b.style.align}"` : ''}><div class="bt">${TYPE_LABEL[b.type]}</div>${b.title ? `<div class="bh">${esc(b.title)}</div>` : ''}${body}${tagLine}</div>`
}

export function buildDocumentHtml(map: NodeMap, tags: Map<string, Tag>, rootId: string | null, title: string, forWord = false): string {
  const items = flattenTree(map, rootId)
  const blocksCount = items.reduce((s, i) => s + i.node.blocks.length, 0)
  const toc = items.map(({ node: n, depth }) =>
    `<div class="toc-i" style="padding-right:${depth * 18}px"><a href="#n-${n.id}">${esc(n.icon)} ${esc(n.title)}</a></div>`).join('')
  const sections = items.map(({ node: n, depth, path }) => {
    const h = Math.min(depth + 1, 6)
    const crumbs = path.slice(0, -1).map((p) => esc(p.title)).join(' › ')
    const t = n.tags.length ? `<div class="tags">${n.tags.map((x) => `<span>#${esc(tags.get(x)?.name ?? x)}</span>`).join(' ')}</div>` : ''
    return `<section id="n-${n.id}" class="sec d${Math.min(depth, 3)}">
      ${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}
      <h${h}>${esc(n.icon)} ${esc(n.title)}</h${h}>${t}
      ${n.blocks.map(blockHtml).join('')}
    </section>`
  }).join('')

  const css = `
  body{font-family:Rubik,Heebo,Arial,sans-serif;direction:rtl;color:#111827;line-height:1.6;margin:0}
  .doc{max-width:900px;margin:0 auto;padding:24px}
  .cover{text-align:center;padding:80px 0 60px;border-bottom:3px solid #4f46e5;margin-bottom:28px}
  .cover h1{font-size:34px;margin:10px 0;color:#312e81}.cover .meta{color:#6b7280}
  .toc{margin-bottom:32px}.toc h2{color:#312e81}.toc-i{padding:2px 0}.toc a{color:#1f2937;text-decoration:none}
  .sec{margin:0 0 18px}.sec.d0{border-top:2px solid #e5e7eb;padding-top:18px;margin-top:28px}
  h1,h2,h3,h4,h5,h6{margin:6px 0;color:#1e1b4b}h1{font-size:26px}h2{font-size:22px}h3{font-size:19px}h4,h5,h6{font-size:17px}
  .crumbs{font-size:12px;color:#6b7280}
  .tags span{display:inline-block;font-size:11px;background:#eef2ff;color:#4338ca;border-radius:10px;padding:1px 8px;margin:2px 0 2px 4px}
  .blk{border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;margin:8px 0;page-break-inside:avoid}
  .blk .bt{font-size:10px;color:#9ca3af;margin-bottom:2px}
  .blk.note{background:#fffbeb;border-color:#fcd34d}.blk.info{background:#f0f9ff;border-color:#7dd3fc}
  .code{background:#0f172a;color:#6ee7b7;font-family:Consolas,monospace;font-size:16px;padding:8px 10px;border-radius:6px;margin:0;text-align:left;white-space:pre-wrap;word-break:break-all}
  .bh{font-size:18px;font-weight:700}.codes{width:100%;border-collapse:collapse}.codes td{border-bottom:1px solid #e5e7eb;padding:6px;vertical-align:top}.codes .ct{font-weight:600;width:45%}.codes .cn{font-weight:400;font-size:13px;color:#4b5563}.url{font-size:11px;color:#6b7280;word-break:break-all}
  .rich table{border-collapse:collapse;width:100%}.rich td,.rich th{border:1px solid #d1d5db;padding:4px 6px}
  .rich blockquote{border-right:4px solid #f59e0b;background:#fffbeb;margin:4px 0;padding:4px 10px}
  .blk.guide{page-break-inside:auto}.step{page-break-inside:avoid;margin:0 0 14px}
  .rich img[data-align=right]{display:block;margin:0 0 0 auto}.rich img[data-align=center]{display:block;margin:0 auto}.rich img[data-align=left]{display:block;margin:0 auto 0 0}
  img{max-width:100%;max-height:420px}figure{margin:0}figcaption{font-size:12px;color:#6b7280}
  .foot{margin-top:40px;font-size:11px;color:#9ca3af;text-align:center}
  @media print{.doc{padding:0}.toc{page-break-after:always}.sec.d0{page-break-before:always;border:none}a{color:inherit;text-decoration:none}}`

  const inner = `<div class="doc">
    <div class="cover"><div style="font-size:56px">📱</div><h1>${esc(title)}</h1>
      <div class="meta">הופק ב-${stamp()} · ${items.length} כרטיסיות · ${blocksCount} פריטי תוכן</div></div>
    <div class="toc"><h2>תוכן עניינים</h2>${toc}</div>
    ${sections}
    <div class="foot">מאגר הידע · מסמך פנימי · ${stamp()}</div></div>`

  return `<!DOCTYPE html><html lang="he" dir="rtl"${forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${inner}</body></html>`
}

export async function exportWord(map: NodeMap, tags: Map<string, Tag>, rootId: string | null, title: string) {
  const html = await embedImages(buildDocumentHtml(map, tags, rootId, title, true))
  download(`${title}-${fileDate()}.doc`, '\ufeff' + html, 'application/msword')
}

/** פותח את המסמך בחלון חדש ומפעיל הדפסה (שם בוחרים "שמירה כ-PDF") */
export async function exportPdf(map: NodeMap, tags: Map<string, Tag>, rootId: string | null, title: string): Promise<boolean> {
  if (isNative) {
    await callNative('print', { title, html: await embedImages(buildDocumentHtml(map, tags, rootId, title)) })
    return true
  }
  // פותחים לפני שממתינים לתמונות, אחרת הדפדפן חוסם את החלון
  const w = window.open('', '_blank')
  if (!w) return false
  const html = await embedImages(buildDocumentHtml(map, tags, rootId, title))
  w.document.open()
  w.document.write(html)
  w.document.close()
  w.onload = () => window.setTimeout(() => w.print(), 300)
  window.setTimeout(() => { try { w.print() } catch { /* */ } }, 1500)
  return true
}
