/**
 * עורך טקסט עשיר מבוסס Tiptap (ProseMirror) – יציב, תומך RTL/LTR, טבלאות, צבעים, קישורים ותמונות.
 */
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle, Color, FontSize, FontFamily, BackgroundColor } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import {
  Bold, Italic, Underline as UIcon, List, ListOrdered, AlignRight, AlignCenter, AlignLeft, Link2, Image as ImgIcon,
  Table as TableIcon, Code2, Quote, Heading1, Heading2, Undo2, Redo2, Eraser, Pilcrow,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { sanitize } from '../lib/util'
import { askText } from './Dialogs'

const FONTS = ['', 'Rubik', 'Heebo', 'Assistant', 'Arial', 'monospace']
const SIZES = ['', '12px', '14px', '16px', '18px', '22px', '28px', '36px']
const COLORS = ['#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#4f46e5', '#a855f7', '#ffffff']

function Btn({ on, active, title, children }: { on: () => void; active?: boolean; title: string; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onMouseDown={(e) => e.preventDefault()} onClick={on}
      className={`h-8 min-w-8 px-1.5 rounded-md flex items-center justify-center text-sm ${active ? 'bg-[var(--primary)] text-white' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}>
      {children}
    </button>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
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
    <div className="flex flex-wrap gap-0.5 p-1 border-b border-black/10 dark:border-white/10 sticky top-0 bg-[var(--card)] z-10">
      <Btn title="מודגש" on={() => c().toggleBold().run()} active={editor.isActive('bold')}><Bold size={16} /></Btn>
      <Btn title="נטוי" on={() => c().toggleItalic().run()} active={editor.isActive('italic')}><Italic size={16} /></Btn>
      <Btn title="קו תחתון" on={() => c().toggleUnderline().run()} active={editor.isActive('underline')}><UIcon size={16} /></Btn>
      <Btn title="כותרת גדולה" on={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })}><Heading1 size={16} /></Btn>
      <Btn title="כותרת קטנה" on={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })}><Heading2 size={16} /></Btn>
      <Btn title="פסקה" on={() => c().setParagraph().run()}><Pilcrow size={16} /></Btn>
      <select className="h-8 rounded-md bg-transparent text-sm border border-black/10 dark:border-white/10" title="גודל פונט"
        onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())} value="">
        {SIZES.map((s) => <option key={s} value={s}>{s || 'גודל'}</option>)}
      </select>
      <select className="h-8 rounded-md bg-transparent text-sm border border-black/10 dark:border-white/10" title="סוג פונט"
        onChange={(e) => (e.target.value ? c().setFontFamily(e.target.value).run() : c().unsetFontFamily().run())} value="">
        {FONTS.map((s) => <option key={s} value={s}>{s || 'פונט'}</option>)}
      </select>
      <div className="flex items-center gap-0.5 px-1" title="צבע טקסט">
        <span className="text-xs opacity-60">A</span>
        {COLORS.slice(0, 7).map((col) => (
          <button key={col} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setColor(col).run()} className="w-5 h-5 rounded-full border border-black/20" style={{ background: col }} aria-label={`צבע ${col}`} />
        ))}
      </div>
      <div className="flex items-center gap-0.5 px-1" title="צבע רקע">
        <span className="text-xs opacity-60">▇</span>
        {['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff'].map((col) => (
          <button key={col} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setBackgroundColor(col).run()} className="w-5 h-5 rounded border border-black/20" style={{ background: col }} aria-label={`רקע ${col}`} />
        ))}
      </div>
      <Btn title="ניקוי עיצוב" on={() => c().unsetAllMarks().unsetBackgroundColor().run()}><Eraser size={16} /></Btn>
      <Btn title="יישור לימין" on={() => c().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })}><AlignRight size={16} /></Btn>
      <Btn title="מרכז" on={() => c().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })}><AlignCenter size={16} /></Btn>
      <Btn title="יישור לשמאל" on={() => c().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })}><AlignLeft size={16} /></Btn>
      <Btn title="רשימה" on={() => c().toggleBulletList().run()} active={editor.isActive('bulletList')}><List size={16} /></Btn>
      <Btn title="מספור" on={() => c().toggleOrderedList().run()} active={editor.isActive('orderedList')}><ListOrdered size={16} /></Btn>
      <Btn title="הערה מודגשת" on={() => c().toggleBlockquote().run()} active={editor.isActive('blockquote')}><Quote size={16} /></Btn>
      <Btn title="קטע קוד" on={() => c().toggleCodeBlock().run()} active={editor.isActive('codeBlock')}><Code2 size={16} /></Btn>
      <Btn title="קישור" on={setLink} active={editor.isActive('link')}><Link2 size={16} /></Btn>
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
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TextStyle, Color, FontSize, FontFamily, BackgroundColor,
      TextAlign.configure({ types: ['heading', 'paragraph'], defaultAlignment: 'right' }),
      Image,
      TableKit.configure({ table: { resizable: false } }),
    ],
    content: sanitize(value || ''),
    editorProps: { attributes: { class: 'rich p-3', dir: 'auto', 'data-placeholder': placeholder || 'כתבו כאן…' } },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  })
  if (!editor) return null
  return (
    <div className="rounded-xl border border-black/15 dark:border-white/15 overflow-hidden">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}
