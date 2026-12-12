import { useMemo, useState } from 'react'
import { ArrowLeft, Dices, Save, Play } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'

const SORTS = ['Краткий ответ', 'Выбор ответа', 'Множественный выбор', 'Соответствие']

export default function Generator({
  tasks,
  variants,
  statusMap,
  favorites,
  complaintEmail,
  onAttempt,
  onFavorite,
  onToast,
  onVariants,
}) {
  const main = useMemo(() => tasks.filter((t) => !t.isExtra), [tasks])
  const themes = useMemo(
    () => [...new Set(main.flatMap((t) => t.themes || []))].sort((a, b) => a.localeCompare(b, 'ru')),
    [main]
  )
  const [count, setCount] = useState(10)
  const [number, setNumber] = useState('')
  const [theme, setTheme] = useState('')
  const [type, setType] = useState('')
  const [level, setLevel] = useState('')
  const [session, setSession] = useState(null)
  const [saving, setSaving] = useState(false)

  const buildPool = () => {
    let pool = main
    if (number) pool = pool.filter((t) => t.number === Number(number))
    if (theme) pool = pool.filter((t) => (t.themes || []).includes(theme))
    if (type) pool = pool.filter((t) => t.answerType === type)
    if (level) pool = pool.filter((t) => t.level === level)
    return pool
  }

  const generate = () => {
    const pool = buildPool()
    if (!pool.length) {
      onToast?.('Под выбранные фильтры нет заданий')
      return
    }
    const copy = [...pool]
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    setSession({ name: 'Сгенерированный вариант', tasks: copy.slice(0, Math.min(count, copy.length)), variantId: null })
  }

  const saveVariant = async () => {
    if (!session || saving) return
    setSaving(true)
    try {
      const result = await window.api.createVariant({
        name: `${session.name} · ${new Date().toLocaleString('ru-RU')}`,
        uids: session.tasks.map((t) => t.uid),
      })
      onVariants?.(result.variants)
      onToast?.('Вариант сохранён')
    } finally {
      setSaving(false)
    }
  }

  const openSaved = (variant) => {
    const map = new Map(main.map((t) => [t.uid, t]))
    const list = variant.uids.map((uid) => map.get(uid)).filter(Boolean)
    if (!list.length) return
    setSession({ name: variant.name, tasks: list, variantId: variant.id })
  }

  if (session) {
    return (
      <div>
        <div className="page-head">
          <div>
            <h1>Вариант</h1>
            <p>{session.name} · заданий: {session.tasks.length}</p>
          </div>
          <div className="head-actions">
            <button className="btn" onClick={() => setSession(null)}>
              <ArrowLeft size={15} /> К генератору
            </button>
            {session.variantId === null && (
              <button className="btn btn-primary" onClick={saveVariant} disabled={saving}>
                <Save size={15} /> Сохранить вариант
              </button>
            )}
          </div>
        </div>
        <div className="card card-pad">
          <TaskSolver
            tasks={session.tasks}
            mode="variant"
            variantId={session.variantId}
            favorites={favorites}
            statusMap={statusMap}
            complaintEmail={complaintEmail}
            onAttempt={onAttempt}
            onFavorite={onFavorite}
            onToast={onToast}
            title="Вариант"
            onFinished={() => onToast?.('Вариант пройден')}
          />
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Генератор варианта</h1>
          <p>Случайная выборка от 1 до 100 заданий с фильтрами</p>
        </div>
      </div>

      <div className="grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 16, alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 className="section-title">Параметры варианта</h3>
          <div className="filter-body" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 10 }}>
            <div className="filter-field">
              <label>Количество заданий</label>
              <input
                className="input"
                type="number"
                min="1"
                max="100"
                value={count}
                onChange={(event) => setCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}
              />
            </div>
            <div className="filter-field">
              <label>Номер задания</label>
              <select className="select" value={number} onChange={(event) => setNumber(event.target.value)}>
                <option value="">Любой</option>
                {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => (
                  <option key={num} value={num}>{num}</option>
                ))}
              </select>
            </div>
            <div className="filter-field">
              <label>Тема КЭС</label>
              <select className="select" value={theme} onChange={(event) => setTheme(event.target.value)}>
                <option value="">Все темы</option>
                {themes.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="filter-field">
              <label>Тип ответа</label>
              <select className="select" value={type} onChange={(event) => setType(event.target.value)}>
                <option value="">Все типы</option>
                {SORTS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="filter-field">
              <label>Уровень</label>
              <select className="select" value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="">Все уровни</option>
                <option value="базовый">базовый</option>
                <option value="повышенный">повышенный</option>
              </select>
            </div>
            <div className="filter-field" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={generate}>
                <Dices size={16} /> Сгенерировать
              </button>
            </div>
          </div>
          <div className="modal-note">В пуле: {buildPool().length} заданий</div>
        </div>

        <div className="card card-pad">
          <h3 className="section-title">Сохранённые варианты</h3>
          <p className="section-sub">продолжить можно в любой момент</p>
          <div className="mini-list">
            {(variants || []).length === 0 && <div className="empty-hint">Сохранённых вариантов нет</div>}
            {(variants || []).map((variant) => (
              <div className="mini-row" key={variant.id}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{variant.name}</div>
                  <div className="muted">заданий: {variant.uids.length}</div>
                </div>
                <button className="btn btn-sm" onClick={() => openSaved(variant)}>
                  <Play size={13} /> Открыть
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
