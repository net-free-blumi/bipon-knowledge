/**
 * הקטנת תמונה בדפדפן ושמירה כ-data URL בתוך מסמך הכרטיסייה.
 * כך אין צורך ב-Firebase Storage (שדורש תוכנית בתשלום). מסמך מוגבל ל-1MB, לכן מקטינים ודוחסים.
 */
export async function resizeImage(file: File, maxSide: number, maxBytes: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('זה לא קובץ תמונה')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('לא הצלחתי לקרוא את התמונה')); i.src = url })
    let side = maxSide
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, side / Math.max(img.width, img.height))
      const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale))
      const c = document.createElement('canvas'); c.width = w; c.height = h
      c.getContext('2d')!.drawImage(img, 0, 0, w, h)
      for (const q of [0.85, 0.7, 0.55]) {
        let out = c.toDataURL('image/webp', q)
        if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q)
        if (out.length * 0.75 <= maxBytes) return out
      }
      side = Math.round(side * 0.75)
    }
    throw new Error('התמונה גדולה מדי')
  } finally { URL.revokeObjectURL(url) }
}
export const ICON_MAX = { side: 160, bytes: 25_000 }
export const BG_MAX = { side: 900, bytes: 150_000 }
export const SITE_BG_MAX = { side: 1600, bytes: 300_000 }
export const firstImage = (dt: DataTransfer | null) => [...(dt?.files ?? [])].find((f) => f.type.startsWith('image/'))
