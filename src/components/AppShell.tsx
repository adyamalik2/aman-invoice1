import { Plus, ShieldCheck } from 'lucide-react'
import { APP_NAME, APP_TAGLINE } from '../constants/app'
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
  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <button
            type="button"
            className="flex min-w-0 items-center gap-3 text-left"
            onClick={() => onNavigate('home')}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-600 text-white">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-bold">{APP_NAME}</span>
              <span className="hidden truncate text-xs text-slate-500 sm:block">{APP_TAGLINE}</span>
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
                  className={`btn px-3 ${
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              )
            })}
          </nav>

          <button type="button" className="btn btn-primary" onClick={onQuickAction}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Buat Dokumen</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        <div className="mb-5">
          <h1 className="text-2xl font-bold tracking-normal text-slate-950 sm:text-3xl">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
        </div>
        {children}
      </main>

      <BottomNav active={activeScreen} onChange={onNavigate} />
    </div>
  )
}
