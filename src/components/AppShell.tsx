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
    ? 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm sm:h-12 sm:w-12'
    : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/30 sm:h-12 sm:w-12'
  const navButtonClass = (isActive: boolean) =>
    isHome
      ? `btn px-3 ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`
      : `btn px-3 ${isActive ? 'bg-white text-brand-700' : 'text-white/85 hover:bg-white/10 hover:text-white'}`
  const utilityButtonClass = isHome
    ? 'h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 sm:h-11 sm:w-11'
    : 'h-9 w-9 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10 hover:text-white sm:h-11 sm:w-11'
  const quickButtonClass = isHome
    ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm transition hover:bg-brand-700 sm:h-12 sm:w-12'
    : 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white shadow-sm ring-1 ring-white/25 transition hover:bg-white/30 sm:h-12 sm:w-12'

  return (
    <div className="min-h-screen bg-slate-50 pb-[calc(4rem+var(--safe-bottom))] text-slate-900 md:pb-0">
      <header className={headerClass} style={{ paddingTop: 'var(--safe-top)' }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-4 lg:px-8">
          <button
            type="button"
            className="flex min-w-0 items-center gap-2 text-left sm:gap-3"
            onClick={() => onNavigate('home')}
          >
            <span className={logoClass}>
              <ShieldCheck className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg font-bold tracking-normal sm:text-xl">{APP_NAME}</span>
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

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              className={`${utilityButtonClass} ${isHome ? 'hidden sm:inline-flex' : 'inline-flex'}`}
              title="Cari dokumen"
              aria-label="Cari dokumen"
              onClick={() => onNavigate('documents')}
            >
              <Search className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`relative ${utilityButtonClass} ${isHome ? 'hidden sm:inline-flex' : 'inline-flex'}`}
              title="Lihat tindak lanjut"
              aria-label="Lihat tindak lanjut"
              onClick={() => onNavigate('reports')}
            >
              <Bell className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              <span
                className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-orange-500 sm:right-2 sm:top-2 sm:h-2.5 sm:w-2.5 ${
                  isHome ? 'ring-2 ring-white' : 'ring-2 ring-brand-600'
                }`}
              />
            </button>
            <button
              type="button"
              className={quickButtonClass}
              title="Buat dokumen"
              aria-label="Buat dokumen"
              onClick={onQuickAction}
            >
              <Plus className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-3 py-3 sm:px-6 sm:py-6 lg:px-8">
        <div className="mb-3 sm:mb-5">
          <h1 className="text-2xl font-bold tracking-normal text-slate-950 sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-1 max-w-2xl text-sm leading-snug text-slate-500 sm:mt-2 sm:text-base sm:leading-relaxed">{subtitle}</p> : null}
        </div>
        {children}
      </main>

      <BottomNav active={activeScreen} onChange={onNavigate} />
    </div>
  )
}
