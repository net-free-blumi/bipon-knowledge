import { createContext, useContext } from 'react'
import { useStore } from '../state/store'
import { themeColors } from '../lib/applyTheme'

/** צבע הרקע שעליו מוצג התוכן. ריק = הצבע הרגיל של כרטיסייה */
export const Surface = createContext<string | undefined>(undefined)

/** צבע הכרטיסייה כפי שהוא מוצג */
export function useCardColor(): string {
  const { theme, dark } = useStore()
  return themeColors(theme, dark).card
}

/** הצבע שמולו בודקים אם טקסט נקרא (לוקח בחשבון כרטיסייה שקופה מעל תמונת רקע) */
export function useBackdrop(): string {
  const { theme, dark } = useStore()
  return themeColors(theme, dark).backdrop
}

export function useSurface(): string {
  const base = useBackdrop()
  return useContext(Surface) ?? base
}
