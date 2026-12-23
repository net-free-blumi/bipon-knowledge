/** הצגת בלוק תוכן בודד, כולל התנהגות לחיצה עצמאית (העתקה / פתיחה / כלום) */
import { useState } from 'react'
import { ChevronDown, Copy, ExternalLink, Phone, Eye, EyeOff, Info, StickyNote, Pencil, Trash2 } from 'lucide-react'
import type { Block, CodeItem } from '../lib/types'
import { copyText, htmlToText, isSafeUrl, youtubeEmbed } from '../lib/util'
import { useStore } from '../state/store'
import { TagChip } from './ui'
import { useNavigate } from 'react-router-dom'
import { frameStyle } from '../lib/blocks'
import { isImageRef } from '../lib/images'
import { ImageAdd, Img, RichHtml } from './Img'
import Guide, { type BlockPatch } from './Guide'
import { InlineRich, InlineText } from './Inline'
import { Surface, useBackdrop } from './surface'
import { ROOMY, legible, textOn } from '../lib/contrast'
import { uid } from '../lib/util'
import { telHref } from '../lib/phone'
import { PhoneText } from './Phone'

export const BLOCK_LABELS: Record<Block['type'], string> = {
  guide: 'מדריך עם שלבים ותמונות',
  text: 'טקסט רגיל',
  copy: 'טקסט להעתקה בלחיצה',
  code: 'קוד להעתקה',
  select: 'טקסט לבחירה ידנית',
  link: 'קישור',
  image: 'תמונה',
  video: 'סרטון',
  table: 'טבלה',
  note: 'הערה',
  heading: 'כותרת',
  info: 'בלוק מידע',
  codes: 'רשימת קודים',
  phones: 'טלפונים',
}
export const BLOCK_ICONS: Record<Block['type'], string> = {
  guide: '📖', text: '📝', copy: '📋', code: '💻', select: '🖱️', link: '🔗', image: '🖼️', video: '🎬', table: '📊', note: '📌', heading: '🔠', info: 'ℹ️', codes: '🧾', phones: '📞',
}

/** האם להציג כפתור העתקה גלוי בפריט */
export const hasCopyBtn = (b: Block) => b.showCopy ?? (b.type === 'copy' || b.type === 'code' || b.onClick === 'copy')

function plain(b: Block) {
  return ['code', 'copy', 'heading', 'select'].includes(b.type) ? b.content : htmlToText(b.content)
}


/** צבעי הפריט אחרי בדיקת קריאות, והרקע שעליו יושב התוכן שלו */
function useBlockStyle(b: Block, closed = false) {
  const { theme } = useStore()
  const card = useBackdrop()
  const st = b.style || {}
  const base = b.type === 'code' && !closed ? '#0f172a' : card
  const wrapStyle: React.CSSProperties & Record<`--${string}`, string> = {
    ...frameStyle(b.style), color: textOn(st.color, st.bg, base),
    ...(st.bg ? { '--primary-text': legible(theme.primary, st.bg) } : {}),
  }
  return { wrapStyle, surface: st.bg || base, itemColor: st.color ? legible(st.color, card, ROOMY) : undefined, own: st.bg || st.color ? '' : undefined }
}

export type ItemAction = (kind: 'edit' | 'add' | 'dup' | 'del', itemId?: string) => void

