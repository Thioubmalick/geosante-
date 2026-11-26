import { Activity, BarChart3, Info, List, Map, Menu, Microscope, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

const NAV = [
  { to: '/carte', label: 'Carte', icon: Map },
  { to: '/etablissements', label: 'Établissements', icon: List },
  { to: '/statistiques', label: 'Statistiques', icon: BarChart3 },
  { to: '/analyse', label: 'Analyse spatiale', icon: Microscope },
  { to: '/a-propos', label: 'Sources', icon: Info },
]

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-bold text-slate-900">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
        <Activity className="size-5" aria-hidden="true" />
      </span>
      <span className="leading-tight">
        GéoSanté <span className="text-brand-700">Sénégal</span>
      </span>
    </Link>
  )
}

export function AppLayout() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const fullBleed = pathname.startsWith('/carte')

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-[1100] border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation principale">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={linkClass}>
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-slate-100 px-4 py-2 md:hidden" aria-label="Navigation mobile">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={(s) => `${linkClass(s)} flex w-full`} onClick={() => setOpen(false)}>
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className={fullBleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6'}>
        <Outlet />
      </main>

      {!fullBleed && (
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>GéoSanté Sénégal</p>
            <p>
              Données © <a className="underline hover:text-slate-800" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
            </p>
          </div>
        </footer>
      )}
    </div>
  )
}
