import { useMemo } from 'react'
import { formatMinutes } from '../lib/format'

export default function Plan({ plan, tasks, stats }) {
  const counts = useMemo(() => {
    const map = new Map()
    for (const task of tasks) {
      if (task.isExtra) continue
      map.set(task.number, (map.get(task.number) || 0) + 1)
    }
    return map
  }, [tasks])

  const totalPoints = plan.reduce((sum, row) => sum + (row.points || 0), 0)
  const bankPoints = plan
    .filter((row) => counts.get(row.number))
    .reduce((sum, row) => sum + (row.points || 0), 0)

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>План ЕГЭ 2027</h1>
          <p>Структура экзамена: уровни, первичные баллы, формат ответа и коды КЭС</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-label">Заданий в плане</div>
          <div className="stat-value neutral">{plan.length}</div>
          <div className="stat-sub">№ 1–26</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Максимальный балл</div>
          <div className="stat-value">{totalPoints}</div>
          <div className="stat-sub">первичных</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Баллы в банке</div>
          <div className="stat-value neutral">{bankPoints}</div>
          <div className="stat-sub">№ 1–20</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Заданий в банке</div>
          <div className="stat-value neutral">{stats?.mainTotal || 0}</div>
          <div className="stat-sub">всего {stats?.extraTotal || 0} вне структуры</div>
        </div>
      </div>

      <div className="card card-pad">
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 360px)' }}>
          <table className="table">
            <thead>
              <tr>
                <th>№</th>
                <th>Уровень</th>
                <th className="num">Баллы</th>
                <th>Формат</th>
                <th>Коды КЭС</th>
                <th className="num">Заданий в банке</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((row) => (
                <tr key={row.number}>
                  <td><b>{row.number}</b></td>
                  <td>{row.level || '—'}</td>
                  <td className="num">{row.points}</td>
                  <td>{row.fmt || '—'}</td>
                  <td style={{ maxWidth: 520 }}>{row.codes || '—'}</td>
                  <td className="num">{counts.get(row.number) || 'нет в банке'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="modal-note">
          Задания № 21–26 — с развёрнутым ответом; изображений для них в банке нет.
          Всего времени в решениях: {formatMinutes(stats?.taskTimeTotal || 0)}.
        </div>
      </div>
    </div>
  )
}
