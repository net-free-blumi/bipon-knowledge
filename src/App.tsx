import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/auth'
import { StoreProvider, useStore } from './state/store'
import { isConfigured } from './lib/firebase'
import TopBar from './components/TopBar'
import { Aurora, Credit, Loader, PressLight, RouteFx } from './components/Fx'
import { LockOffer } from './components/AppLock'
import { PhoneLinks } from './components/Phone'
import { Toasts } from './components/ui'
import { DialogHost } from './components/Dialogs'
import { LightboxHost } from './components/Img'
import NodePage from './pages/NodePage'
import { Denied, Loading, Login, NotConfigured } from './pages/Gate'

const Review = lazy(() => import('./pages/Review'))
const History = lazy(() => import('./pages/History'))
const Users = lazy(() => import('./pages/Users'))
const Tags = lazy(() => import('./pages/Tags'))
const Design = lazy(() => import('./pages/Design'))
const Export = lazy(() => import('./pages/Export'))
import Diag from './pages/Diag'
import { applyTheme } from './lib/applyTheme'
const Favorites = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Favorites })))
const Trash = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Trash })))
const Online = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Online })))

/** מחיל את העיצוב הכללי + מצב כהה כמשתני CSS */
function ThemeApplier() {
  const { theme, dark, motion } = useStore()
  useEffect(() => { document.documentElement.classList.toggle('calm', !motion) }, [motion])
  useEffect(() => { applyTheme(theme, dark) }, [theme, dark])
  return null
}

function Shell() {
  return (
    <StoreProvider>
      <ThemeApplier />
      <PhoneLinks />
      <RouteFx />
      <PressLight />
      <Aurora />
      <div className="min-h-dvh text-[var(--page-fg)]">
        <TopBar />
        <main className="max-w-[1800px] mx-auto px-3 sm:px-5 py-4 pb-24">
          <Suspense fallback={<div className="py-16"><Loader text="רגע, נטען" /></div>}>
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
        <Credit />
        <Toasts />
        <DialogHost />
        <LockOffer />
        <LightboxHost />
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
