import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { callNative, isNative } from './lib/native'

// עד שההעדפה האישית נטענת הולכים לפי הגדרת המכשיר
document.documentElement.classList.toggle('calm', window.matchMedia('(prefers-reduced-motion: reduce)').matches)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// דף "אין חיבור" במקום שגיאת דפדפן. נדרש גם לאפליקציה בגוגל פליי (public/sw.js)
if (isNative) void callNative('ready').catch(() => undefined)
else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined))
}
