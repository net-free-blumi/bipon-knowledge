import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/auth'
import { StoreProvider, useStore } from './state/store'
import { isConfigured } from './lib/firebase'
import TopBar from './components/TopBar'
import { Toasts } from './components/ui'
import { DialogHost } from './components/Dialogs'
import NodePage from './pages/NodePage'
import { Denied, Loading, Login, NotConfigured } from './pages/Gate'

const Review = lazy(() => import('./pages/Review'))
const History = lazy(() => import('./pages/History'))
const Users = lazy(() => import('./pages/Users'))
const Tags = lazy(() => import('./pages/Tags'))
const Design = lazy(() => import('./pages/Design'))
const Export = lazy(() => import('./pages/Export'))
import Diag from './pages/Diag'
const Favorites = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Favorites })))
const Trash = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Trash })))
const Online = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Online })))

/** מחיל את העיצוב הכללי + מצב כהה כמשתני CSS */
function ThemeApplier() {
  const { theme, dark } = useStore()
  useEffect(() => {
    const r = document.documentElement
    r.classList.toggle('dark', dark)
    r.style.setProperty('--primary', theme.primary)
    r.style.setProperty('--bg', dark ? theme.backgroundDark : theme.background)
    r.style.setProperty('--card', dark ? theme.cardBgDark : theme.cardBg)
    r.style.setProperty('--radius', `${theme.radius}px`)
    r.style.setProperty('--gap', `${theme.gap}px`)
    r.style.setProperty('--font', `'${theme.fontFamily}'`)
    r.style.setProperty('--base', `${theme.baseFontSize}px`)
    if (theme.bgImage) r.style.setProperty('--bg-image', `url("${theme.bgImage}")`)
    else r.style.removeProperty('--bg-image')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.primary)
  }, [theme, dark])
  return null
}

function Shell() {
  return (
    <StoreProvider>
      <ThemeApplier />
      <div className="min-h-dvh text-slate-900 dark:text-slate-100">
        <TopBar />
        <main className="max-w-[1800px] mx-auto px-3 sm:px-5 py-4 pb-24">
          <Suspense fallback={<div className="p-10 text-center opacity-60">טוען…</div>}>
            <Routes>
              <Route path="/" element={<NodePage />} />
              <Route path="/n/:id" element={<NodePage />} />
              <Route path="/review" element={<Review />} />
              <Route path="/history" element={<History />} />
              <Route path="/users" element={<Users />} />
              <Route path="/tags" element={<Tags />} />
              <Route path="/tags/:tag" element={<Tags />} />
              <Route path="/design" element={<Design />} />
              <Route path="/export" element={<Export />} />
              <Route path="/diag" element={<Diag />} />
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/trash" element={<Trash />} />
              <Route path="/online" element={<Online />} />
              <Route path="*" element={<NodePage />} />
            </Routes>
          </Suspense>
        </main>
        <Toasts />
        <DialogHost />
      </div>
    </StoreProvider>
  )
}

function Gate() {
  const { status } = useAuth()
  if (status === 'loading' || status === 'checking') return <Loading />
  if (status === 'signedOut') return <Login />
  if (status === 'denied') return <Denied />
  if (status === 'blocked') return <Denied blocked />
  return <Shell />
}

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
