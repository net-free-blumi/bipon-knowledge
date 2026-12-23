import { useEffect } from 'react'
import { canDial, splitPhones, telHref } from '../lib/phone'
import { useStore } from '../state/store'
import { copyText } from '../lib/util'

/** טקסט רגיל שמספרי הטלפון בתוכו ניתנים לחיוג */
export function PhoneText({ text }: { text: string }) {
  return <>{splitPhones(text).map((p, i) => (p.phone ? <a key={i} href={telHref(p.text)} dir="ltr" className="tel">{p.text}</a> : p.text))}</>
}

/** כל קישור חיוג באתר: בפלאפון נפתח החייגן, במחשב (שאין בו חייגן) המספר מועתק */
export function PhoneLinks() {
  const { toast } = useStore()
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href^="tel:"]') : null
      if (!a) return
      // שהלחיצה לא תפעיל גם את הריבוע שמסביב
      e.stopPropagation()
      if (canDial()) return
      e.preventDefault()
      const num = decodeURIComponent(a.getAttribute('href')!.slice(4))
      void copyText(num).then((ok) => toast(ok ? `המספר ${num} הועתק ✓` : 'ההעתקה נכשלה', ok ? 'ok' : 'err'))
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [toast])
  return null
}
