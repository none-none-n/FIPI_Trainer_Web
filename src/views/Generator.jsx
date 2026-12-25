import { useMemo, useState } from 'react'
import { ArrowLeft, Dices, Save, Play } from 'lucide-react'
import TaskSolver from '../components/TaskSolver'

const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1)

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
  const [session, setSession] = useState(null)
  const [saving, setSaving] = useState(false)

  const generate = () => {
    const list = []
    for (const number of NUMBERS) {
      const pool = main.filter((t) => t.number === number)
      if (pool.length) list.push(pool[Math.floor(Math.random() * pool.length)])
    }
    if (!list.length) {
      onToast?.('В банке нет заданий с номерами 1–20')
      return
    }
    setSession({ name: 'Вариант 1–20', tasks: list, variantId: null })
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
          <p>Вариант из 20 заданий: по одному случайному заданию с номерами 1–20, по порядку</p>
        </div>
      </div>

      <div className="grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 16, alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 className="section-title">Новый вариант</h3>
          <p className="section-sub">Каждый вариант содержит задания с 1 по 20 из банка ФИПИ.</p>
          <div className="modal-note">В банке для номеров 1–20: {main.filter((t) => t.number >= 1 && t.number <= 20).length} заданий</div>
          <div style={{ marginTop: 12 }}>
            <button className="btn btn-primary" onClick={generate}>
              <Dices size={16} /> Сгенерировать вариант
            </button>
          </div>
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
