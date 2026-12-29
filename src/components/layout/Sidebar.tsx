import {
  LayoutDashboard,
  Users,
  Calendar,
  FileText,
  Calculator,
  Lock,
  Settings,
  UserCircle,
} from 'lucide-react'
import { clsx } from 'clsx'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { iconaWhite, iconaBlue, logoBlu, logoBianco } from '../../assets/logos'
import { useProfiloStore } from '../../stores/profiloStore'
import { useBloccoStore } from '../../stores/bloccoStore'
import { versioneApp } from '../../lib/updaterService'
import { motion } from 'motion/react'
import { ENTRATA } from '../ui/Movimento'

export type NavRoute =
  | 'dashboard'
  | 'pazienti'
  | 'appuntamenti'
  | 'fatture'
  | 'tasse'
  | 'impostazioni'
  | 'profilo'

interface NavItem {
  id: NavRoute
  label: string
  icon: ReactNode
}

const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
  { id: 'pazienti', label: 'Pazienti', icon: <Users size={20} /> },
  { id: 'appuntamenti', label: 'Appuntamenti', icon: <Calendar size={20} /> },
  { id: 'fatture', label: 'Fatture', icon: <FileText size={20} /> },
  { id: 'tasse', label: 'Tasse', icon: <Calculator size={20} /> },
  { id: 'impostazioni', label: 'Impostazioni', icon: <Settings size={20} /> },
  { id: 'profilo', label: 'Profilo', icon: <UserCircle size={20} /> },
]

interface SidebarProps {
  activeRoute: NavRoute
  onNavigate: (route: NavRoute) => void
  collapsed: boolean
}

export function Sidebar({ activeRoute, onNavigate, collapsed }: SidebarProps) {
  const profilo = useProfiloStore((s) => s.profilo)
  const fotoProfilo = profilo?.fotoProfilo
  const { attivo: pinAttivo, blocca } = useBloccoStore()
  const [tooltip, setTooltip] = useState<{ label: string; y: number } | null>(null)
  const [versione, setVersione] = useState<string | null>(null)

  useEffect(() => {
    versioneApp().then(setVersione)
  }, [])

  return (
    <aside className="h-full bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 flex flex-col overflow-hidden">
      {/* Logo */}
      <div className={clsx('border-b border-gray-100 dark:border-gray-800 transition-all duration-300', collapsed ? 'px-2 pt-4 pb-3' : 'px-2 pt-4 pb-3')}>
        <div className="flex flex-col items-center gap-1">
          {collapsed ? (
            <img src={iconaBlue} alt="MyMedicalFlow" className="w-9 h-9 object-contain dark:hidden" />
          ) : (
            <img src={logoBlu} alt="MyMedicalFlow" className="w-36 h-36 object-contain dark:hidden" />
          )}
          {collapsed ? (
            <img src={iconaWhite} alt="MyMedicalFlow" className="w-9 h-9 object-contain hidden dark:block" />
          ) : (
            <img src={logoBianco} alt="MyMedicalFlow" className="w-36 h-36 object-contain hidden dark:block" />
          )}
          {!collapsed && (
            <div className="text-center">
              <h1 className="font-semibold text-gray-900 dark:text-white text-sm">
                MyMedicalFlow
              </h1>
              <p className="text-xs text-gray-400">Gestionale medico</p>
            </div>
          )}
        </div>
      </div>

      {/* Navigazione */}
      <nav className={clsx('flex-1 space-y-1 overflow-y-auto', collapsed ? 'p-2' : 'p-4')}>
        {navItems.map((item) => {
          const icon = item.id === 'profilo' && fotoProfilo ? (
            <img
              src={fotoProfilo}
              alt="Profilo"
              className="w-5 h-5 rounded-full object-cover flex-shrink-0"
            />
          ) : (
            <span className="flex-shrink-0">{item.icon}</span>
          )

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              onMouseEnter={collapsed ? (e) => {
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
                setTooltip({ label: item.label, y: rect.top + rect.height / 2 })
              } : undefined}
              onMouseLeave={collapsed ? () => setTooltip(null) : undefined}
              className={clsx(
                collapsed
                  ? 'relative flex items-center justify-center w-full p-3 rounded-xl text-gray-600 dark:text-gray-400 hover:bg-teal-50 dark:hover:bg-teal-900/20 hover:text-teal-700 dark:hover:text-teal-400 transition-all duration-200 cursor-pointer'
                  : 'relative nav-item w-full text-left',
                activeRoute === item.id && 'nav-item-active',
              )}
            >
              {activeRoute === item.id && (
                <motion.span
                  layoutId="voce-attiva"
                  // Si sposta solo cambiando pagina, non mentre la barra si comprime
                  layoutDependency={activeRoute}
                  transition={ENTRATA}
                  className="absolute inset-0 rounded-xl bg-teal-50 dark:bg-teal-900/30"
                />
              )}
              <span className="relative flex-shrink-0">{icon}</span>
              {!collapsed && (
                <motion.span className="relative" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={ENTRATA}>
                  {item.label}
                </motion.span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Tooltip fixed — outside sidebar to avoid overflow */}
      {collapsed && tooltip && (
        <motion.div
          key={tooltip.label}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={ENTRATA}
          className="pointer-events-none fixed z-[200] whitespace-nowrap rounded-lg bg-gray-900 dark:bg-gray-700 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{ left: '4.5rem', top: tooltip.y, y: '-50%' }}
        >
          <span className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900 dark:border-r-gray-700" />
          {tooltip.label}
        </motion.div>
      )}

      {/* Footer sidebar */}
      <div className={clsx('border-t border-gray-100 dark:border-gray-800', collapsed ? 'p-2' : 'p-4')}>
        {pinAttivo && (
          <button
            onClick={blocca}
            title="Blocca l'app"
            aria-label="Blocca l'app"
            className={clsx('nav-item w-full mb-2', collapsed ? 'justify-center' : 'text-left')}
          >
            <Lock size={20} className="flex-shrink-0" />
            {!collapsed && <span>Blocca</span>}
          </button>
        )}
        {!collapsed && (
          <p className="text-xs text-gray-400 text-center">
            {versione ? `v${versione}` : ''} — MyMedicalFlow
          </p>
        )}
        {collapsed && <p className="text-xs text-gray-400 text-center">{versione ? `v${versione}` : ''}</p>}
      </div>
    </aside>
  )
}
