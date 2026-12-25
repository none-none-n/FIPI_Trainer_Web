import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Moon, Search, Settings as SettingsIcon, Sun } from 'lucide-react'
import Sidebar from './components/Sidebar'
import Welcome from './components/Welcome'
import UpdateBanner from './components/UpdateBanner'
import { Toast } from './components/Common'
import { VIEW_TITLES } from './lib/constants'
import { todayText } from './lib/format'

const Dashboard = lazy(() => import('./views/Dashboard'))
const Tasks = lazy(() => import('./views/Tasks'))
const Themes = lazy(() => import('./views/Themes'))
const Marathon = lazy(() => import('./views/Marathon'))
const Daily = lazy(() => import('./views/Daily'))
const Generator = lazy(() => import('./views/Generator'))
const Stats = lazy(() => import('./views/Stats'))
const Plan = lazy(() => import('./views/Plan'))
const Formulas = lazy(() => import('./views/Formulas'))
const Theory = lazy(() => import('./views/Theory'))
const Settings = lazy(() => import('./views/Settings'))

const SUBTITLES = {
  dashboard: 'Коротко о прогрессе и следующие шаги',
  tasks: '1782 задания ФИПИ · фильтры, поиск и тренировка',
  themes: '134 темы КЭС · задания выбранной темы',
  marathon: 'Все задания подряд · позиция сохраняется',
  formulas: '191 формула · исходный математический редактор',
  theory: 'Курс Stepik · теория и видео по всем темам',
  favorites: 'Задания, отмеченные звёздочкой',
  errors: 'Разбор ошибок и причины',
  daily: '5 верных дней подряд снимают задание',
  generator: 'Случайный вариант с фильтрами',
  stats: 'Точность, время и прогресс',
  plan: 'Структура экзамена 2027',
  extra: 'Задания старого формата',
  settings: 'Оформление, звук, данные и контакты',
}

