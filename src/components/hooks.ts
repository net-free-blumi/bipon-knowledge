import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from '../state/store'

export function useWidth() {
  const [w, setW] = useState(() => window.innerWidth)
  useEffect(() => {
    const on = () => setW(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return w
}

/** מספר עמודות לפי גודל מסך, הגדרה כללית, העדפה אישית והגדרת הכרטיסייה */
export function useCols(override?: number) {
  const { theme, prefs } = useStore()
  const w = useWidth()
  const base = w < 640 ? theme.colsMobile : w < 1024 ? theme.colsTablet : w < 1600 ? theme.colsDesktop : theme.colsWide
  if (override && override > 0) return Math.min(override, w < 640 ? 2 : override)
  if (prefs.columns > 0) return Math.min(prefs.columns, w < 640 ? 3 : prefs.columns)
  return base
}

/** גובה שורה בגריד צמוד. לא 1px: בפיירפוקס גריד מוגבל ל-10,000 שורות */
const PACK_ROW = 4

/**
 * גריד צמוד: כל ריבוע נגמר איפה שהתוכן שלו נגמר, והריבוע הבא עולה למלא את הרווח שמתחתיו.
 * מחזיר ref לגריד; הגריד צריך את המחלקה pack-grid.
 */
export function usePackedGrid<T extends HTMLElement>(on: boolean, gap: number) {
  const ref = useRef<T>(null)
  // בלי מערך תלויות: ריבועים נוספים, נמחקים ומשנים סדר בכל רינדור
  useLayoutEffect(() => {
    const grid = ref.current
    if (!on || !grid) return
    const fit = (el: HTMLElement) => el.style.setProperty('--rows', String(Math.max(1, Math.ceil((el.offsetHeight + gap) / PACK_ROW))))
    const tiles = [...grid.children] as HTMLElement[]
    tiles.forEach(fit)
    const ro = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)))
    tiles.forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  })
  return ref
}
