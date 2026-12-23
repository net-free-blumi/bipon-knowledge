/**
 * עורך טקסט עשיר מבוסס Tiptap (ProseMirror) – יציב, תומך RTL/LTR, טבלאות, צבעים, קישורים ותמונות.
 */
import { useRef, type ReactNode } from 'react'
import { Extension, useEditor, EditorContent, type Editor } from '@tiptap/react'
import type { EditorView } from '@tiptap/pm/view'
import { DOMSerializer } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle, Color, FontSize, FontFamily, BackgroundColor } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import {
  Bold, Italic, Underline as UIcon, List, ListOrdered, AlignRight, AlignCenter, AlignLeft, Link2, Image as ImgIcon,
  Table as TableIcon, Code2, Quote, Heading1, Heading2, Undo2, Redo2, Eraser, Pilcrow, ImagePlus,
} from 'lucide-react'
import { sanitize } from '../lib/util'
import { isImageRef, loadImage, peekImage } from '../lib/images'
import { imagesIn, useUpload } from './Img'
import type { Align } from '../lib/types'
import { askText } from './Dialogs'
import { legible, onColor } from '../lib/contrast'
import { useBackdrop } from './surface'

const FONTS = ['', 'Rubik', 'Heebo', 'Assistant', 'Arial', 'monospace']
const SIZES = ['', '12px', '14px', '16px', '18px', '22px', '28px', '36px']
const COLORS = ['#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#4f46e5', '#a855f7', '#ffffff']

/** כמו editor.getHTML, אבל במסמך מנותק: אחרת הדפדפן מנסה להוריד את /kbimg/… בכל הקלדה */
const detached = document.implementation.createHTMLDocument('')
function htmlOf(editor: Editor): string {
  const div = detached.createElement('div')
  div.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.content, { document: detached }))
  return div.innerHTML
}

/** תמונה בתוך טקסט: יישור ורוחב, וטעינה של תמונות שהועלו */
const GuideImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: { default: null, parseHTML: (el) => el.getAttribute('data-align'), renderHTML: (a) => (a.align ? { 'data-align': a.align } : {}) },
      width: { default: null, parseHTML: (el) => el.style.width || null, renderHTML: (a) => (a.width ? { style: `width: ${a.width}` } : {}) },
    }
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('img')
      const show = (n: typeof node) => {
        const src = String(n.attrs.src ?? '')
        dom.alt = n.attrs.alt ?? ''
        dom.style.width = n.attrs.width ?? ''
        if (n.attrs.align) dom.dataset.align = n.attrs.align
        else delete dom.dataset.align
        if (!isImageRef(src)) dom.src = src
        else if (peekImage(src)) dom.src = peekImage(src)!
        else void loadImage(src).then((data) => { if (data) dom.src = data })
      }
      show(node)
      return { dom, update: (n) => { if (n.type !== node.type) return false; show(n); return true } }
    }
  },
})
/** בזמן כתיבה: צבע שלא נקרא על הרקע מוצג בגוון קריא. התוכן שנשמר לא משתנה */
const LegibleColors = Extension.create<{ card: string }>({
  name: 'legibleColors',
  addOptions: () => ({ card: '#ffffff' }),
  addProseMirrorPlugins() {
    const { card } = this.options
    return [new Plugin({
      props: {
        decorations: ({ doc }) => {
          const list: Decoration[] = []
          doc.descendants((n, pos) => {
            const a = n.isText ? n.marks.find((m) => m.type.name === 'textStyle')?.attrs : undefined
            if (!a?.color && !a?.backgroundColor) return
            const bg = a.backgroundColor || card
            const color = a.color ? legible(a.color, bg) : onColor(bg)
            if (color !== a.color) list.push(Decoration.inline(pos, pos + n.nodeSize, { style: `color: ${color}` }))
          })
          return DecorationSet.create(doc, list)
        },
      },
    })]
  },
})

const IMG_WIDTHS = [['30%', 'קטנה'], ['50%', 'בינונית'], ['75%', 'גדולה'], ['100%', 'כל הרוחב']]