/** onPatch – עריכה חיה במקום (מנהל במצב עריכה): כל שינוי נשמר מיד */
export default function BlockView(props: { block: Block; highlight?: boolean; onItemAction?: ItemAction; onPatch?: (p: BlockPatch) => void }) {
  const { block: b, highlight, onPatch } = props
  const [open, setOpen] = useState(false)
  const { wrapStyle } = useBlockStyle(b, true)
  if (!b.collapsed || onPatch) return <OpenBlock {...props} />
  // פריט סגור: רק כותרת, והתוכן נפתח מתחתיה. תוצאת חיפוש שמובילה אליו פותחת אותו
  const shown = open || !!highlight
  const name = b.title || (b.type === 'codes' || b.type === 'phones' ? b.content : plain(b).trim().split('\n')[0].slice(0, 60)) || BLOCK_LABELS[b.type]
  return (
    <div className="min-w-0 self-start">
      <button type="button" aria-expanded={shown} onClick={(e) => { e.stopPropagation(); setOpen(!shown) }}
        className={`w-full flex items-center gap-2 p-4 font-bold bg-black/[.04] dark:bg-white/[.06] border border-black/10 dark:border-white/10 rounded-xl ${shown ? 'mb-2' : ''}`} style={{ ...wrapStyle, textAlign: undefined }}>
        <span className="flex-1 min-w-0 break-words" style={{ textAlign: b.style?.align ?? 'start' }} dir="auto">{BLOCK_ICONS[b.type]} {name}</span>
        <ChevronDown size={20} className={`shrink-0 transition-transform ${shown ? 'rotate-180' : ''}`} />
      </button>
      {shown && <OpenBlock {...props} />}
    </div>
  )
}

