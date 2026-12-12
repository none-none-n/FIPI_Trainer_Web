import { useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Flame,
  ListChecks,
  Star,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatClock, formatMinutes, plural } from '../lib/format'

function Ring({ percent }) {
  const r = 62
  const c = 2 * Math.PI * r
  return (
    <div className="hero-ring">
      <svg viewBox="0 0 150 150" width="150" height="150">
        <circle cx="75" cy="75" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="11" />
        <circle
          cx="75"
          cy="75"
          r={r}
          fill="none"
          stroke="#9db4ff"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * Math.min(100, percent)) / 100}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div style={{ textAlign: 'center' }}>
        <div className="ring-value">{Math.round(percent)}%</div>
        <div className="ring-label">банка</div>
      </div>
    </div>
  )
}

export default function Dashboard({ tasks, stats, favorites, statusMap, config, navigate }) {
  const total = tasks.filter((t) => !t.isExtra).length
  const solved = stats?.uniqueTasks || 0
  const percent = total ? (solved / total) * 100 : 0

  const streak = useMemo(() => {
    const days = new Set((stats?.activity || []).filter((d) => d.correct + d.wrong > 0).map((d) => d.day))
    let count = 0
    const cursor = new Date()
    for (let i = 0; i < 400; i += 1) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`
      if (days.has(key)) {
        count += 1
        cursor.setDate(cursor.getDate() - 1)
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1)
      } else {
        break
      }
    }
    return count
  }, [stats])

  const errors = tasks.filter((task) => {
    const st = statusMap?.[task.uid]
    return st && st.wrong > 0 && st.lastCorrect !== true
  }).length

  const marathonIndex = Number(config?.marathonIndex || 0)
  const chartData = (stats?.activity || []).map((day) => ({
    ...day,
    label: day.label,
    всего: day.correct + day.wrong,
  }))

  const quick = [
    {
      icon: Flame,
      title: 'Марафон',
      sub: `позиция ${marathonIndex + 1} из ${tasks.filter((t) => !t.isExtra).length} · ${Math.round((marathonIndex / Math.max(1, total)) * 100)}%`,
      action: () => navigate('marathon'),
      label: 'Продолжить',
    },
    {
      icon: CalendarClock,
      title: 'Ежедневная отработка',
      sub: `ждут разбора: ${stats?.dailyDue || 0} · нужно 5 верных дней`,
      action: () => navigate('daily'),
      label: 'Открыть',
    },
    {
      icon: AlertTriangle,
      title: 'Ошибки',
      sub: `заданий с ошибками: ${errors}`,
      action: () => navigate('errors'),
      label: 'Разобрать',
    },
    {
      icon: Star,
      title: 'Избранное',
      sub: `сохранено заданий: ${favorites?.size || 0}`,
      action: () => navigate('favorites'),
      label: 'Открыть',
    },
  ]

  return (
    <div>
      <div className="hero">
        <div className="hero-copy">
          <div className="hero-kicker">ФИЗИКА · БАНК ФИПИ · ЕГЭ 2027</div>
          <h2>Готовы продолжить?</h2>
          <p>
            Разобрано {solved} из {total} заданий банка. Ошибки, избранное и
            ежедневная отработка — в одном месте.
          </p>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => navigate('marathon')}>
              Продолжить марафон <ArrowRight size={16} />
            </button>
            {(stats?.dailyDue || 0) > 0 && (
              <button className="btn btn-ghost" onClick={() => navigate('daily')}>
                <CalendarClock size={16} /> Отработать ошибки · {stats.dailyDue}
              </button>
            )}
          </div>
        </div>
        <Ring percent={percent} />
      </div>

      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-label">Сегодня</div>
          <div className="stat-value">{formatClock(stats?.usageToday || 0)}</div>
          <div className="stat-sub">решено {stats?.solvedToday || 0}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Точность</div>
          <div className="stat-value">{stats?.attemptsTotal ? `${stats.accuracy}%` : '—'}</div>
          <div className="stat-sub">
            верно {stats?.correctTotal || 0} из {stats?.attemptsTotal || 0}
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Серия дней</div>
          <div className="stat-value neutral">{streak}</div>
          <div className="stat-sub">
            {streak ? `${plural(streak, 'день', 'дня', 'дней')} подряд` : 'занятий подряд'}
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Отработано</div>
          <div className="stat-value neutral">{stats?.mastered || 0}</div>
          <div className="stat-sub">заданий по 5 дней</div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="card card-pad">
          <h3 className="section-title">Продолжить обучение</h3>
          <p className="section-sub">Быстрый доступ к текущим действиям</p>
          <div className="quick-list">
            {quick.map((item) => {
              const Icon = item.icon
              return (
                <button className="quick-row" key={item.title} onClick={item.action}>
                  <span className="quick-icon">
                    <Icon size={18} />
                  </span>
                  <span className="quick-main">
                    <span className="quick-title">{item.title}</span>
                    <span className="quick-sub">{item.sub}</span>
                  </span>
                  <span className="quick-arrow">{item.label} →</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="card card-pad">
          <h3 className="section-title">Активность за 7 дней</h3>
          <p className="section-sub">верные и ошибочные ответы</p>
          <div style={{ height: 210 }}>
            {chartData.some((d) => d.correct + d.wrong > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="okFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="correct" name="верно" stroke="var(--accent)" strokeWidth={2} fill="url(#okFill)" />
                  <Area type="monotone" dataKey="wrong" name="ошибки" stroke="var(--bad)" strokeWidth={2} fillOpacity={0} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-hint">Пока нет данных — решите первое задание</div>
            )}
          </div>
        </div>
      </div>

      <div className="dash-grid" style={{ marginTop: 16 }}>
        <div className="card card-pad">
          <h3 className="section-title">Последние ошибки</h3>
          <p className="section-sub">с причинами из разбора</p>
          <div className="mini-list">
            {(stats?.recentErrors || []).length === 0 && (
              <div className="empty-hint">Ошибок пока нет</div>
            )}
            {(stats?.recentErrors || []).map((row) => (
              <div className="mini-row" key={row.uid}>
                <span className="chip bad">{row.title}</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {row.theme}
                </span>
                <span className="muted">{row.reason}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card card-pad">
          <h3 className="section-title">Частые причины ошибок</h3>
          <p className="section-sub">что мешает чаще всего</p>
          <div className="mini-list">
            {(stats?.reasons || []).length === 0 && <div className="empty-hint">Пока нет данных</div>}
            {(stats?.reasons || []).map((row) => (
              <div className="mini-row" key={row.reason}>
                <span style={{ flex: 1 }}>{row.reason}</span>
                <span className="chip bad">{row.count}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, color: 'var(--muted)', fontSize: 12 }}>
            Всего времени в решениях: {formatMinutes(stats?.taskTimeTotal || 0)}
          </div>
        </div>
      </div>
    </div>
  )
}
