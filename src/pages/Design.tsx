/**
 * עיצוב: שני חלקים נפרדים –
 * 1. עיצוב כללי (משותף לכולם) – נשמר בענן; אצל עובד נשלח כהצעה לאישור.
 * 2. העדפות אישיות – רק אצלי (מצב כהה, מספר עמודות).
 */
import { useEffect, useState } from 'react'
import { useStore } from '../state/store'
import { useAuth } from '../state/auth'
import { Palette } from 'lucide-react'
import { ColorField, PageTitle, Range, Field } from '../components/ui'
import type { ThemeSettings } from '../lib/types'
import { defaultTheme } from '../lib/data'
import { ImagePick } from '../components/NodeEditor'
import { SITE_BG_MAX } from '../lib/image'
import { applyTheme, themeToDoc } from '../lib/applyTheme'
import { minCardOpacity, readableCard } from '../lib/contrast'

export default function Design() {
  const { theme, change, prefs, setPrefs, dark } = useStore()
  const { isAdmin } = useAuth()
  const [t, setT] = useState<ThemeSettings>(theme)
  const [syn, setSyn] = useState(theme.synonyms.map((g) => g.join(', ')).join('\n'))
  useEffect(() => { setT(theme); setSyn(theme.synonyms.map((g) => g.join(', ')).join('\n')) }, [theme])
  const set = (p: Partial<ThemeSettings>) => setT((x) => ({ ...x, ...p }))
  // תצוגה מקדימה חיה: כל שינוי נראה מיד על האתר, ואם יוצאים בלי לשמור – חוזר למה שהיה
  useEffect(() => { applyTheme(t, dark) }, [t, dark])
  useEffect(() => () => applyTheme(theme, dark), [theme, dark])
  useEffect(() => { if (location.hash === '#bg') document.getElementById('bg')?.scrollIntoView({ behavior: 'smooth' }) }, [])
  // מתחת לאטימות הזו הטקסט כבר לא נקרא על כל תמונה
  const minOpacity = minCardOpacity(readableCard(dark ? t.cardBgDark : t.cardBg), t.bgDim)
  const dirty = JSON.stringify(t) !== JSON.stringify(theme)

  const save = async () => {
    const synonyms = syn.split('\n').map((l) => l.split(',').map((s) => s.trim()).filter(Boolean)).filter((g) => g.length > 1)
    const after = { ...t, synonyms }
    await change([{ col: 'settings', id: 'theme', action: 'update', before: themeToDoc(theme), after: themeToDoc(after) }], 'שינוי העיצוב הכללי', 'theme')
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageTitle icon={<Palette size={22} />} sub="צבעים, תמונת רקע וגודל הכרטיסיות">עיצוב ותצוגה</PageTitle>

      <section className="panel p-4 shadow-sm space-y-4">
        <h2 className="font-semibold">👤 ההעדפות שלי <span className="text-xs font-normal opacity-75">(משפיע רק עליך)</span></h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="מצב תצוגה">
            <select className="input" value={prefs.dark === null ? 'auto' : prefs.dark ? 'dark' : 'light'} onChange={(e) => setPrefs({ dark: e.target.value === 'auto' ? null : e.target.value === 'dark' })}>
              <option value="auto">לפי המכשיר</option><option value="light">בהיר</option><option value="dark">כהה</option>
            </select>
          </Field>
          <Range label="מספר עמודות אישי (0 = לפי העיצוב הכללי)" value={prefs.columns} min={0} max={8} onChange={(columns) => setPrefs({ columns })} />
        </div>
      </section>

      <section className="panel p-4 shadow-sm space-y-4" id="bg">
        <h2 className="font-semibold">🖼️ תמונת רקע לאתר <span className="text-xs font-normal opacity-75">(השינויים נראים מיד · נשמרים בלחיצה על "{isAdmin ? 'שמירה לכולם' : 'שליחה לאישור'}")</span></h2>
        <ImagePick label="בחירת תמונה (אפשר גם לגרור לכאן)" value={t.bgImage} max={SITE_BG_MAX} preview={t.bgImage ? <img src={t.bgImage} alt="" className="h-20 w-36 object-cover rounded-lg" /> : null} onChange={(bgImage) => set({ bgImage })} />
        {t.bgImage && (
          <div className="grid sm:grid-cols-2 gap-5">
            <Range label="הכהיית התמונה (כדי שהטקסט ייקרא טוב)" value={t.bgDim ?? 0} min={0} max={90} unit="%" onChange={(bgDim) => set({ bgDim })} />
            <Range label="טשטוש התמונה" value={t.bgBlur ?? 0} min={0} max={20} unit="px" onChange={(bgBlur) => set({ bgBlur })} />
            <Range label="אטימות הכרטיסיות מעל התמונה" value={Math.max(t.cardOpacity ?? 100, minOpacity)} min={minOpacity} max={100} unit="%" onChange={(cardOpacity) => set({ cardOpacity })} />
            <Field label="איך התמונה ממלאת את המסך">
              <select className="input" value={t.bgFit ?? 'cover'} onChange={(e) => set({ bgFit: e.target.value as ThemeSettings['bgFit'] })}>
                <option value="cover">ממלאת את כל המסך (מומלץ)</option><option value="contain">כל התמונה נראית</option><option value="stretch">מתיחה לגודל המסך</option><option value="repeat">חזרה כמו טפט</option>
              </select>
            </Field>
            <Field label="מיקום התמונה">
              <select className="input" value={t.bgPos ?? 'center'} onChange={(e) => set({ bgPos: e.target.value as ThemeSettings['bgPos'] })}>
                <option value="center">מרכז</option><option value="top">למעלה</option><option value="bottom">למטה</option><option value="right">ימין</option><option value="left">שמאל</option>
              </select>
            </Field>
            <div className="flex items-end gap-2">
              <button className="btn btn-soft" onClick={() => set({ bgDim: 0, bgBlur: 0, cardOpacity: 100, bgFit: 'cover', bgPos: 'center' })}>איפוס הגדרות התמונה</button>
              <button className="btn btn-soft text-danger" onClick={() => set({ bgImage: undefined })}>הסרת התמונה</button>
            </div>
          </div>
        )}
        <div className="flex gap-2 justify-end">
          {dirty && <button className="btn btn-soft" onClick={() => setT(theme)}>ביטול השינויים</button>}
          <button className="btn btn-primary" disabled={!dirty} onClick={save}>{isAdmin ? 'שמירה לכולם' : 'שליחה לאישור'}</button>
        </div>
      </section>

      <section className="panel p-4 shadow-sm space-y-5">
        <h2 className="font-semibold">🎨 עיצוב כללי <span className="text-xs font-normal opacity-75">(משפיע על כל העובדים{!isAdmin && ' · יישלח לאישור המנהל'})</span></h2>
        <div className="grid sm:grid-cols-2 gap-5">
          <ColorField label="צבע ראשי" value={t.primary} onChange={(primary) => set({ primary: primary || defaultTheme.primary })} />
          <ColorField label="רקע האתר (בהיר)" value={t.background} onChange={(background) => set({ background: background || defaultTheme.background })} />
          <ColorField label="רקע כרטיסייה (בהיר)" value={t.cardBg} onChange={(cardBg) => set({ cardBg: cardBg || defaultTheme.cardBg })} />
          <ColorField label="רקע האתר (כהה)" value={t.backgroundDark} onChange={(backgroundDark) => set({ backgroundDark: backgroundDark || defaultTheme.backgroundDark })} />
          <ColorField label="רקע כרטיסייה (כהה)" value={t.cardBgDark} onChange={(cardBgDark) => set({ cardBgDark: cardBgDark || defaultTheme.cardBgDark })} />
          <Field label="פונט">
            <select className="input" value={t.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
              {['Rubik', 'Heebo', 'Assistant', 'Arial', 'system-ui'].map((f) => <option key={f} style={{ fontFamily: f }}>{f}</option>)}
            </select>
          </Field>
          <Range label="גודל טקסט בסיסי" value={t.baseFontSize} min={13} max={20} unit="px" onChange={(baseFontSize) => set({ baseFontSize })} />
          <Range label="עיגול פינות" value={t.radius} min={0} max={32} unit="px" onChange={(radius) => set({ radius })} />
          <Range label="מרווח בין כרטיסיות" value={t.gap} min={4} max={32} unit="px" onChange={(gap) => set({ gap })} />
          <Range label="גובה מינימלי לכרטיסייה" value={t.cardMinHeight} min={70} max={240} unit="px" onChange={(cardMinHeight) => set({ cardMinHeight })} />
          <Field label="צל כרטיסיות">
            <select className="input" value={t.shadow} onChange={(e) => set({ shadow: e.target.value as ThemeSettings['shadow'] })}>
              <option value="none">ללא</option><option value="sm">עדין</option><option value="md">בינוני</option><option value="lg">חזק</option>
            </select>
          </Field>
          <Range label="עמודות בטלפון" value={t.colsMobile} min={1} max={3} onChange={(colsMobile) => set({ colsMobile })} />
          <Range label="עמודות בטאבלט" value={t.colsTablet} min={2} max={5} onChange={(colsTablet) => set({ colsTablet })} />
          <Range label="עמודות במחשב" value={t.colsDesktop} min={2} max={8} onChange={(colsDesktop) => set({ colsDesktop })} />
          <Range label="עמודות במסך רחב" value={t.colsWide} min={3} max={10} onChange={(colsWide) => set({ colsWide })} />
        </div>
        <Field label="🔎 מילים נרדפות לחיפוש חכם (כל שורה = קבוצה, מופרדות בפסיק)">
          <textarea className="input min-h-36 font-mono text-sm" value={syn} onChange={(e) => setSyn(e.target.value)} />
        </Field>
        <div className="flex gap-2 justify-end">
          <button className="btn btn-soft" onClick={() => { setT(defaultTheme); setSyn(defaultTheme.synonyms.map((g) => g.join(', ')).join('\n')) }}>חזרה לברירת מחדל</button>
          <button className="btn btn-primary" onClick={save}>{isAdmin ? 'שמירה לכולם' : 'שליחה לאישור'}</button>
        </div>
      </section>
    </div>
  )
}
