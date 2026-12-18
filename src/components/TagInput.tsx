import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { normTag } from '../lib/util'
import { TagChip } from './ui'

/** קלט תגיות עם השלמה אוטומטית ומניעת כפילויות */
export function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { tags } = useStore()
  const [text, setText] = useState('')
  const suggestions = useMemo(() => {
    const q = normTag(text)
    return [...tags.values()]
      .filter((t) => !value.includes(t.id) && (!q || t.id.includes(q) || t.name.toLowerCase().includes(q)))
      .slice(0, 8)
  }, [tags, text, value])

  const add = (raw: string) => {
    const t = normTag(raw)
    if (t && !value.includes(t)) onChange([...value, t])
    setText('')
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {value.map((t) => <TagChip key={t} tag={t} onRemove={() => onChange(value.filter((x) => x !== t))} />)}
      </div>
      <input
        className="input"
        placeholder="הוספת תגית… (Enter)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ',') && text.trim()) { e.preventDefault(); add(text) }
        }}
      />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {suggestions.map((t) => <TagChip key={t.id} tag={t.id} onClick={() => add(t.id)} />)}
        </div>
      )}
    </div>
  )
}
