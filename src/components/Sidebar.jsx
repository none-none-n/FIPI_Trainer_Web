import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Flame,
  Home,
  Layers,
  ListChecks,
  Moon,
  Settings,
  Shapes,
  Sigma,
  Star,
  Sun,
  Table2,
  Wand2,
} from 'lucide-react'
import { NAV, THEMES, VIEW_TITLES } from '../lib/constants'

const ICONS = {
  Home,
  ListChecks,
  Layers,
  Flame,
  FunctionSquare: Sigma,
  BookOpen,
  Star,
  TriangleAlert: AlertTriangle,
  CalendarClock,
  Wand2,
  ChartColumn: BarChart3,
  Table2,
  Shapes,
}

function Icon({ name, size = 19 }) {
  const Component = ICONS[name] || Home
  return <Component size={size} strokeWidth={2} />
}

export default function Sidebar({ view, onNavigate, collapsed, onToggle, theme, version }) {
  const themeName = THEMES.find((t) => t.key === theme)?.name || 'Светлая'
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">Ф</div>
        <div className="brand-text">
          <div className="brand-title">ФИПИ</div>
          <div className="brand-sub">тренажёр ЕГЭ 2027</div>
        </div>
      </div>

      <nav className="nav">
        {NAV.map((item, index) =>
          item.section ? (
            <div className="nav-section" key={`s-${index}`}>
              {item.section}
            </div>
          ) : (
            <button
              key={item.key}
              className={`nav-item ${view === item.key ? 'active' : ''}`}
              onClick={() => onNavigate(item.key)}
              title={item.label}
            >
              <span className="nav-icon">
                <Icon name={item.icon} />
              </span>
              <span className="nav-label">{item.label}</span>
            </button>
          )
        )}
      </nav>

      <div className="sidebar-footer">
        <button
          className={`nav-item ${view === 'settings' ? 'active' : ''}`}
          onClick={() => onNavigate('settings')}
          title="Настройки"
        >
          <span className="nav-icon">
            <Settings size={19} />
          </span>
          <span className="nav-label">Настройки</span>
        </button>
        <div className="theme-line" onClick={() => onNavigate('settings')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {theme === 'light' ? <Sun size={14} /> : <Moon size={14} />}
            Тема: {themeName}
          </span>
        </div>
        <div className="version-line">версия {version}</div>
      </div>

      <button
        className="sidebar-handle"
        onClick={onToggle}
        title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
    </aside>
  )
}