function OpenBlock({ block, highlight, onItemAction, onPatch }: { block: Block; highlight?: boolean; onItemAction?: ItemAction; onPatch?: (p: BlockPatch) => void }) {
  const { toast } = useStore()
  const nav = useNavigate()
  const b = block
  const st = b.style || {}
  const doCopy = async () => {
    const ok = await copyText(b.type === 'link' ? b.url || '' : plain(b))
    toast(ok ? 'הועתק בהצלחה ✓' : 'ההעתקה נכשלה', ok ? 'ok' : 'err')
  }
  const onClick = () => {
    if (b.onClick === 'copy') void doCopy()
    else if (b.onClick === 'open' && isSafeUrl(b.url)) window.open(b.url, '_blank', 'noopener')
  }
  // בקישור – רק הקישור עצמו פותח את האתר, לא כל הריבוע
  const E = !!onPatch
  const clickable = !E && (b.onClick === 'copy' || (b.onClick === 'open' && isSafeUrl(b.url) && b.type !== 'link' && !isImageRef(b.url)))
  const { wrapStyle, surface, own } = useBlockStyle(b)

  if (b.type === 'codes') return <CodesView block={b} highlight={highlight} onItemAction={onItemAction} onPatch={onPatch} />
  if (b.type === 'phones') return <PhonesView block={b} highlight={highlight} onItemAction={onItemAction} onPatch={onPatch} />

  let inner: React.ReactNode
  if (E) inner = <EditInner b={b} onPatch={onPatch!} />
  else switch (b.type) {
    case 'code':
      inner = (
        <pre dir="ltr" className="font-mono text-lg sm:text-xl tracking-wide text-left whitespace-pre-wrap break-all" style={{ textAlign: st.align }}>{b.content}</pre>
      )
      break
    case 'copy':
      inner = <div dir={st.dir || 'auto'} className="text-base font-medium whitespace-pre-wrap break-words"><PhoneText text={b.content} /></div>
      break
    case 'select':
      inner = <div dir={st.dir || 'auto'} className="whitespace-pre-wrap break-words select-text cursor-text"><PhoneText text={b.content} /></div>
      break
    case 'heading':
      inner = <h2 dir={st.dir || 'auto'} className="text-xl sm:text-2xl font-bold break-words"><PhoneText text={b.content} /></h2>
      break
    case 'link': {
      const ok = isSafeUrl(b.url)
      const lines = (b.content || '').trim().split('\n')
      // אם אין שם לקישור, או שהשם הוא בעצמו כתובת ארוכה – מציגים רק את שם האתר (למשל drive.google.com)
      const raw = lines[0].trim()
      const label = !raw || /^(https?:\/\/|www\.)/i.test(raw) ? (b.url ? siteOf(b.url) : raw) : raw
      // שורה שהיא בדיוק הכתובת של הקישור – כבר מוצגת בשורת "קישור", לא מציגים פעמיים
      const notes = lines.slice(1).filter((l) => l.trim() !== (b.url || '').trim()).join('\n').trim()
      inner = (
        <>
          {ok ? (
            <a href={b.url} target="_blank" rel="noopener noreferrer" onClick={(e) => { e.stopPropagation(); if (b.onClick === 'copy') e.preventDefault() }}
              className={`inline-flex max-w-full items-start gap-2 font-semibold underline underline-offset-4 break-words whitespace-pre-wrap ${st.color ? '' : 'text-primary'}`} style={st.color ? { color: 'inherit' } : undefined}
              dir="auto">
              <ExternalLink size={17} className="shrink-0 mt-1" /><span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
            </a>
          ) : <span className="opacity-75 whitespace-pre-wrap">{b.url ? 'קישור לא תקין' : label}</span>}
          {notes && <div dir="auto" className="mt-1.5 text-sm opacity-80 whitespace-pre-wrap break-words"><PhoneText text={notes} /></div>}
          {ok && (
            <div className="mt-2 space-y-1.5">
              <InfoRow label={b.labels?.url || 'קישור'} value={b.url!} shown={hostOf(b.url!)} copyLabel={b.labels?.url || 'הקישור'} ltr />
            </div>
          )}
          {(b.username || b.password) && <LoginRows username={b.username} password={b.password} labels={b.labels} />}
        </>
      )
      break
    }
    case 'image':
      inner = isSafeUrl(b.url) ? (
        <figure style={{ textAlign: st.align ?? 'center' }}>
          <Img url={b.url!} alt={b.content} zoomable={!clickable} className="inline-block max-w-full max-h-[70vh] rounded-lg" />
          {b.content && <figcaption dir="auto" className="text-sm opacity-80 mt-1">{b.content}</figcaption>}
        </figure>
      ) : <span className="opacity-75">אין תמונה</span>
      break
    case 'video': {
      const yt = b.url ? youtubeEmbed(b.url) : null
      inner = yt ? (
        <div className="aspect-video"><iframe src={yt} className="w-full h-full rounded-lg" loading="lazy" allowFullScreen title={b.content || 'video'} /></div>
      ) : isSafeUrl(b.url) ? (
        <video src={b.url} controls preload="metadata" className="w-full rounded-lg" />
      ) : <span className="opacity-75">אין סרטון</span>
      break
    }
    case 'note':
      inner = (
        <div className="flex gap-2"><StickyNote size={18} className="shrink-0 mt-1 tint text-amber-600 dark:text-amber-400" />
          <RichHtml className="flex-1 min-w-0" dir={st.dir} html={b.content} zoomable={!clickable} /></div>
      )
      break
    case 'info':
      inner = (
        <div className="flex gap-2"><Info size={18} className="shrink-0 mt-1 tint text-sky-600 dark:text-sky-400" />
          <RichHtml className="flex-1 min-w-0" dir={st.dir} html={b.content} zoomable={!clickable} /></div>
      )
      break
    case 'guide':
      inner = <Guide block={b} />
      break
    default:
      inner = <RichHtml dir={st.dir} html={b.content} zoomable={!clickable} />
  }

  const box =
    b.type === 'note' ? 'bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/30'
      : b.type === 'info' ? 'bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-400/30'
        : b.type === 'code' ? 'bg-slate-900 text-emerald-300 border border-slate-700'
          : b.type === 'copy' ? 'bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-400/30'
            : 'bg-black/[.02] dark:bg-white/[.03] border border-[var(--line-strong)]'

  return (
    <Surface.Provider value={surface}>
    <div id={`b-${b.id}`} data-own-color={own} className={`group relative h-full min-w-0 overflow-hidden [overflow-wrap:anywhere] rounded-xl p-3.5 sm:p-5 ${box} ${clickable ? 'cursor-pointer active:scale-[.99] transition' : ''} ${highlight ? 'hl-flash' : ''}`}
      style={wrapStyle} onClick={clickable ? onClick : undefined} role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined}
      onKeyDown={(e) => clickable && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())}>
      {E ? <InlineText value={b.title || ''} placeholder="+ כותרת (לא חובה)" className="font-bold mb-1.5" onSave={(title) => onPatch!({ title: title.trim() || undefined })} />
        : b.title && <div className="font-bold mb-1.5 break-words" dir="auto">{b.title}</div>}
      {inner}
      {!E && hasCopyBtn(b) && !['link', 'image', 'video', 'codes', 'phones'].includes(b.type) && plain(b).trim() && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={(e) => { e.stopPropagation(); void doCopy() }} title="העתקת התוכן"
            className="chip-btn"><Copy size={13} />העתקה</button>
        </div>
      )}
      {E ? <RowsEdit b={b} onPatch={onPatch!} /> : b.rows?.some((r) => r.value.trim()) && (
        <div className="mt-2 space-y-1.5">
          {b.rows.filter((r) => r.value.trim()).map((r) => (
            <InfoRow key={r.id} label={r.label} value={r.value} shown={r.value} copyLabel={r.copy ? (r.label || 'הטקסט') : undefined} />
          ))}
        </div>
      )}
      {b.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2" onClick={(e) => e.stopPropagation()}>
          {b.tags.map((t) => <TagChip key={t} tag={t} onClick={() => nav(`/tags/${encodeURIComponent(t)}`)} />)}
        </div>
      )}
    </div>
    </Surface.Provider>
  )
}