function Btn({ on, active, title, children }: { on: () => void; active?: boolean; title: string; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={on}
      className={`h-8 min-w-8 px-1.5 rounded-md flex items-center justify-center text-sm ${active ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}>
      {children}
    </button>
  )
}

function Toolbar({ editor, onFiles }: { editor: Editor; onFiles: (files: File[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const onImage = editor.isActive('image')
  // תמונה מסומנת: היישור חל עליה. אחרת: על הטקסט
  const align = (a: Align) => (onImage ? c().updateAttributes('image', { align: a }).run() : c().setTextAlign(a).run())
  const aligned = (a: Align) => (onImage ? editor.isActive('image', { align: a }) : editor.isActive({ textAlign: a }))
  const c = () => editor.chain().focus()
  const setLink = async () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = await askText('כתובת הקישור', { initial: prev || 'https://', message: 'כדי להסיר קישור – מוחקים את הכתובת ולוחצים אישור' })
    if (url === null) return
    if (!url) c().unsetLink().run()
    else c().extendMarkRange('link').setLink({ href: url, target: '_blank' }).run()
  }
  const addImage = async () => {
    const url = await askText('כתובת התמונה', { placeholder: 'https://…' })
    if (url) c().setImage({ src: url }).run()
  }
  return (
    <div className="flex flex-wrap gap-0.5 p-1 border-b border-black/10 dark:border-white/10 sticky top-0 on-card z-10">
      <Btn title="מודגש" on={() => c().toggleBold().run()} active={editor.isActive('bold')}><Bold size={16} /></Btn>
      <Btn title="נטוי" on={() => c().toggleItalic().run()} active={editor.isActive('italic')}><Italic size={16} /></Btn>
      <Btn title="קו תחתון" on={() => c().toggleUnderline().run()} active={editor.isActive('underline')}><UIcon size={16} /></Btn>
      <Btn title="כותרת גדולה" on={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })}><Heading1 size={16} /></Btn>
      <Btn title="כותרת קטנה" on={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })}><Heading2 size={16} /></Btn>
      <Btn title="פסקה" on={() => c().setParagraph().run()}><Pilcrow size={16} /></Btn>
      <select className="h-8 min-w-20 rounded-md bg-transparent text-sm border border-black/10 dark:border-white/10" title="גודל פונט"
        onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())} value="">
        {SIZES.map((s) => <option key={s} value={s}>{s || 'גודל'}</option>)}
      </select>
      <select className="h-8 min-w-20 rounded-md bg-transparent text-sm border border-black/10 dark:border-white/10" title="סוג פונט"
        onChange={(e) => (e.target.value ? c().setFontFamily(e.target.value).run() : c().unsetFontFamily().run())} value="">
        {FONTS.map((s) => <option key={s} value={s}>{s || 'פונט'}</option>)}
      </select>
      <div className="flex flex-wrap items-center gap-1 sm:gap-0.5 px-1" title="צבע טקסט">
        <span className="text-xs opacity-75">A</span>
        {COLORS.slice(0, 7).map((col) => (
          <button key={col} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setColor(col).run()} className="w-8 h-8 sm:w-5 sm:h-5 rounded-full border border-black/20" style={{ background: col }} aria-label={`צבע ${col}`} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1 sm:gap-0.5 px-1" title="צבע רקע">
        <span className="text-xs opacity-75">▇</span>
        {['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff'].map((col) => (
          <button key={col} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setBackgroundColor(col).run()} className="w-8 h-8 sm:w-5 sm:h-5 rounded border border-black/20" style={{ background: col }} aria-label={`רקע ${col}`} />
        ))}
      </div>
      <Btn title="ניקוי עיצוב" on={() => c().unsetAllMarks().unsetBackgroundColor().run()}><Eraser size={16} /></Btn>
      <Btn title="יישור לימין" on={() => align('right')} active={aligned('right')}><AlignRight size={16} /></Btn>
      <Btn title="מרכז" on={() => align('center')} active={aligned('center')}><AlignCenter size={16} /></Btn>
      <Btn title="יישור לשמאל" on={() => align('left')} active={aligned('left')}><AlignLeft size={16} /></Btn>
      <Btn title="רשימה" on={() => c().toggleBulletList().run()} active={editor.isActive('bulletList')}><List size={16} /></Btn>
      <Btn title="מספור" on={() => c().toggleOrderedList().run()} active={editor.isActive('orderedList')}><ListOrdered size={16} /></Btn>
      <Btn title="הערה מודגשת" on={() => c().toggleBlockquote().run()} active={editor.isActive('blockquote')}><Quote size={16} /></Btn>
      <Btn title="קטע קוד" on={() => c().toggleCodeBlock().run()} active={editor.isActive('codeBlock')}><Code2 size={16} /></Btn>
      <Btn title="קישור" on={setLink} active={editor.isActive('link')}><Link2 size={16} /></Btn>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      <Btn title="הוספת תמונה (אפשר גם לגרור או להדביק)" on={() => fileRef.current?.click()}><ImagePlus size={16} /><span className="mr-1">תמונה</span></Btn>
      {onImage && IMG_WIDTHS.map(([w, t]) => <Btn key={w} title={`תמונה ${t}`} on={() => c().updateAttributes('image', { width: w }).run()} active={editor.isActive('image', { width: w })}>{t}</Btn>)}
      <Btn title="תמונה מקישור" on={addImage}><ImgIcon size={16} /></Btn>
      <Btn title="טבלה" on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon size={16} /></Btn>
      {editor.isActive('table') && (
        <>
          <Btn title="הוספת עמודה" on={() => c().addColumnAfter().run()}>+עמ׳</Btn>
          <Btn title="הוספת שורה" on={() => c().addRowAfter().run()}>+שורה</Btn>
          <Btn title="מחיקת עמודה" on={() => c().deleteColumn().run()}>−עמ׳</Btn>
          <Btn title="מחיקת שורה" on={() => c().deleteRow().run()}>−שורה</Btn>
          <Btn title="מחיקת טבלה" on={() => c().deleteTable().run()}>✕טבלה</Btn>
        </>
      )}
      <Btn title="ביטול" on={() => c().undo().run()}><Undo2 size={16} /></Btn>
      <Btn title="חזרה" on={() => c().redo().run()}><Redo2 size={16} /></Btn>
    </div>
  )
}

export default function RichText({ value, onChange, placeholder }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  const { busy, upload } = useUpload()
  const card = useBackdrop()
  const insert = (view: EditorView, files: File[], at?: number) => void upload(files).then((refs) => {
    if (view.isDestroyed) return
    const { schema } = view.state
    let tr = view.state.tr
    let pos = Math.min(at ?? view.state.selection.to, tr.doc.content.size)
    for (const src of refs) {
      const before = tr.doc.content.size
      tr = tr.insert(pos, schema.nodes.image.create({ src }))
      pos += tr.doc.content.size - before
    }
    view.dispatch(tr.scrollIntoView())
  })
  const editor = useEditor({
    // בלי זה הסרגל לא מתעדכן כשרק הבחירה משתנה (למשל לחיצה על תמונה)
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TextStyle, Color, FontSize, FontFamily, BackgroundColor,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      GuideImage,
      LegibleColors.configure({ card }),
      TableKit.configure({ table: { resizable: false } }),
    ],
    content: sanitize(value || ''),
    editorProps: {
      handleDrop: (view, e, _slice, moved) => {
        const files = moved ? [] : imagesIn(e.dataTransfer)
        if (!files.length) return false
        e.preventDefault()
        insert(view, files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos)
        return true
      },
      handlePaste: (view, e) => {
        // Word שולח גם תמונה וגם טקסט; אם יש טקסט, מדביקים אותו
        const files = e.clipboardData?.getData('text/plain').trim() ? [] : imagesIn(e.clipboardData)
        if (!files.length) return false
        e.preventDefault()
        insert(view, files)
        return true
      },
      // תמונה שמוטמעת בטקסט מודבק תנפח את הכרטיסייה מעבר למותר
      transformPastedHTML: (html) => html.replace(/<img[^>]+src=["']?(data|file|blob):[^>]*>/gi, ''),
      attributes: { class: 'rich p-3', dir: 'auto', 'data-placeholder': placeholder || 'כתבו כאן…' },
    },
    onUpdate: ({ editor: e }) => onChange(htmlOf(e as Editor)),
  })
  if (!editor) return null
  return (
    <div className="on-card rounded-xl border border-black/15 dark:border-white/15 overflow-hidden">
      <Toolbar editor={editor} onFiles={(files) => insert(editor.view, files)} />
      {busy && <div className="px-3 py-1 text-sm opacity-80">מעלה תמונה…</div>}
      <EditorContent editor={editor} />
    </div>
  )
}
