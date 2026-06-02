import { NAV_ITEMS, type MainScreen } from './navItems'

interface BottomNavProps {
  active: MainScreen
  onChange: (screen: MainScreen) => void
}

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-3xl grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = item.id === active

          return (
            <button
              key={item.id}
              type="button"
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                isActive ? 'text-brand-700' : 'text-slate-500'
              }`}
              onClick={() => onChange(item.id)}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
