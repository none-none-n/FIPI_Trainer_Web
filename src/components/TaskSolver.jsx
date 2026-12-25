import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clipboard,
  FileWarning,
  Image as ImageIcon,
  Maximize2,
  Star,
  BookOpen,
  RotateCcw,
} from 'lucide-react'
import ImageViewer from './ImageViewer'
import ReasonDialog from './ReasonDialog'
import ComplaintDialog from './ComplaintDialog'
import { answersMatch } from '../lib/answers'
import { formatClock } from '../lib/format'

export default function TaskSolver({
  tasks,
  index = 0,
  onIndexChange,
  mode = 'training',
  variantId = null,
  favorites,
  statusMap,
  onAttempt,
  onFavorite,
  onFinished,
  onToast,
  complaintEmail = 'supphysege@gmail.com',
  title,
  subtitle,
}) {
  const [internalIndex, setInternalIndex] = useState(index)
  const current = onIndexChange ? index : internalIndex
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [seconds, setSeconds] = useState(0)
  const [reasonOpen, setReasonOpen] = useState(false)
  const [viewer, setViewer] = useState(null)
  const [complaint, setComplaint] = useState(false)
  const [recording, setRecording] = useState(false)
  const inputRef = useRef(null)
  const tickRef = useRef(null)

  const task = tasks[current] || null

  const setIndex = (value) => {
    const next = Math.max(0, Math.min(tasks.length - 1, value))
    if (onIndexChange) onIndexChange(next)
    else setInternalIndex(next)
  }

  useEffect(() => {
    setAnswer('')
    setFeedback(null)
    setSeconds(0)
    setReasonOpen(false)
    setRecording(false)
    try {
      inputRef.current?.focus({ preventScroll: true })
    } catch (_) {
      inputRef.current?.focus()
    }
  }, [task?.uid])

  useEffect(() => {
    if (!task) return undefined
    tickRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(tickRef.current)
  }, [task?.uid])

  const imageUrl = task ? `fipi://img/${encodeURIComponent(task.imageFile || task.image)}` : ''
  const isFavorite = task ? favorites?.has(task.uid) : false
  const status = task ? statusMap?.[task.uid] : null
  const shellStyle = feedback?.kind === 'ok' ? 'var(--ok)' : 'var(--bad)'

  const record = async (correct, reason = '', detail = '') => {
    if (!task || recording) return
    setRecording(true)
    try {
      const result = await window.api.addAttempt({
        uid: task.uid,
        correct,
        duration: seconds,
        reason,
        detail,
        userAnswer: answer,
        expected: String(task.answer ?? ''),
        mode,
        variantId,
      })
      onAttempt?.(result, task)
    } finally {
      setRecording(false)
    }
  }

  const check = () => {
    if (!task || !answer.trim() || feedback) return
    const correct = answersMatch(answer, task.answer)
    if (correct) {
      setFeedback({ kind: 'ok', text: '✓ Верно' })
      record(true)
    } else {
      setFeedback({ kind: 'bad', text: '✗ Неверно' })
      setReasonOpen(true)
    }
  }

  const submitReason = (reason, detail) => {
    setReasonOpen(false)
    record(false, reason, detail)
  }

  const next = () => {
    if (current >= tasks.length - 1) {
      onFinished?.()
      return
    }
    setIndex(current + 1)
  }

  const prev = () => setIndex(current - 1)

  const copyFile = async () => {
    if (!task) return
    await navigator.clipboard.writeText(String(task.image ?? ''))
    onToast?.('Номер файла ФИПИ скопирован')
  }

  const meta = useMemo(() => {
    if (!task) return []
    const items = [task.answerType]
    if (task.level && task.level !== '—') items.push(task.level)
    if (task.points) items.push(`${task.points} б.`)
    items.push(`id: ${task.image}`)
    return items
  }, [task])

  if (!task) {
    return <div className="card card-pad empty-state">Нет заданий для отображения</div>
  }

  return (
    <div className="solver">
      <div className="solver-head">
        <div>
          <div className="solver-title">
            {title || (task.isExtra ? 'Задание вне структуры' : `№ ${task.number} · задание банка ФИПИ`)}
          </div>
          <div className="solver-sub">
            {subtitle || (task.themes || []).join(' · ') || 'Без темы'}
            {status?.attempts ? ` · попыток: ${status.attempts}` : ''}
          </div>
        </div>
        <div className="right">
          <span className="chip">
            {current + 1} / {tasks.length}
          </span>
          <button
            className={`star ${isFavorite ? 'on' : ''}`}
            title="В избранное"
            onClick={() => onFavorite?.(task.uid)}
          >
            <Star size={20} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="task-meta">
        {meta.map((item) => (
          <span className="chip" key={item}>
            {item}
          </span>
        ))}
      </div>

      <div className="image-frame" onClick={() => setViewer({ src: imageUrl, title: task.image })}>
        <img src={imageUrl} alt={`Условие задания ${task.image}`} />
        <span className="zoom-hint">
          <Maximize2 size={12} /> Открыть и увеличить
        </span>
      </div>

      <div className="file-line">
        Файл ФИПИ: {task.image}
        <button onClick={copyFile} title="Скопировать номер файла">
          <Clipboard size={12} style={{ verticalAlign: -2 }} /> копировать
        </button>
      </div>

      {feedback && (
        <div className={`feedback ${feedback.kind}`} style={{ borderLeft: `4px solid ${shellStyle}` }}>
          {feedback.text}
        </div>
      )}

      <div className="answer-row">
        <span className="timer">{formatClock(seconds)}</span>
        <input
          ref={inputRef}
          className="input answer-input"
          placeholder="Ответ"
          value={answer}
          disabled={Boolean(feedback?.kind === 'ok')}
          onChange={(event) => setAnswer(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') check()
          }}
        />
        <button className="btn btn-primary btn-lg" onClick={check} disabled={!answer.trim() || Boolean(feedback)}>
          Проверить
        </button>
      </div>

      <div className="solver-actions">
        <button className="btn" onClick={() => setViewer({ src: imageUrl, title: task.image })}>
          <ImageIcon size={15} /> Увеличить
        </button>
        <button
          className="btn"
          onClick={() => setViewer({ src: 'fipi://ref/reference.png', title: 'Справочные материалы' })}
        >
          <BookOpen size={15} /> Справочные материалы
        </button>
        <button className="btn btn-ghost" onClick={() => setComplaint(true)}>
          <FileWarning size={15} /> Пожаловаться
        </button>
        <span className="spacer" />
        <button className="btn" onClick={prev} disabled={current === 0}>
          <ChevronLeft size={15} /> Назад
        </button>
        <button className="btn" onClick={next} disabled={current >= tasks.length - 1 && !onFinished}>
          Далее <ChevronRight size={15} />
        </button>
      </div>

      {viewer && (
        <ImageViewer src={viewer.src} title={viewer.title} onClose={() => setViewer(null)} />
      )}

      {reasonOpen && (
        <ReasonDialog onCancel={() => setReasonOpen(false)} onSubmit={submitReason} />
      )}

      {complaint && (
        <ComplaintDialog
          task={task}
          email={complaintEmail}
          onClose={() => setComplaint(false)}
          onToast={onToast}
        />
      )}
    </div>
  )
}
