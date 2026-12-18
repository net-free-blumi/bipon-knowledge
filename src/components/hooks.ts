import { useEffect, useState } from 'react'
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
