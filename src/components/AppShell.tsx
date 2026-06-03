import { Bell, Plus, Search, ShieldCheck } from 'lucide-react'
import { APP_NAME } from '../constants/app'
import { BottomNav } from './BottomNav'
import { NAV_ITEMS, type MainScreen } from './navItems'

interface AppShellProps {
  activeScreen: MainScreen
  title: string
  subtitle?: string
  children: React.ReactNode
  onNavigate: (screen: MainScreen) => void
  onQuickAction: () => void
}

export function AppShell({
  activeScreen,
  title,
  subtitle,
  children,
  onNavigate,
  onQuickAction,
}: AppShellProps) {
  const isHome = activeScreen === 'home'
  const headerClass = isHome
    ? 'sticky top-0 z-20 border-b border-slate-200 bg-white/95 text-slate-900 shadow-sm backdrop-blur'
    : 'sticky top-0 z-20 bg-gradient-to-br from-brand-700 via-brand-600 to-emerald-600 text-white shadow-lg shadow-brand-900/10'
  const logoClass = isHome
    ? 'flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm'
    : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/30'
  const navButtonClass = (isActive: boolean) =>
    isHome
      ? `btn px-3 ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`
      : `btn px-3 ${isActive ? 'bg-white text-brand-700' : 'text-white/85 hover:bg-white/10 hover:text-white'}`
  const utilityButtonClass = isHome
    ? 'h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900'
    : 'h-11 w-11 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10 hover:text-white'
  const quickButtonClass = isHome
    ? 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm transition hover:bg-brand-700 sm:h-14 sm:w-14'
    : 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white shadow-sm ring-1 ring-white/25 transition hover:bg-white/30 sm:h-14 sm:w-14'

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 md:pb-0">
      <header className={headerClass}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <button
            type="button"
            className="flex min-w-0 items-center gap-3 text-left"
            onClick={() => onNavigate('home')}
          >
            <span className={logoClass}>
              <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xl font-bold tracking-normal">{APP_NAME}</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = item.id === activeScreen

              return (
                <button
                  key={item.id}
                  type="button"
                  className={navButtonClass(isActive)}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              )
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={`${utilityButtonClass} ${isHome ? 'hidden sm:inline-flex' : 'inline-flex'}`}
              title="Cari dokumen"
              onClick={() => onNavigate('documents')}
            >
              <Search className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`relative ${utilityButtonClass} ${isHome ? 'hidden sm:inline-flex' : 'inline-flex'}`}
              title="Lihat tindak lanjut"
              onClick={() => onNavigate('reports')}
            >
              <Bell className="h-6 w-6" aria-hidden="true" />
              <span
                className={`absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-orange-500 ${
                  isHome ? 'ring-2 ring-white' : 'ring-2 ring-brand-600'
                }`}
              />
            </button>
            <button
              type="button"
              className={quickButtonClass}
              title="Buat dokumen"
              onClick={onQuickAction}
            >
              <Plus className="h-7 w-7" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5">
          <h1 className="text-3xl font-bold tracking-normal text-slate-950 sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-2 max-w-2xl text-base leading-relaxed text-slate-500">{subtitle}</p> : null}
        </div>
        {children}
      </main>

      <BottomNav active={activeScreen} onChange={onNavigate} />
    </div>
  )
}