/** רשימת קודים: כל שורה עם כותרת, הסבר וקוד שמועתק בלחיצה */
function CodesView({ block, highlight, onItemAction, onPatch }: { block: Block; highlight?: boolean; onItemAction?: ItemAction; onPatch?: (p: BlockPatch) => void }) {
  const { toast } = useStore()
  const nav = useNavigate()
  const items = block.items ?? []
  const { wrapStyle, surface, itemColor, own } = useBlockStyle(block)
  const E = !!onPatch
  const upd = (id: string, p: Partial<CodeItem>) => onPatch!({ items: items.map((x) => (x.id === id ? { ...x, ...p } : x)) })
  const copy = async (code: string) => {
    const ok = await copyText(code)
    toast(ok ? 'הועתק בהצלחה ✓' : 'ההעתקה נכשלה', ok ? 'ok' : 'err')
  }
  return (
    <Surface.Provider value={surface}>
    <div id={`b-${block.id}`} data-own-color={own} className={`min-w-0 overflow-hidden [overflow-wrap:anywhere] rounded-xl p-3 sm:p-4 bg-black/[.02] dark:bg-white/[.03] border border-[var(--line-strong)] ${highlight ? 'hl-flash' : ''}`}
      style={wrapStyle}>
      {E ? <InlineText value={block.content} placeholder="+ כותרת לרשימה" className="font-bold text-lg mb-3" onSave={(content) => onPatch!({ content })} />
        : block.content && <div className="font-bold text-lg mb-3 break-words" dir="auto">{block.content}</div>}
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))' }}>
        {items.map((it) => (
          <div key={it.id} id={`i-${it.id}`} className="relative rounded-xl border border-black/10 dark:border-white/10 on-card p-3 flex flex-col gap-2 min-w-0 min-h-28" style={{ color: itemColor }}>

            {(it.title || onItemAction || E) && (
              <div className="flex items-start gap-2">
                {E ? <InlineText value={it.title} placeholder="כותרת" className="font-semibold min-w-0 flex-1" onSave={(title) => upd(it.id, { title })} />
                  : it.title && <div className="font-semibold break-words min-w-0" dir="auto">{it.title}</div>}
            {onItemAction && (
                <div className="mr-auto shrink-0 flex gap-0.5 rounded-lg bg-black/5 dark:bg-white/10 p-0.5 text-sm">
                  {!E && <button type="button" onClick={() => onItemAction('edit', it.id)} title="עריכת הקוד הזה" className="flex items-center gap-1 h-8 min-w-8 justify-center px-2 rounded-md hover:bg-black/10 dark:hover:bg-white/15"><Pencil size={15} />עריכה</button>}
                  <button type="button" onClick={() => onItemAction('dup', it.id)} title="שכפול הקוד" className="flex items-center h-8 min-w-8 justify-center px-2 rounded-md hover:bg-black/10 dark:hover:bg-white/15"><Copy size={15} /></button>
                  <button type="button" onClick={() => onItemAction('del', it.id)} title="מחיקת הקוד" className="flex items-center h-8 min-w-8 justify-center px-2 rounded-md hover:bg-red-600 hover:text-white"><Trash2 size={15} /></button>
                </div>
              )}
              </div>
            )}
            {E ? (
              <>
                <InlineText value={it.note} multiline placeholder="+ הסבר (לא חובה)" className="text-sm opacity-80" onSave={(note) => upd(it.id, { note })} />
                <div className="mt-auto rounded-lg bg-slate-900 text-emerald-300 px-3 py-2">
                  <InlineText value={it.code} ltr placeholder="*#06#" className="font-mono text-base" style={{ textAlign: block.style?.align }} onSave={(code) => upd(it.id, { code: code.trim() })} />
                </div>
              </>
            ) : <>{it.note && <div className="text-sm opacity-80 whitespace-pre-wrap break-words" dir="auto">{it.note}</div>}</>}
            {!E && it.code && (
              <button onClick={() => void copy(it.code)} className="mt-auto w-full min-w-0 group flex items-center gap-2 rounded-lg bg-slate-900 text-emerald-300 px-3 py-2.5 active:scale-[.98] transition" title="לחצו להעתקה">
                <span dir="ltr" className="flex-1 min-w-0 font-mono text-base whitespace-nowrap overflow-x-auto no-scrollbar text-left" style={{ textAlign: block.style?.align }}>{it.code}</span>
                <span className="shrink-0 flex items-center gap-1 rounded-md bg-white/10 h-8 px-2 text-xs text-slate-200"><Copy size={14} />העתקה</span>
              </button>
            )}
          </div>
        ))}
        {onItemAction && (
          <button type="button" onClick={() => E ? onPatch!({ items: [...items, { id: uid(), title: '', code: '', note: '' }] }) : onItemAction('add')} className="rounded-xl border-2 border-dashed border-black/15 dark:border-white/15 min-h-28 opacity-80 hover:opacity-100 font-medium">+ הוספת קוד</button>
        )}
      </div>
      {block.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-3">
          {block.tags.map((t) => <TagChip key={t} tag={t} onClick={() => nav(`/tags/${encodeURIComponent(t)}`)} />)}
        </div>
      )}
    </div>
    </Surface.Provider>
  )
}

function siteOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url.length > 40 ? url.slice(0, 40) + '…' : url }
}

function hostOf(url: string) {
  try { const u = new URL(url); return decodeURI(u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname : '')) } catch { return url }
}

/** שורה נפרדת מתחת לתוכן: תווית + ערך, ואם רוצים – כפתור העתקה */
function InfoRow({ label, value, shown, copyLabel, ltr, extra }: { label?: string; value: string; shown: string; copyLabel?: string; ltr?: boolean; extra?: React.ReactNode }) {
  const { toast } = useStore()
  const copy = async () => { const ok = await copyText(value); toast(ok ? `${copyLabel} הועתק ✓` : 'ההעתקה נכשלה', ok ? 'ok' : 'err') }
  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 rounded-lg bg-black/5 dark:bg-white/5 ps-3 pe-1.5 py-1.5" onClick={(e) => e.stopPropagation()}>
      {label && <span className="text-xs opacity-80 shrink-0 max-sm:basis-full sm:max-w-[40%] truncate">{label}</span>}
      <span dir={ltr ? 'ltr' : 'auto'} className={`text-sm flex-1 min-w-0 ${ltr ? 'font-mono text-right sm:text-left max-sm:break-all sm:truncate' : 'whitespace-pre-wrap break-words'}`}>{shown === value ? <PhoneText text={shown} /> : shown}</span>
      {extra}
      {copyLabel && (
        <button type="button" className="chip-btn" onClick={() => void copy()}><Copy size={13} />העתקה</button>
      )}
    </div>
  )
}

