/** מדריך: שלבים ממוספרים, לכל שלב כותרת, טקסט ותמונות. אותו רכיב מציג את המדריך וגם עורך אותו במקום */
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Trash2 } from 'lucide-react'
import type { Align, Block, GuideImage, GuideStep } from '../lib/types'
import { copyStep, newStep } from '../lib/blocks'
import { uid } from '../lib/util'
import { AlignButtons, ImageAdd, Img, RichHtml, useImageDrop, useUpload } from './Img'
import { InlineRich, InlineText } from './Inline'
import { Surface } from './surface'
import { askConfirm } from './Dialogs'

export type BlockPatch = Partial<Block> | ((b: Block) => Partial<Block>)

const WIDTH = { s: 30, m: 50, l: 75, full: 100 }
// הדף מימין לשמאל, לכן תחילת השורה היא צד ימין
const JUSTIFY: Record<Align, string> = { right: 'flex-start', center: 'center', left: 'flex-end' }
const toImages = (refs: string[]): GuideImage[] => refs.map((url) => ({ id: uid(), url }))
const isEmpty = (s: GuideStep) => !s.title.trim() && !s.text && !s.images.length

export default function Guide({ block, onPatch, eager }: { block: Block; onPatch?: (p: BlockPatch) => void; /** בתוך חלון עריכה: כל הקלדה מתעדכנת מיד בטיוטה */ eager?: boolean }) {
  const steps = block.steps ?? []
  const numbered = block.numbered !== false
  const setSteps = (fn: (s: GuideStep[]) => GuideStep[]) => onPatch!((b) => ({ steps: fn(b.steps ?? []) }))
  const addImageSteps = (refs: string[]) => setSteps((all) => [...all.filter((s) => !isEmpty(s)), ...refs.map((url) => newStep({ images: toImages([url]) }))])
  const shown = onPatch ? steps : steps.filter((s) => !isEmpty(s))

  return (
    <div className="space-y-4">
      {shown.map((s, i) => (
        <Step key={s.id} step={s} n={numbered ? i + 1 : null} blockAlign={block.style?.align} dir={block.style?.dir} eager={eager}
          edit={onPatch && {
            first: i === 0, last: i === shown.length - 1,
            patch: (p) => setSteps((all) => all.map((x) => (x.id === s.id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x))),
            move: (d) => setSteps((all) => {
              const c = [...all]
              const at = c.findIndex((x) => x.id === s.id)
              if (at < 0 || at + d < 0 || at + d >= c.length) return all
              c.splice(at + d, 0, ...c.splice(at, 1))
              return c
            }),
            dup: () => setSteps((all) => all.flatMap((x) => (x.id === s.id ? [x, copyStep(x)] : [x]))),
            del: () => {
              const go = () => setSteps((all) => all.filter((x) => x.id !== s.id))
              if (isEmpty(s)) go()
              else void askConfirm('למחוק את השלב הזה?', { okText: 'כן, למחוק', danger: true }).then((ok) => { if (ok) go() })
            },
          }} />
      ))}
      {!onPatch && shown.length === 0 && <span className="opacity-75">המדריך עדיין ריק</span>}
      {onPatch && (
        <div className="grid sm:grid-cols-2 gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setSteps((all) => [...all, newStep()])}>+ שלב חדש</button>
          <ImageAdd label="כמה תמונות בבת אחת" hint="כל תמונה תהיה שלב" onAdd={addImageSteps} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="w-5 h-5 accent-[var(--primary)]" checked={numbered} onChange={(e) => onPatch({ numbered: e.target.checked ? undefined : false })} />מספור השלבים
          </label>
        </div>
      )}
    </div>
  )
}

interface StepEdit {
  first: boolean
  last: boolean
  patch: (p: Partial<GuideStep> | ((s: GuideStep) => Partial<GuideStep>)) => void
  move: (d: -1 | 1) => void
  dup: () => void
  del: () => void
}