export default function App() {
  const initialView = new URLSearchParams(window.location.search).get('view') || 'dashboard'
  const [boot, setBoot] = useState(null)
  const [view, setView] = useState(initialView)
  const [config, setConfigState] = useState(null)
  const [statusMap, setStatusMap] = useState({})
  const [dailyMap, setDailyMap] = useState({})
  const [favorites, setFavorites] = useState(new Set())
  const [stats, setStats] = useState(null)
  const [variants, setVariants] = useState([])
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  const [welcome, setWelcome] = useState(false)
  const [theory, setTheory] = useState(null)
  const [update, setUpdate] = useState(null)
  const toastTimer = useRef(null)
  const audioRef = useRef(null)

  const showToast = useCallback((text) => {
    setToast(text)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2800)
  }, [])

  const applyPayload = (payload) => {
    setConfigState(payload.config)
    setStatusMap(payload.statusMap || {})
    setDailyMap(payload.dailyMap || {})
    setFavorites(new Set(payload.favorites || []))
    setStats(payload.stats || null)
    setVariants(payload.variants || [])
    setTheory(payload.theory || null)
  }

  useEffect(() => {
    const offUpdate = window.api.onUpdate((payload) => setUpdate((prev) => ({ ...prev, ...payload })))
    const offContent = window.api.onContent((content) => {
      setTheory(content)
      showToast('Теория и задания обновлены')
    })
    return () => {
      offUpdate()
      offContent()
    }
  }, [showToast])

  useEffect(() => {
    let cancelled = false
    window.api
      .bootstrap()
      .then((payload) => {
        if (cancelled) return
        setBoot(payload)
        applyPayload(payload)
        if (!payload.config?.welcomeSeen) setWelcome(true)
      })
      .catch((error) => {
        console.error(error)
        showToast('Не удалось загрузить данные приложения')
      })
    return () => {
      cancelled = true
    }
  }, [showToast])

  useEffect(() => {
    document.documentElement.dataset.theme = config?.theme || 'light'
  }, [config?.theme])

  // Учёт активного времени, как в исходном приложении.
  useEffect(() => {
    if (!config) return undefined
    const timer = setInterval(() => {
      if (document.hasFocus()) window.api.addUsage(20)
    }, 20000)
    return () => clearInterval(timer)
  }, [Boolean(config)])

  useEffect(() => {
    if (!config) return undefined
    const timer = setInterval(() => {
      if (document.hasFocus() && (view === 'dashboard' || view === 'stats')) {
        window.api.getStats().then(setStats)
      }
    }, 60000)
    return () => clearInterval(timer)
  }, [view, Boolean(config)])

  const playTone = (ok) => {
    const enabled = ok ? config?.soundSuccess !== false : config?.soundError !== false
    if (!enabled) return
    try {
      const ctx = audioRef.current || new AudioContext()
      audioRef.current = ctx
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = ok ? 660 : 220
      gain.gain.setValueAtTime(0.06, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.2)
    } catch (_) {}
  }

  const setConfig = async (patch) => {
    setConfigState((prev) => ({ ...(prev || {}), ...patch, ...(patch.theme ? { themeChosen: true } : {}) }))
    const next = await window.api.setConfig(patch)
    setConfigState(next)
  }

  const navigate = (key) => {
    setView(key)
    if (key !== 'tasks') setSearch('')
  }

  const onAttempt = (result, task) => {
    setStatusMap(result.statusMap || {})
    setDailyMap(result.dailyMap || {})
    setStats(result.stats || null)
    const ok = Boolean(result.info?.lastCorrect ?? result.statusMap?.[task.uid]?.lastCorrect)
    playTone(ok)
    if (result.info?.done) showToast('Задание отработано: 5 верных дней подряд!')
  }

  const onFavorite = async (uid) => {
    const result = await window.api.toggleFavorite(uid)
    if (result) {
      setFavorites(new Set(result.favorites))
      showToast(result.isFavorite ? 'Добавлено в избранное' : 'Убрано из избранного')
    }
  }

  const onReset = (payload) => {
    setBoot(payload)
    applyPayload(payload)
  }

  const closeWelcome = () => {
    setWelcome(false)
    setConfig({ welcomeSeen: true })
  }

  if (!boot || !config) {
    return (
      <div className="splash">
        <div className="splash-inner">
          <div className="splash-logo">Ф</div>
          <h1>ФИПИ · Тренажёр</h1>
          <p>Загружаем банк заданий и прогресс…</p>
        </div>
      </div>
    )
  }

  const solverProps = {
    favorites,
    statusMap,
    dailyMap,
    complaintEmail: boot.complaintEmail,
    onAttempt,
    onFavorite,
    onToast: showToast,
  }

  let content = null
  if (view === 'dashboard') {
    content = (
      <Dashboard
        tasks={boot.tasks}
        stats={stats}
        favorites={favorites}
        statusMap={statusMap}
        config={config}
        navigate={navigate}
      />
    )
  } else if (view === 'tasks' || view === 'favorites' || view === 'errors' || view === 'extra') {
    content = (
      <Tasks
        key={view}
        preset={view === 'tasks' ? 'bank' : view}
        tasks={boot.tasks}
        statusMap={statusMap}
        favorites={favorites}
        config={config}
        complaintEmail={boot.complaintEmail}
        initialSearch={view === 'tasks' ? search : ''}
        onAttempt={onAttempt}
        onFavorite={onFavorite}
        onToast={showToast}
        navigate={navigate}
      />
    )
  } else if (view === 'themes') {
    content = <Themes tasks={boot.tasks} {...solverProps} />
  } else if (view === 'marathon') {
    content = (
      <Marathon
        tasks={boot.tasks.filter((t) => !t.isExtra)}
        config={config}
        onConfig={setConfig}
        {...solverProps}
      />
    )
  } else if (view === 'daily') {
    content = <Daily tasks={boot.tasks} {...solverProps} config={config} />
  } else if (view === 'generator') {
    content = (
      <Generator
        tasks={boot.tasks}
        variants={variants}
        onVariants={setVariants}
        {...solverProps}
      />
    )
  } else if (view === 'stats') {
    content = <Stats stats={stats} onToast={showToast} />
  } else if (view === 'plan') {
    content = <Plan plan={boot.plan} tasks={boot.tasks} stats={stats} />
  } else if (view === 'formulas') {
    content = <Formulas onToast={showToast} />
  } else if (view === 'theory') {
    content = theory ? <Theory key={theory.version} course={theory} onToast={showToast} /> : null
  } else if (view === 'settings') {
    content = (
      <Settings
        config={config}
        setConfig={setConfig}
        stats={stats}
        contacts={boot.contacts}
        complaintEmail={boot.complaintEmail}
        paths={boot.paths}
        version={boot.version}
        onReset={onReset}
        onShowWelcome={() => setWelcome(true)}
        onToast={showToast}
      />
    )
  }

  return (
    <div className={`app ${config.sidebarCollapsed ? 'collapsed' : ''}`}>
      <Sidebar
        view={view}
        onNavigate={navigate}
        collapsed={Boolean(config.sidebarCollapsed)}
        onToggle={() => setConfig({ sidebarCollapsed: !config.sidebarCollapsed })}
        theme={config.theme}
        version={boot.version}
      />
      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <div className="crumbs-title">ФИПИ · ЕГЭ 2027</div>
            <div className="crumbs-sub">физика · тренажёр банка заданий</div>
          </div>
          <div className="topbar-spacer" />
          <div className="top-stat">{todayText()}</div>
          <div className="top-stat">
            решено <b>{stats?.solvedToday || 0}</b> · точность{' '}
            <b>{stats?.attemptsTotal ? `${stats.accuracy}%` : '—'}</b>
          </div>
          <div className="search">
            <Search size={15} />
            <input
              placeholder="Поиск по заданиям…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  setView('tasks')
                }
              }}
            />
          </div>
          <button
            className="icon-btn"
            title={config.theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}
            onClick={() => setConfig({ theme: config.theme === 'light' ? 'dark' : 'light' })}
          >
            {config.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button className="icon-btn" title="Настройки" onClick={() => navigate('settings')}>
            <SettingsIcon size={18} />
          </button>
        </header>
        <main className="content">
          <Suspense fallback={<div className="view-loading">Загрузка раздела…</div>}>
            {content}
          </Suspense>
        </main>
      </div>

      <UpdateBanner update={update} onInstall={() => window.api.installUpdate()} />
      {toast && <Toast text={toast} />}
      {welcome && (
        <Welcome contacts={boot.contacts} email={boot.complaintEmail} onClose={closeWelcome} />
      )}
    </div>
  )
}
