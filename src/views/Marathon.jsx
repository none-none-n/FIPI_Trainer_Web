import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'

export default function Marathon({
  tasks,
  config,
  onConfig,
  ...solver
}) {
  const [index, setIndex] = useState(Number(config?.marathonIndex || 0))
  const total = tasks.length

  useEffect(() => {
    if (index > total - 1) setIndex(0)
  }, [total, index])

  const move = (next) => {
    setIndex(next)
    onConfig?.({ marathonIndex: next }, { silent: true })
  }

  const percent = total ? ((index + 1) / total) * 100 : 0

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Марафон</h1>
          <p>Все задания подряд. Позиция сохраняется автоматически.</p>
        </div>
        <div className="head-actions">
          <button
            className="btn"
            onClick={() => {
              move(0)
              solver.onToast?.('Марафон начнётся с первого задания')
            }}
          >
            <RotateCcw size={15} /> В начало
          </button>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>
              <span>Позиция {index + 1} из {total}</span>
              <span>{Math.round(percent)}%</span>
            </div>
            <div className="progress-track" style={{ background: 'var(--surface-3)', maxWidth: '100%', marginBottom: 0 }}>
              <div className="progress-fill" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <TaskSolver
          {...solver}
          tasks={tasks}
          index={index}
          onIndexChange={move}
          mode="marathon"
          onFinished={() => solver.onToast?.('Марафон завершён — отличная работа!')}
        />
      </div>
    </div>
  )
}