function Step({ step: s, n, blockAlign, dir, edit, eager }: { step: GuideStep; n: number | null; blockAlign?: Align; dir?: string; edit?: StepEdit; eager?: boolean }) {
  const { busy, upload } = useUpload()
  const addRefs = (refs: string[]) => { if (refs.length) edit!.patch((x) => ({ images: [...x.images, ...toImages(refs)] })) }
  const { over, handlers } = useImageDrop((files) => void upload(files).then(addRefs), !!edit)
  const pos = s.imgPos ?? 'bottom'
  const side = (pos === 'right' || pos === 'left') && (!!edit || !!s.text)
  const width = WIDTH[s.imgSize ?? 'm']
  const imgAlign = s.imgAlign ?? blockAlign ?? 'center'
  const before = pos === 'top' || pos === 'right'

  const text = (edit || s.text) && (
    <div key="text" className="min-w-0" style={side ? { flex: '1 1 230px' } : { width: '100%' }}>
      {edit ? <InlineRich value={s.text} dir={dir} eager={eager} placeholder="לחצו כאן וכתבו את ההסבר…" onSave={(v) => edit.patch({ text: v })} />
        : <RichHtml html={s.text} dir={dir} zoomable />}
    </div>
  )
  const images = s.images.length > 0 && (
    <div key="images" className="min-w-0 flex flex-wrap gap-3" style={{ justifyContent: JUSTIFY[imgAlign], ...(side ? { flex: `0 1 max(210px, ${width}%)` } : { width: '100%' }) }}>
      {s.images.map((im, i) => (
        <figure key={im.id} className="min-w-0" style={{ textAlign: imgAlign, width: side ? '100%' : `min(100%, max(210px, calc(${width}% - 12px)))` }}>
          <Img url={im.url} alt={im.caption} zoomable={!edit} className="inline-block max-w-full max-h-[75vh] rounded-lg" />
          {edit ? (
            <>
              <InlineText value={im.caption ?? ''} placeholder="כיתוב לתמונה (לא חובה)" className="text-sm mt-1.5" onSave={(v) => edit.patch((x) => ({ images: x.images.map((y) => (y.id === im.id ? { ...y, caption: v.trim() || undefined } : y)) }))} />
              <div className="inline-flex gap-0.5 mt-1">
                {s.images.length > 1 && <>
                  <IconBtn title="התמונה קודם" disabled={i === 0} on={() => edit.patch((x) => ({ images: shift(x.images, im.id, -1) }))}><ChevronRight size={16} /></IconBtn>
                  <IconBtn title="התמונה אחר כך" disabled={i === s.images.length - 1} on={() => edit.patch((x) => ({ images: shift(x.images, im.id, 1) }))}><ChevronLeft size={16} /></IconBtn>
                </>}
                <IconBtn title="הסרת התמונה" danger on={() => edit.patch((x) => ({ images: x.images.filter((y) => y.id !== im.id) }))}><Trash2 size={15} /></IconBtn>
              </div>
            </>
          ) : im.caption && <figcaption dir="auto" className="text-sm opacity-80 mt-1">{im.caption}</figcaption>}
        </figure>
      ))}
    </div>
  )

  return (
    <Surface.Provider value={undefined}>
    <section {...handlers} onClick={edit ? (e) => e.stopPropagation() : undefined}
      className={`rounded-xl border on-card p-3 sm:p-4 ${over ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]' : 'border-black/10 dark:border-white/10'}`}>
      {edit && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 pb-2 border-b border-black/10 dark:border-white/10">
          <AlignButtons label="טקסט" value={s.align ?? blockAlign} onChange={(align) => edit.patch({ align })} />
          {s.images.length > 0 && <>
            <AlignButtons label="תמונה" value={imgAlign} onChange={(a) => edit.patch({ imgAlign: a })} />
            <select aria-label="מיקום התמונה" className="input sm:!w-auto max-sm:flex-[1_1_8rem] max-sm:min-w-0 !min-h-9 !py-1 text-sm" value={pos} onChange={(e) => edit.patch({ imgPos: e.target.value as GuideStep['imgPos'] })}>
              <option value="bottom">תמונה מתחת לטקסט</option><option value="top">תמונה מעל הטקסט</option>
              <option value="right">תמונה מימין לטקסט</option><option value="left">תמונה משמאל לטקסט</option>
            </select>
            <select aria-label="גודל התמונה" className="input sm:!w-auto max-sm:flex-[1_1_8rem] max-sm:min-w-0 !min-h-9 !py-1 text-sm" value={s.imgSize ?? 'm'} onChange={(e) => edit.patch({ imgSize: e.target.value as GuideStep['imgSize'] })}>
              <option value="s">תמונה קטנה</option><option value="m">תמונה בינונית</option><option value="l">תמונה גדולה</option><option value="full">כל הרוחב</option>
            </select>
          </>}
          <div className="flex gap-0.5 mr-auto">
            <IconBtn title="השלב למעלה" disabled={edit.first} on={() => edit.move(-1)}><ChevronUp size={17} /></IconBtn>
            <IconBtn title="השלב למטה" disabled={edit.last} on={() => edit.move(1)}><ChevronDown size={17} /></IconBtn>
            <IconBtn title="שכפול השלב" on={edit.dup}><Copy size={15} /></IconBtn>
            <IconBtn title="מחיקת השלב" danger on={edit.del}><Trash2 size={15} /></IconBtn>
          </div>
        </div>
      )}
      <div style={{ textAlign: s.align ?? blockAlign }}>
        {(n !== null || s.title || edit) && (
          <div className="flex items-center gap-2.5 mb-2">
            {n !== null && <span className="shrink-0 w-8 h-8 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold flex items-center justify-center">{n}</span>}
            <div className="flex-1 min-w-0 text-lg font-bold">
              {edit ? <InlineText value={s.title} placeholder="כותרת השלב" onSave={(title) => edit.patch({ title })} /> : <h3 dir="auto" className="break-words">{s.title}</h3>}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-start gap-3">{before ? [images, text] : [text, images]}</div>
      </div>
      {edit && <div className="mt-3"><ImageAdd label={busy ? 'מעלה…' : 'הוספת תמונה לשלב'} onAdd={addRefs} /></div>}
    </section>
    </Surface.Provider>
  )
}

function shift(images: GuideImage[], id: string, d: -1 | 1): GuideImage[] {
  const c = [...images]
  const at = c.findIndex((x) => x.id === id)
  if (at < 0 || at + d < 0 || at + d >= c.length) return images
  c.splice(at + d, 0, ...c.splice(at, 1))
  return c
}

function IconBtn({ title, on, disabled, danger, children }: { title: string; on: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return <button type="button" title={title} aria-label={title} disabled={disabled} onClick={on}
    className={`h-9 w-9 rounded-md flex items-center justify-center disabled:opacity-30 ${danger ? 'text-danger hover:bg-red-600 hover:text-white' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}>{children}</button>
}