/** שם משתמש וסיסמה לאתר – כל אחד מועתק בלחיצה; הסיסמה מוסתרת עד שלוחצים על העין */
function LoginRows({ username, password, labels }: { username?: string; password?: string; labels?: Block['labels'] }) {
  const [show, setShow] = useState(false)
  return (
    <div className="mt-1.5 space-y-1.5">
      {username && <InfoRow label={labels?.username || 'שם משתמש'} value={username} shown={username} copyLabel={labels?.username || 'שם המשתמש'} ltr />}
      {password && <InfoRow label={labels?.password || 'סיסמה'} value={password} shown={show ? password : '••••••••'} copyLabel={labels?.password || 'הסיסמה'} ltr
        extra={<button type="button" className="chip-btn !px-0" onClick={() => setShow((v) => !v)} aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>} />}
    </div>
  )
}

/** תוכן הבלוק בעריכה חיה – כל שדה ניתן לשינוי במקום */
function EditInner({ b, onPatch }: { b: Block; onPatch: (p: BlockPatch) => void }) {
  const st = b.style || {}
  const dir = st.dir || 'auto'
  const lbl = (k: 'url' | 'username' | 'password', def: string, cls = 'text-xs opacity-80') => (
    <InlineText value={b.labels?.[k] || def} className={cls} onSave={(v) => { const t = v.trim(); onPatch({ labels: { ...b.labels, [k]: t && t !== def ? t : undefined } }) }} />
  )
  const urlField = (ph: string) => (
    <div className="flex max-sm:flex-col sm:items-center gap-x-2 gap-y-1 rounded-lg bg-black/5 dark:bg-white/5 px-2.5 py-1.5 mt-2">
      <div className="shrink-0 w-20">{lbl('url', 'קישור')}</div>
      <InlineText value={b.url || ''} ltr placeholder={ph} className="font-mono text-sm" onSave={(url) => onPatch({ url: url.trim() })} />
    </div>
  )
  switch (b.type) {
    case 'code':
      return <InlineText value={b.content} multiline ltr placeholder="הקוד כאן…" className="font-mono text-lg sm:text-xl tracking-wide" style={{ textAlign: st.align }} onSave={(content) => onPatch({ content })} />
    case 'copy':
      return <InlineText value={b.content} multiline dir={dir} placeholder="הטקסט להעתקה…" className="text-base font-medium" onSave={(content) => onPatch({ content })} />
    case 'select':
      return <InlineText value={b.content} multiline dir={dir} placeholder="הטקסט כאן…" onSave={(content) => onPatch({ content })} />
    case 'heading':
      return <InlineText value={b.content} dir={dir} placeholder="כותרת" className="text-xl sm:text-2xl font-bold" onSave={(content) => onPatch({ content })} />
    case 'guide':
      return <Guide block={b} onPatch={onPatch} />
    case 'link':
      return (
        <>
          <div className="flex items-start gap-2 font-semibold text-primary" style={st.color ? { color: 'inherit' } : undefined}>
            <ExternalLink size={17} className="shrink-0 mt-1" />
            <InlineText value={b.content} multiline placeholder="שם הקישור (שורות נוספות יוצגו מתחת)" onSave={(content) => onPatch({ content })} />
          </div>
          {urlField('https://…')}
          <div className="grid sm:grid-cols-2 gap-1.5 mt-1.5">
            <div className="rounded-lg bg-black/5 dark:bg-white/5 px-2.5 py-1.5">{lbl('username', 'שם משתמש', 'text-[11px] opacity-75')}
              <InlineText value={b.username || ''} ltr placeholder="—" className="font-mono text-sm" onSave={(v) => onPatch({ username: v.trim() || undefined })} /></div>
            <div className="rounded-lg bg-black/5 dark:bg-white/5 px-2.5 py-1.5">{lbl('password', 'סיסמה', 'text-[11px] opacity-75')}
              <InlineText value={b.password || ''} ltr placeholder="—" className="font-mono text-sm" onSave={(v) => onPatch({ password: v.trim() || undefined })} /></div>
          </div>
        </>
      )
    case 'image':
      return (
        <>
          <div style={{ textAlign: st.align ?? 'center' }}>
            {isSafeUrl(b.url) && <Img url={b.url!} className="inline-block max-w-full max-h-60 rounded-lg" />}
            <InlineText value={b.content} placeholder="כיתוב (לא חובה)" className="text-sm mt-1.5" onSave={(content) => onPatch({ content })} />
          </div>
          <ImageAdd multiple={false} className="mt-2" label={b.url ? 'החלפת התמונה' : 'בחירת תמונה'} onAdd={([url]) => onPatch({ url })} />
          {!isImageRef(b.url) && urlField('או קישור לתמונה https://…')}
        </>
      )
    case 'video':
      return (
        <>
          <div className="text-sm opacity-80">🎬 סרטון</div>
          {urlField('קישור YouTube או קובץ וידאו')}
          <InlineText value={b.content} placeholder="כיתוב (לא חובה)" className="text-sm mt-1.5" onSave={(content) => onPatch({ content })} />
        </>
      )
    case 'note':
    case 'info':
      return (
        <div className="flex gap-2">{b.type === 'note' ? <StickyNote size={18} className="shrink-0 mt-1 tint text-amber-600 dark:text-amber-400" /> : <Info size={18} className="shrink-0 mt-1 tint text-sky-600 dark:text-sky-400" />}
          <InlineRich value={b.content} dir={dir} className="flex-1" onSave={(content) => onPatch({ content })} /></div>
      )
    default:
      return <InlineRich value={b.content} dir={dir} onSave={(content) => onPatch({ content })} />
  }
}

