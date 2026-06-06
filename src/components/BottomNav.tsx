import { NAV_ITEMS, type MainScreen } from './navItems'

interface BottomNavProps {
  active: MainScreen
  onChange: (screen: MainScreen) => void
}

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 bg-white/95 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur md:hidden"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
      aria-label="Navigasi utama"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-5 gap-0.5 px-2 py-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = item.id === active

          return (
            <button
              key={item.id}
              type="button"
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md text-[10px] font-semibold leading-tight transition ${
                isActive ? 'bg-brand-50 text-brand-700 shadow-sm' : 'text-slate-500 hover:bg-slate-50'
              }`}
              onClick={() => onChange(item.id)}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
