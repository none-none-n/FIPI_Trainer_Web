import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Filter, Search, Star } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'
import useResizableList from '../lib/useResizableList'

const TYPES = ['Все типы', 'Краткий ответ', 'Выбор ответа', 'Множественный выбор', 'Соответствие']
const LEVELS = ['Все уровни', 'базовый', 'повышенный']
const RANDOM_SORT = 'Случайный порядок'
const SORTS = ['По номеру', 'По теме', 'По уровню', 'По числу ошибок', RANDOM_SORT]

const PRESETS = {
  bank: { title: 'Банк заданий', subtitle: 'задания ФИПИ · фильтры, поиск и тренировка' },
  favorites: { title: 'Избранное', subtitle: 'задания, отмеченные звёздочкой' },
  errors: { title: 'Ошибки', subtitle: 'задания, где последний ответ был неверным' },
  extra: { title: 'Вне структуры', subtitle: 'задания старого формата, вне КИМ 2027' },
}

function levelRank(level) {
  return { базовый: 1, повышенный: 2, высокий: 3 }[level] || 4
}

export default function Tasks({
  preset = 'bank',
  tasks,
  statusMap,
  favorites,
  config,
  complaintEmail,
  initialTheme = '',
  initialSearch = '',
  onAttempt,
  onFavorite,
  onToast,
  navigate,
}) {
  const meta = PRESETS[preset] || PRESETS.bank
  const [number, setNumber] = useState(null)
  const [theme, setTheme] = useState(initialTheme)
  const [type, setType] = useState('Все типы')
  const [level, setLevel] = useState('Все уровни')
  const [status, setStatus] = useState('Любой статус')
  const [sort, setSort] = useState('По номеру')
  const [shuffleKey, setShuffleKey] = useState(0)
  const [search, setSearch] = useState(initialSearch)
  const [showFilters, setShowFilters] = useState(false)
  const [limit, setLimit] = useState(100)
  const [selectedUid, setSelectedUid] = useState(null)
  const { listWidth, listCollapsed, setListCollapsed, collapsed, narrow, startResize } =
    useResizableList('fipi.tasks')

  useEffect(() => setTheme(initialTheme), [initialTheme])
  useEffect(() => setSearch(initialSearch), [initialSearch])

  const themes = useMemo(
    () => [...new Set(tasks.flatMap((task) => task.themes || []))].sort((a, b) => a.localeCompare(b, 'ru')),
    [tasks]
  )

  const base = useMemo(() => {
    if (preset === 'favorites') return tasks.filter((t) => favorites.has(t.uid))
    if (preset === 'extra') return tasks.filter((t) => t.isExtra)
    if (preset === 'errors') {
      return tasks.filter((t) => {
        const st = statusMap[t.uid]
        return st && st.wrong > 0 && st.lastCorrect !== true
      })
    }
    return tasks.filter((t) => !t.isExtra)
  }, [tasks, favorites, statusMap, preset])

  const randomRank = useMemo(() => {
    const uids = base.map((t) => t.uid)
    for (let i = uids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[uids[i], uids[j]] = [uids[j], uids[i]]
    }
    return new Map(uids.map((uid, index) => [uid, index]))
  }, [shuffleKey, tasks, preset])

  const chooseSort = (value) => {
    setSort(value)
    if (value === RANDOM_SORT) setShuffleKey((key) => key + 1)
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    let list = base.filter((task) => {
      if (number !== null && task.number !== number) return false
      if (theme && !(task.themes || []).includes(theme)) return false
      if (type !== 'Все типы' && task.answerType !== type) return false
      if (level !== 'Все уровни' && task.level !== level) return false
      const st = statusMap[task.uid]
      if (status === 'Решённые' && !(st && st.lastCorrect === true)) return false
      if (status === 'С ошибками' && !(st && st.wrong > 0)) return false
      if (status === 'Не начатые' && st && st.attempts) return false
      if (status === 'Избранные' && !favorites.has(task.uid)) return false
      if (query) {
        const haystack = [
          ...(task.themes || []),
          task.image,
          task.answerType,
          task.note,
          task.source,
          String(task.number ?? ''),
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(query)) return false
      }
      return true
    })
    const dir = sort === 'По числу ошибок' ? -1 : 1
    list = [...list].sort((a, b) => {
      const stA = statusMap[a.uid]
      const stB = statusMap[b.uid]
      if (sort === 'По теме') return (a.themes?.[0] || '').localeCompare(b.themes?.[0] || '', 'ru')
      if (sort === 'По уровню') return levelRank(a.level) - levelRank(b.level)
      if (sort === 'По числу ошибок') return (stB?.wrong || 0) - (stA?.wrong || 0)
      if (sort === RANDOM_SORT) return (randomRank.get(a.uid) ?? 0) - (randomRank.get(b.uid) ?? 0)
      return (a.number ?? 999) - (b.number ?? 999)
    })
    return list
  }, [base, number, theme, type, level, status, sort, search, statusMap, favorites, randomRank])

  useEffect(() => setLimit(100), [preset, number, theme, type, level, status, sort, search])

  const index = Math.max(0, filtered.findIndex((t) => t.uid === selectedUid))
  const current = filtered[index]

  const resetFilters = () => {
    setNumber(null)
    setTheme('')
    setType('Все типы')
    setLevel('Все уровни')
    setStatus('Любой статус')
    setSort('По номеру')
    setSearch('')
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>{meta.title}</h1>
          <p>
            {base.length} {preset === 'extra' ? 'заданий вне структуры' : 'заданий'} · {meta.subtitle}
          </p>
        </div>
        <div className="head-actions">
          {preset === 'bank' && (
            <button className="btn btn-primary" onClick={() => navigate('marathon')}>
              Начать тренировку
            </button>
          )}
          {preset === 'errors' && (
            <button className="btn btn-primary" onClick={() => navigate('daily')}>
              Отработать ошибки
            </button>
          )}
        </div>
      </div>

      {preset !== 'extra' && (
        <div className="card card-pad" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="chip accent">Номер задания:</span>
            <div className="num-chips">
              <button className={`num-chip ${number === null ? 'active' : ''}`} onClick={() => setNumber(null)}>
                Все
              </button>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  className={`num-chip ${number === num ? 'active' : ''}`}
                  onClick={() => setNumber(number === num ? null : num)}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="card filter-card card-pad">
        <div className="filter-head" onClick={() => setShowFilters((v) => !v)}>
          <Filter size={17} />
          <h3>Фильтры</h3>
          <span style={{ flex: 1 }} />
          <span style={{ color: 'var(--muted)', fontSize: 13 }}>
            {showFilters ? 'Свернуть' : 'Показать фильтры'} {showFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </span>
        </div>
        {showFilters && (
          <div className="filter-body">
            <div className="filter-field wide">
              <label>Поиск</label>
              <div className="search" style={{ width: '100%' }}>
                <Search size={15} />
                <input
                  placeholder="Тема, файл, тип, номер…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="filter-field">
              <label>Тема КЭС</label>
              <select className="select" value={theme} onChange={(event) => setTheme(event.target.value)}>
                <option value="">Все темы</option>
                {themes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-field">
              <label>Тип ответа</label>
              <select className="select" value={type} onChange={(event) => setType(event.target.value)}>
                {TYPES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="filter-field">
              <label>Уровень</label>
              <select className="select" value={level} onChange={(event) => setLevel(event.target.value)}>
                {LEVELS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            {preset === 'bank' && (
              <div className="filter-field">
                <label>Статус</label>
                <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
                  {['Любой статус', 'Решённые', 'С ошибками', 'Не начатые', 'Избранные'].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="filter-field">
              <label>Сортировка</label>
              <select className="select" value={sort} onChange={(event) => chooseSort(event.target.value)}>
                {SORTS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="filter-field" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={resetFilters}>
                Сброс
              </button>
            </div>
          </div>
        )}
      </div>

      <div
        className={`tasks-layout with-list-resize ${collapsed ? 'collapsed' : ''}`}
        style={{ '--list-w': `${Math.round(listWidth)}px` }}
      >
        {collapsed ? (
          <button
            type="button"
            className="list-rail"
            onClick={() => setListCollapsed(false)}
            title="Показать список заданий"
          >
            <ChevronRight size={16} />
            <span>Задания</span>
          </button>
        ) : (
          <>
            <div className="card list-card">
              <div className="list-head">
                <h3>{preset === 'favorites' ? 'Избранные' : preset === 'errors' ? 'Ошибки' : 'Задания'}</h3>
                <span style={{ flex: 1 }} />
                <span className="muted">
                  {Math.min(limit, filtered.length)} из {filtered.length}
                </span>
                {!narrow && (
                  <button
                    type="button"
                    className="icon-btn list-collapse"
                    onClick={() => setListCollapsed(true)}
                    title="Свернуть список"
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}
              </div>
          <div className="list-scroll">
            {filtered.length === 0 && <div className="empty-hint">Ничего не найдено</div>}
            {filtered.slice(0, limit).map((task, i) => {
              const st = statusMap[task.uid]
              const fav = favorites.has(task.uid)
              return (
                <div
                  key={task.uid}
                  className={`task-row ${current?.uid === task.uid ? 'active' : ''}`}
                  onClick={() => setSelectedUid(task.uid)}
                >
                  <div className="task-badge">{task.isExtra ? '—' : task.number}</div>
                  <div className="task-row-main">
                    <div className="task-row-title">{(task.themes || [])[0] || 'Без темы'}</div>
                    <div className="task-row-sub">
                      {task.answerType}
                      {task.level && task.level !== '—' ? ` · ${task.level}` : ''}
                      {task.points ? ` · ${task.points} б.` : ''}
                      {st?.wrong ? ` · ошибок: ${st.wrong}` : ''}
                    </div>
                  </div>
                  <div className="task-row-side">
                    {st?.lastCorrect === true && <span className="chip ok">✓</span>}
                    {st?.lastCorrect === false && <span className="chip bad">✗</span>}
                    <button
                      className={`star ${fav ? 'on' : ''}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        onFavorite(task.uid)
                      }}
                      title="В избранное"
                    >
                      <Star size={16} fill={fav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
              )
            })}
            {filtered.length > limit && (
              <div className="list-more">
                <button className="btn" onClick={() => setLimit((v) => v + 100)}>
                  Показать ещё 100
                </button>
              </div>
            )}
          </div>
        </div>

            <div
              className="tasks-splitter"
              onPointerDown={startResize}
              title="Потяните, чтобы изменить ширину списка"
              role="separator"
              aria-orientation="vertical"
            />
          </>
        )}

        <div className="card card-pad">
          <TaskSolver
            tasks={filtered}
            index={index}
            onIndexChange={(next) => setSelectedUid(filtered[next]?.uid || null)}
            mode="training"
            favorites={favorites}
            statusMap={statusMap}
            complaintEmail={complaintEmail}
            onAttempt={onAttempt}
            onFavorite={onFavorite}
            onToast={onToast}
          />
        </div>
      </div>
    </div>
  )
}