/** שורות נוספות בעריכה חיה: משנים תווית/ערך במקום, מדליקים/מכבים כפתור העתקה, מוחקים ומוסיפים */
function RowsEdit({ b, onPatch }: { b: Block; onPatch: (p: BlockPatch) => void }) {
  const rows = b.rows ?? []
  const set = (next: typeof rows) => onPatch({ rows: next.length ? next : undefined })
  return (
    <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-2 rounded-lg bg-black/5 dark:bg-white/5 px-2.5 py-1.5">
          <InlineText value={r.label || ''} placeholder="תווית" className="text-xs opacity-80 !w-20 sm:!w-24 shrink-0" onSave={(label) => set(rows.map((x) => (x.id === r.id ? { ...x, label: label.trim() || undefined } : x)))} />
          <InlineText value={r.value} multiline placeholder="תוכן השורה" className="text-sm flex-1 min-w-0" onSave={(value) => set(rows.map((x) => (x.id === r.id ? { ...x, value } : x)))} />
          <button type="button" title={r.copy ? 'יש כפתור העתקה – לחצו כדי שיהיה רק תצוגה' : 'רק תצוגה – לחצו כדי להוסיף כפתור העתקה'}
            className={`shrink-0 h-7 w-7 flex items-center justify-center rounded-md ${r.copy ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'bg-black/10 dark:bg-white/10 opacity-60'}`}
            onClick={() => set(rows.map((x) => (x.id === r.id ? { ...x, copy: !x.copy } : x)))}><Copy size={13} /></button>
          <button type="button" title="מחיקת השורה" className="shrink-0 h-7 w-7 flex items-center justify-center rounded-md hover:bg-red-600 hover:text-white opacity-80"
            onClick={() => set(rows.filter((x) => x.id !== r.id))}><Trash2 size={13} /></button>
        </div>
      ))}
      <button type="button" className="w-full text-xs rounded-lg border border-dashed border-black/20 dark:border-white/20 py-1.5 opacity-75 hover:opacity-100"
        onClick={() => set([...rows, { id: uid(), value: '', copy: true }])}>+ הוספת שורה</button>
    </div>
  )
}

