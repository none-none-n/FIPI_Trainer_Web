import { useState } from 'react'
import { Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatClock, formatMinutes } from '../lib/format'

export default function Stats({ stats, onToast }) {
  const [tab, setTab] = useState('summary')
  const [exporting, setExporting] = useState(false)

  if (!stats) return <div className="empty-hint">Загрузка статистики…</div>

  const exportExcel = async () => {
    setExporting(true)
    try {
      const result = await window.api.exportExcel()
      if (result?.ok) onToast?.(`Экспортировано: ${result.path}`)
    } finally {
      setExporting(false)
    }
  }

  const numberChart = (stats.byNumber || []).slice(0, 15).map((row) => ({
    ...row,
    accuracy: row.total ? Math.round((row.correct / row.total) * 100) : 0,
  }))

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Статистика</h1>
          <p>Точность, время, ошибки и прогресс по темам</p>
        </div>
        <div className="head-actions">
          <button className="btn btn-primary" onClick={exportExcel} disabled={exporting}>
            <Download size={15} /> {exporting ? 'Экспорт…' : 'Экспорт в Excel'}
          </button>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'summary' ? 'active' : ''}`} onClick={() => setTab('summary')}>
          Сводка
        </button>
        <button className={`tab ${tab === 'charts' ? 'active' : ''}`} onClick={() => setTab('charts')}>
          Графики
        </button>
        <button className={`tab ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
          Аналитика
        </button>
      </div>

      {tab === 'summary' && (
        <>
          <div className="stat-grid">
            <div className="card stat-card">
              <div className="stat-label">Время сегодня</div>
              <div className="stat-value">{formatClock(stats.usageToday)}</div>
              <div className="stat-sub">решено {stats.solvedToday}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Время за месяц</div>
              <div className="stat-value">{formatMinutes(stats.usageMonth)}</div>
              <div className="stat-sub">всего {formatMinutes(stats.usageTotal)}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Точность</div>
              <div className="stat-value">{stats.attemptsTotal ? `${stats.accuracy}%` : '—'}</div>
              <div className="stat-sub">верно {stats.correctTotal} из {stats.attemptsTotal}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Решено заданий</div>
              <div className="stat-value neutral">{stats.uniqueTasks}</div>
              <div className="stat-sub">из {stats.mainTotal} в банке</div>
            </div>
          </div>

          <div className="stat-grid">
            <div className="card stat-card">
              <div className="stat-label">Верных ответов</div>
              <div className="stat-value neutral">{stats.correctTotal}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Ошибок</div>
              <div className="stat-value neutral">{stats.wrongTotal}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Среднее время</div>
              <div className="stat-value neutral">{formatClock(stats.avgDuration)}</div>
            </div>
            <div className="card stat-card">
              <div className="stat-label">Отработано</div>
              <div className="stat-value neutral">{stats.mastered}</div>
              <div className="stat-sub">ждут отработки: {stats.dailyDue}</div>
            </div>
          </div>

          <div className="card card-pad" style={{ marginTop: 16 }}>
            <h3 className="section-title">Как считается</h3>
            <p className="section-sub" style={{ marginBottom: 0 }}>
              Время учитывается, пока окно приложения активно. Точность — доля верных
              попыток. «Отработано» — задания, закрытые пятью верными днями подряд.
              Данные сохраняются в SQLite и не теряются при закрытии.
            </p>
          </div>
        </>
      )}

      {tab === 'charts' && (
        <>
          <div className="card chart-card" style={{ marginBottom: 16 }}>
            <div className="chart-title">Активность за 7 дней</div>
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.activity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="correct" name="верно" stackId="a" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="wrong" name="ошибки" stackId="a" fill="var(--bad)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="two-col">
            <div className="card chart-card">
              <div className="chart-title">Точность по номерам</div>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={numberChart} margin={{ left: -20, right: 10, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="key" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                    <Line type="monotone" dataKey="accuracy" name="точность, %" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card chart-card">
              <div className="chart-title">Ошибки по номерам</div>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={numberChart} margin={{ left: -20, right: 10, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="key" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                    <Bar dataKey="wrong" name="ошибки" radius={[5, 5, 0, 0]}>
                      {numberChart.map((row) => (
                        <Cell key={row.key} fill="var(--bad)" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'analytics' && (
        <div className="two-col">
          <div className="card card-pad">
            <h3 className="section-title">По номерам заданий</h3>
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th className="num">Попыток</th>
                    <th className="num">Ошибок</th>
                    <th>Точность</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byNumber.map((row) => {
                    const acc = row.total ? Math.round((row.correct / row.total) * 100) : 0
                    return (
                      <tr key={row.key}>
                        <td>{row.key}</td>
                        <td className="num">{row.total}</td>
                        <td className="num">{row.wrong}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="progress-mini" style={{ flex: 1 }}>
                              <div style={{ width: `${acc}%` }} />
                            </div>
                            <span className="num" style={{ width: 36 }}>{acc}%</span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {stats.byNumber.length === 0 && (
                    <tr><td colSpan={4}><div className="empty-hint">Пока нет данных</div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">По темам КЭС</h3>
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Тема</th>
                    <th className="num">Попыток</th>
                    <th className="num">Ошибок</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byTheme.map((row) => (
                    <tr key={row.key}>
                      <td>{row.key}</td>
                      <td className="num">{row.total}</td>
                      <td className="num">{row.wrong}</td>
                    </tr>
                  ))}
                  {stats.byTheme.length === 0 && (
                    <tr><td colSpan={3}><div className="empty-hint">Пока нет данных</div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
