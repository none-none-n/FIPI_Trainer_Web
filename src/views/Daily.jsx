import { useMemo, useState } from 'react'
import { ArrowLeft, Play } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'

export default function Daily({
  tasks,
  statusMap,
  dailyMap,
  config,
  onAttempt,
  onFavorite,
  favorites,
  complaintEmail,
  onToast,
}) {
  const [session, setSession] = useState(false)
  const [sessionTasks, setSessionTasks] = useState([])

  const due = useMemo(() => {
    return tasks
      .filter((task) => {
        const st = statusMap[task.uid]
        const daily = dailyMap[task.uid]
        return st && st.wrong > 0 && st.lastCorrect !== true && !(daily?.done)
      })
      .sort((a, b) => (statusMap[b.uid]?.wrong || 0) - (statusMap[a.uid]?.wrong || 0))
  }, [tasks, statusMap, dailyMap])

  const mastered = Object.values(dailyMap || {}).filter((d) => d.done).length

  if (session) {
    return (
      <div>
        <div className="page-head">
          <div>
            <h1>Отработка ошибок</h1>
            <p>5 верных ответов в разные календарные дни подряд снимают задание с отработки</p>
          </div>
          <div className="head-actions">
            <button className="btn" onClick={() => setSession(false)}>
              <ArrowLeft size={15} /> К списку
            </button>
          </div>
        </div>
        <div className="card card-pad">
          <TaskSolver
            tasks={sessionTasks}
            mode="daily"
            favorites={favorites}
            statusMap={statusMap}
            complaintEmail={complaintEmail}
            onAttempt={onAttempt}
            onFavorite={onFavorite}
            onToast={onToast}
            title="Отработка ошибок"
            onFinished={() => {
              setSession(false)
              onToast?.('Серия отработки завершена')
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Ежедневные задания</h1>
          <p>
            В отработке: {due.length} · отработано: {mastered} · нужно 5 верных
            дней подряд
          </p>
        </div>
        <div className="head-actions">
          <button className="btn btn-primary" disabled={!due.length} onClick={() => { setSessionTasks([...due]); setSession(true) }}>
            <Play size={15} /> Начать отработку
          </button>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <h3 className="section-title">Правила отработки</h3>
        <p className="section-sub" style={{ marginBottom: 0 }}>
          Любая ошибка возвращает задание в список. Задание считается отработанным
          после 5 верных дней подряд; пропуск дня начинает серию заново.
        </p>
      </div>

      <div className="card card-pad">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>№</th>
                <th>Тема</th>
                <th className="num">Ошибок</th>
                <th className="num">Серия</th>
                <th className="num">Осталось</th>
                <th>Последняя ошибка</th>
              </tr>
            </thead>
            <tbody>
              {due.map((task) => {
                const st = statusMap[task.uid] || {}
                const daily = dailyMap[task.uid] || {}
                return (
                  <tr key={task.uid}>
                    <td>{task.isExtra ? '—' : task.number}</td>
                    <td>{(task.themes || [])[0] || 'Без темы'}</td>
                    <td className="num">{st.wrong || 0}</td>
                    <td className="num">{daily.streak || 0} / 5</td>
                    <td className="num">{Math.max(0, 5 - (daily.streak || 0))}</td>
                    <td>{st.lastTs ? new Date(st.lastTs).toLocaleDateString('ru-RU') : '—'}</td>
                  </tr>
                )
              })}
              {due.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-hint">Ошибок нет — отличная работа!</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
