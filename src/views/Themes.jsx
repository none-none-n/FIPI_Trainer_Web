import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'
import useResizableList from '../lib/useResizableList'

export default function Themes({
  tasks,
  statusMap,
  favorites,
  complaintEmail,
  onAttempt,
  onFavorite,
  onToast,
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const { listWidth, setListCollapsed, collapsed, narrow, startResize } =
    useResizableList('fipi.themes')

  const groups = useMemo(() => {
    const map = new Map()
    for (const task of tasks) {
      if (task.isExtra) continue
      for (const theme of task.themes || []) {
        if (!map.has(theme)) map.set(theme, [])
        map.get(theme).push(task)
      }
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ru'))
  }, [tasks])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return query ? groups.filter(([theme]) => theme.toLowerCase().includes(query)) : groups
  }, [groups, search])

  const activeTheme = selected || filtered[0]?.[0] || null
  const themeTasks = groups.find(([theme]) => theme === activeTheme)?.[1] || []

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Темы КЭС</h1>
          <p>{groups.length} тем · выберите тему и решайте задания справа</p>
        </div>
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
            title="Показать список тем"
          >
            <ChevronRight size={16} />
            <span>Темы</span>
          </button>
        ) : (
          <>
            <div className="card list-card">
              <div className="list-head">
                <div className="search" style={{ width: 'auto', flex: 1, minWidth: 0 }}>
                  <Search size={15} />
                  <input
                    placeholder="Поиск темы…"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                {!narrow && (
                  <button
                    type="button"
                    className="icon-btn list-collapse"
                    onClick={() => setListCollapsed(true)}
                    title="Свернуть список тем"
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}
              </div>
              <div className="list-scroll">
                {filtered.map(([theme, list]) => (
                  <button
                    key={theme}
                    className={`quick-row ${theme === activeTheme ? 'active' : ''}`}
                    style={theme === activeTheme ? { background: 'var(--accent-soft)' } : undefined}
                    onClick={() => setSelected(theme)}
                  >
                    <span className="quick-main">
                      <span className="quick-title" style={{ fontSize: 13 }}>{theme}</span>
                      <span className="quick-sub">{list.length} заданий</span>
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && <div className="empty-hint">Темы не найдены</div>}
              </div>
            </div>

            <div
              className="tasks-splitter"
              onPointerDown={startResize}
              title="Потяните, чтобы изменить ширину списка тем"
              role="separator"
              aria-orientation="vertical"
            />
          </>
        )}

        <div className="card card-pad">
          {activeTheme ? (
            <TaskSolver
              key={activeTheme}
              tasks={themeTasks}
              mode="training"
              favorites={favorites}
              statusMap={statusMap}
              complaintEmail={complaintEmail}
              onAttempt={onAttempt}
              onFavorite={onFavorite}
              onToast={onToast}
              subtitle={activeTheme}
            />
          ) : (
            <div className="empty-hint">Выберите тему</div>
          )}
        </div>
      </div>
    </div>
  )
}
