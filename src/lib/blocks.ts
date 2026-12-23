/** יצירה, שכפול ויישור של פריטי תוכן */
import type { Align, Block, BlockType, ClickAction, GuideStep } from './types'
import { uid } from './util'

export function defaultClick(type: BlockType): ClickAction {
  return type === 'code' || type === 'copy' ? 'copy' : type === 'link' ? 'open' : 'none'
}

export const newStep = (p: Partial<GuideStep> = {}): GuideStep => ({ id: uid(), title: '', text: '', images: [], ...p })

export const newBlock = (type: BlockType, p: Partial<Block> = {}): Block => ({
  id: uid(), type, content: '', tags: [], onClick: defaultClick(type),
  ...(type === 'codes' || type === 'phones' ? { items: [{ id: uid(), title: '', code: '', note: '' }] } : {}),
  ...(type === 'guide' ? { steps: [newStep()] } : {}),
  ...p,
})

export const copyStep = (s: GuideStep): GuideStep => ({ ...s, id: uid(), images: s.images.map((i) => ({ ...i, id: uid() })) })

export const copyBlock = (b: Block): Block => ({
  ...structuredClone(b), id: uid(),
  ...(b.items ? { items: b.items.map((x) => ({ ...x, id: uid() })) } : {}),
  ...(b.rows ? { rows: b.rows.map((x) => ({ ...x, id: uid() })) } : {}),
  ...(b.steps ? { steps: b.steps.map(copyStep) } : {}),
})

/** שינוי סוג של פריט קיים. טקסט שכבר נכתב עובר לשלב הראשון של המדריך */
export function changeType(b: Block, type: BlockType): Partial<Block> {
  const p: Partial<Block> = { type, onClick: defaultClick(type) }
  if (type === 'guide' && !b.steps) p.steps = [newStep({ text: b.content })]
  return p
}

/** מסיר יישור פנימי מטקסט עשיר, כדי שהיישור של הפריט כולו יחול עליו */
function clearAlign(html: string): string {
  if (!/text-align|data-align/.test(html)) return html
  const d = new DOMParser().parseFromString(html, 'text/html')
  d.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    el.style.textAlign = ''
    if (!el.getAttribute('style')) el.removeAttribute('style')
  })
  d.querySelectorAll('[data-align]').forEach((el) => el.removeAttribute('data-align'))
  return d.body.innerHTML
}

/** פריטים שתופסים שורה שלמה כברירת מחדל */
export const WIDE_TYPES: BlockType[] = ['heading', 'guide', 'codes', 'table', 'video']
export const SHADOWS = { none: 'none', md: '0 6px 16px rgb(0 0 0 / .14)', lg: '0 14px 34px rgb(0 0 0 / .28)' }

/** סגנון המסגרת של פריט, משותף לכל הסוגים */
export function frameStyle(st: NonNullable<Block['style']> = {}) {
  return {
    background: st.bg || undefined,
    color: st.color || undefined,
    textAlign: st.align,
    zoom: st.zoom,
    boxShadow: st.shadow && SHADOWS[st.shadow],
    ...(st.border ? { border: `${st.borderWidth ?? 2}px solid ${st.border}` } : {}),
    ...(st.radius != null ? { borderRadius: st.radius } : {}),
  }
}

export const RICH_TYPES: BlockType[] = ['text', 'note', 'info', 'table']

/** יישור של פריט שלם: כל הטקסטים והתמונות שבתוכו */
export function alignBlock(b: Block, align: Align | undefined): Partial<Block> {
  return {
    style: { ...b.style, align },
    ...(RICH_TYPES.includes(b.type) ? { content: clearAlign(b.content) } : {}),
    ...(b.steps ? { steps: b.steps.map((s) => ({ ...s, text: clearAlign(s.text), align: undefined, imgAlign: undefined })) } : {}),
  }
}
