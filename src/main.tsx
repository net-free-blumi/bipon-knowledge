import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// עד שההעדפה האישית נטענת הולכים לפי הגדרת המכשיר
document.documentElement.classList.toggle('calm', window.matchMedia('(prefers-reduced-motion: reduce)').matches)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