/** רשימת טלפונים: לכל שורה שם + מספר. לחיצה על השורה מחייגת בפלאפון (במחשב מעתיקה, ראו PhoneLinks), וכפתור נפרד מעתיק */
function PhonesView({ block, highlight, onItemAction, onPatch }: { block: Block; highlight?: boolean; onItemAction?: ItemAction; onPatch?: (p: BlockPatch) => void }) {
  const { toast } = useStore()
  const items = block.items ?? []
  const E = !!onPatch
  const { wrapStyle, own } = useBlockStyle(block)
  const upd = (id: string, p: Partial<CodeItem>) => onPatch!({ items: items.map((x) => (x.id === id ? { ...x, ...p } : x)) })
  const copy = async (num: string) => { const ok = await copyText(num.trim()); toast(ok ? `המספר ${num.trim()} הועתק ✓` : 'ההעתקה נכשלה', ok ? 'ok' : 'err') }
  return (
    <div id={`b-${block.id}`} data-own-color={own} className={`h-full min-w-0 overflow-hidden rounded-xl p-4 sm:p-5 bg-black/[.02] dark:bg-white/[.03] border border-[var(--line-strong)] ${highlight ? 'hl-flash' : ''}`}
      style={wrapStyle}>
      {E ? <InlineText value={block.content} placeholder="+ כותרת (לא חובה)" className="font-bold mb-2" onSave={(content) => onPatch!({ content })} />
        : block.content && <div className="font-bold mb-2 break-words" dir="auto">{block.content}</div>}
      <div className="space-y-2">
        {items.map((it) => E ? (
          <div key={it.id} className="flex items-center gap-2 rounded-lg bg-black/5 dark:bg-white/5 px-3 py-2">
            <Phone size={17} className="shrink-0 tint text-emerald-800 dark:text-emerald-300" />
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
            <InlineText value={it.title} placeholder="שם" className="font-medium min-w-0 flex-[1_1_7rem]" onSave={(title) => upd(it.id, { title })} />
            <InlineText value={it.code} ltr placeholder="050-0000000" className="font-mono min-w-0 flex-[1_1_9rem]" onSave={(code) => upd(it.id, { code: code.trim() })} />
            </div>
            <button type="button" title="מחיקה" className="shrink-0 h-8 w-8 flex items-center justify-center rounded-md hover:bg-red-600 hover:text-white opacity-80"
              onClick={() => onPatch!({ items: items.filter((x) => x.id !== it.id) })}><Trash2 size={15} /></button>
          </div>
        ) : (
          <div key={it.id} className="group relative flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 px-3 py-2.5 active:scale-[.99] transition">
            <span className="shrink-0 w-8 h-8 rounded-full bg-emerald-500/15 tint text-emerald-800 dark:text-emerald-300 flex items-center justify-center"><Phone size={16} className="ring-bell" /></span>
            {/* כשאין מקום לשם ולמספר באותה שורה, המספר יורד שורה ולא דוחס את השם */}
            <span className={`flex-1 font-medium break-words ${it.title ? 'min-w-24' : 'min-w-0'}`} dir="auto">{it.title}</span>
            <span className="ms-auto min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              {/* הקישור נמתח על כל השורה, והכפתורים יושבים מעליו */}
              <a href={telHref(it.code)} dir="ltr" onClick={(e) => e.stopPropagation()} aria-label={`חיוג אל ${it.title || it.code}`} className="font-mono text-base whitespace-nowrap after:absolute after:inset-0 after:rounded-lg">{it.code}</a>
              <button type="button" className="chip-btn relative z-[1]" onClick={(e) => { e.stopPropagation(); void copy(it.code) }}><Copy size={13} />העתקה</button>
            </span>
            {onItemAction && (
              <span className="relative z-[1] shrink-0 flex gap-0.5" onClick={(e) => e.stopPropagation()}>
                <button type="button" title="עריכה" onClick={() => onItemAction('edit', it.id)} className="h-7 w-7 flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/15"><Pencil size={13} /></button>
                <button type="button" title="מחיקה" onClick={() => onItemAction('del', it.id)} className="h-7 w-7 flex items-center justify-center rounded hover:bg-red-600 hover:text-white"><Trash2 size={13} /></button>
              </span>
            )}
          </div>
        ))}
        {(E || onItemAction) && (
          <button type="button" className="w-full text-sm rounded-lg border border-dashed border-black/20 dark:border-white/20 py-2 opacity-80 hover:opacity-100"
            onClick={() => E ? onPatch!({ items: [...items, { id: uid(), title: '', code: '', note: '' }] }) : onItemAction!('add')}>+ הוספת טלפון</button>
        )}
      </div>
    </div>
  )
}
