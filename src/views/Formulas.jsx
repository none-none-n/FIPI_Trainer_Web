import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { compare } from '../formulas/compare'
import { getSections, loadTasks, pickTasks } from '../formulas/data'
import { atom, frac, makeRow, sym } from '../formulas/expr'
import FormulaEditor from '../formulas/FormulaEditor'
import MathFormula from '../formulas/MathFormula'
import MathKeyboard from '../formulas/MathKeyboard'

const FEEDBACK_COLORS = {
  muted: '#6B7C99',
  success: '#12A150',
  danger: '#E5484D',
  warning: '#D97706',
  primary: '#1F4FD1',
}

function matchColor(percent) {
  if (percent >= 100) return '#12A150'
  if (percent >= 80) return '#2F6BFF'
  if (percent >= 45) return '#E8A317'
  return '#E5484D'
}

const DEMO = makeRow([
  sym('a'),
  atom('=', 'op'),
  frac(
    makeRow([sym('x'), atom('+', 'op'), sym('y')]),
    makeRow([sym('z')])
  ),
])

export default function Formulas({ onToast }) {
  const allTasks = useMemo(() => loadTasks(), [])
  const sectionList = useMemo(() => getSections(allTasks), [allTasks])
  const [stage, setStage] = useState('welcome')
  const [section, setSection] = useState(sectionList[0] || '')
  const [count, setCount] = useState(10)
  const [session, setSession] = useState([])
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState([])
  const resultsRef = useRef([])
  const [solved, setSolved] = useState(false)
  const [manual, setManual] = useState(false)
  const [solutionShown, setSolutionShown] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [percent, setPercent] = useState(0)
  const [showPercent, setShowPercent] = useState(false)
  const [feedback, setFeedback] = useState({ text: 'Введите правую часть формулы.', kind: 'muted' })
  const [complete, setComplete] = useState(false)
  const [nextVisible, setNextVisible] = useState(false)
  const [solutionOpen, setSolutionOpen] = useState(false)
  const [confirmMode, setConfirmMode] = useState(null)
  const editorRef = useRef(null)
  const recordedRef = useRef(false)
  const initialStateRef = useRef({ solved: false, manual: false, solutionShown: false, attempts: 0 })
  const task = session[index] || null
  const score = results.filter((item) => item.correct).length

  const setMessage = (text, kind = 'muted') => setFeedback({ text, kind })

  const resetTaskState = () => {
    initialStateRef.current = { solved: false, manual: false, solutionShown: false, attempts: 0 }
    recordedRef.current = false
    setSolved(false)
    setManual(false)
    setSolutionShown(false)
    setAttempts(0)
    setPercent(0)
    setShowPercent(false)
    setComplete(false)
    setNextVisible(false)
    setSolutionOpen(false)
    setMessage('Введите правую часть формулы.', 'muted')
  }

  const startSession = (nextSection = section, nextCount = count) => {
    const picked = pickTasks(allTasks, nextCount, nextSection)
    if (!picked.length) {
      onToast?.('Не удалось подобрать формулы для выбранного раздела')
      return
    }
    resultsRef.current = []
    setResults([])
    setSession(picked)
    setIndex(0)
    setStage('session')
    resetTaskState()
  }

  const addResult = (result) => {
    if (recordedRef.current) return
    recordedRef.current = true
    resultsRef.current = [...resultsRef.current, result]
    setResults(resultsRef.current)
  }

  const markSolved = (isManual) => {
    if (!task) return
    setSolved(true)
    setManual(isManual)
    setPercent(100)
    setShowPercent(true)
    setNextVisible(true)
    setMessage(
      isManual
        ? 'Принято: вы подтвердили, что формула верна. Совпадение: 100%.'
        : 'Верно! Формула совпала на 100%.',
      'success'
    )
    addResult({
      task,
      correct: true,
      manual: isManual,
      shownSolution: initialStateRef.current.solutionShown,
      attempts: initialStateRef.current.attempts,
      percent: 100,
    })
  }

  const check = () => {
    if (!task || solved || !editorRef.current?.isComplete()) return
    const nextAttempts = attempts + 1
    setAttempts(nextAttempts)
    initialStateRef.current.attempts = nextAttempts
    const comparison = compare(editorRef.current.getRhs(), task.answers, true)
    setShowPercent(true)
    setPercent(comparison.percent)
    if (comparison.exact) {
      markSolved(false)
      return
    }
    setMessage(
      `Пока неверно: совпадение ${comparison.percent}%. Проверьте формулу ` +
        'или нажмите «Я вывел правильную формулу».',
      'danger'
    )
  }

  const showSolution = () => {
    if (!task || attempts <= 0 || solved) return
    initialStateRef.current.solutionShown = true
    setSolutionShown(true)
    setSolutionOpen(true)
    setNextVisible(true)
    setMessage('Решение показано. Нажмите «Дальше», чтобы перейти к следующему вопросу.', 'warning')
  }

  const next = () => {
    if (!task) return
    if (!solved && !recordedRef.current) {
      addResult({
        task,
        correct: false,
        manual: false,
        shownSolution: initialStateRef.current.solutionShown,
        attempts: initialStateRef.current.attempts,
        percent,
      })
    }
    if (index + 1 < session.length) {
      setIndex(index + 1)
      resetTaskState()
    } else {
      setStage('results')
    }
  }

  const back = () => {
    if (resultsRef.current.length || attempts > 0) {
      setConfirmMode('back')
      return
    }
    setStage('welcome')
  }

  const onChange = (state) => {
    setComplete(state.complete)
    if (solved) return
    if (state.empty) setMessage('Введите правую часть формулы.', 'muted')
    else if (!state.complete) setMessage('Заполните все пустые места.', 'muted')
    else if (!solutionShown) setMessage('', 'muted')
  }

  const action = (command) => {
    if (solved) return
    editorRef.current?.action(command)
    editorRef.current?.focus()
  }

  const typeText = (text) => {
    if (solved) return
    editorRef.current?.typeText(text)
    editorRef.current?.focus()
  }

  const confirm = () => {
    if (confirmMode === 'manual') {
      markSolved(true)
    } else if (confirmMode === 'back') {
      setStage('welcome')
    }
    setConfirmMode(null)
  }

  const renderWelcome = () => (
    <div className="ft-welcome">
      <div className="ft-card ft-welcome-card">
        <h1 className="ft-title">Тренажёр формул</h1>
        <p className="ft-muted ft-welcome-sub">
          Соберите формулу по названию. Дроби, корни и степени вводятся кнопками —
          как на настоящем математическом калькуляторе.
        </p>
        <div className="ft-soft-card ft-demo">
          <MathFormula row={DEMO} />
        </div>
        <div className="ft-welcome-controls">
          <label className="ft-field">
            <span>Раздел</span>
            <select value={section} onChange={(event) => setSection(event.target.value)}>
              <option value="">Все разделы</option>
              {sectionList.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="ft-field ft-count">
            <span>Вопросов</span>
            <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
              {[5, 10, 15, 20].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="ft-primary ft-start" onClick={() => startSession()}>
            Начать тренировку <ChevronRight size={17} />
          </button>
        </div>
        <p className="ft-features">
          <span>●</span> Вертикальные дроби и корни&nbsp;&nbsp;
          <span>●</span> Процент совпадения&nbsp;&nbsp;
          <span>●</span> Нижние индексы не учитываются
        </p>
      </div>
    </div>
  )

  const renderSession = () => {
    if (!task) return null
    const color = matchColor(percent)
    return (
      <div className="ft-session">
        <div className="ft-session-top">
          <button type="button" className="ft-ghost ft-back" onClick={back}>
            <ArrowLeft size={16} /> В меню
          </button>
          <span className="ft-app-title">Тренажёр формул</span>
          <span className="ft-spacer" />
          <span className="ft-pill">{task.section || 'Физика'}</span>
          <span className="ft-muted">
            Вопрос {index + 1} из {session.length}
          </span>
          <span className="ft-muted">Верно: {score}</span>
        </div>
        <div className="ft-progress">
          <span style={{ width: `${((index + 1) / Math.max(1, session.length)) * 100}%` }} />
        </div>

        <div className="ft-card ft-task-card">
          <div className="ft-task-head">
            <div>
              <div className="ft-formula-name">{task.name}</div>
              <div className="ft-topic">{task.topic || 'Физика'}</div>
            </div>
          </div>
          <div className="ft-muted ft-prompt">Соберите правую часть формулы</div>

          <FormulaEditor
            key={`${task.uid}-${index}`}
            ref={editorRef}
            lhs={task.lhs}
            disabled={solved}
            onChange={onChange}
            onSubmit={check}
          />

          <div className={`ft-percent ${showPercent ? '' : 'hidden'}`}>
            <span className="ft-percent-caption">Совпадение</span>
            <div className="ft-match">
              <span style={{ width: `${percent}%`, background: color }} />
            </div>
            <span className="ft-percent-value" style={{ color }}>
              {percent}%
            </span>
          </div>

          <p className="ft-note">Нижние индексы при проверке не учитываются.</p>
          <div className="ft-feedback" style={{ color: FEEDBACK_COLORS[feedback.kind] || FEEDBACK_COLORS.muted }}>
            {feedback.text}
          </div>

          <div className="ft-actions">
            <button
              type="button"
              className="ft-primary"
              onClick={check}
              disabled={!complete || solved}
            >
              Проверить
            </button>
            <button
              type="button"
              className="ft-ghost"
              onClick={showSolution}
              disabled={attempts <= 0 || solved}
            >
              Показать решение
            </button>
            <button
              type="button"
              className="ft-ghost"
              onClick={() => setConfirmMode('manual')}
              disabled={!complete || solved}
              title="Нажмите, если система не распознала верную запись"
            >
              <Check size={15} /> Я вывел правильную формулу
            </button>
            {nextVisible && (
              <button type="button" className="ft-primary" onClick={next}>
                Дальше <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>

        <MathKeyboard
          disabled={solved}
          onAction={action}
          onText={typeText}
        />
      </div>
    )
  }

  const renderResults = () => {
    const total = results.length
    const correct = results.filter((item) => item.correct).length
    const manualCount = results.filter((item) => item.manual).length
    const withSolution = results.filter((item) => item.shownSolution).length
    const accuracy = total ? Math.round((correct / total) * 100) : 0
    const mistakes = results.filter((item) => !item.correct).map((item) => item.task.name)
    return (
      <div className="ft-welcome">
        <div className="ft-card ft-welcome-card">
          <h1 className="ft-title">Тренировка завершена</h1>
          <div className="ft-result-score">
            {correct} / {total}
          </div>
          <div className="ft-muted">Точность: {accuracy}%</div>
          <div className="ft-muted ft-result-stats">
            Всего вопросов: {total} · Верно: {correct} · Подтверждено вручную: {manualCount} ·
            С показом решения: {withSolution}
          </div>
          <div className="ft-soft-card ft-mistakes">
            <div className="ft-mistakes-title">Что стоит повторить</div>
            <div className="ft-muted">
              {mistakes.length ? mistakes.map((name) => `•  ${name}`).join('\n') : 'Ошибок нет — отличная работа!'}
            </div>
          </div>
          <div className="ft-actions">
            <button type="button" className="ft-primary" onClick={() => startSession(section, count)}>
              <RotateCcw size={16} /> Ещё раз
            </button>
            <button type="button" className="ft-ghost" onClick={() => setStage('welcome')}>
              В меню
            </button>
          </div>
        </div>
      </div>
    )
  }

  const solutionRow = task
    ? makeRow([...task.lhs.items, atom('=', 'op'), ...task.answers[0].items])
    : null

  return (
    <div className="ft-root">
      {stage === 'welcome' && renderWelcome()}
      {stage === 'session' && renderSession()}
      {stage === 'results' && renderResults()}

      {solutionOpen && task && (
        <div className="ft-modal-backdrop" onPointerDown={() => setSolutionOpen(false)}>
          <div className="ft-modal" onPointerDown={(event) => event.stopPropagation()}>
            <div className="ft-modal-head">
              <h2>Эталонная формула</h2>
              <button type="button" className="ft-icon-btn" onClick={() => setSolutionOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p className="ft-muted ft-modal-name">{task.name}</p>
            <div className="ft-soft-card ft-solution-card">
              <MathFormula row={solutionRow} />
            </div>
            <p className="ft-muted">Один из допустимых вариантов записи.</p>
            <div className="ft-actions ft-modal-actions">
              <button type="button" className="ft-primary" onClick={() => setSolutionOpen(false)}>
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmMode && (
        <div className="ft-modal-backdrop" onPointerDown={() => setConfirmMode(null)}>
          <div className="ft-modal ft-confirm" onPointerDown={(event) => event.stopPropagation()}>
            <div className="ft-modal-head">
              <h2>{confirmMode === 'manual' ? 'Подтверждение формулы' : 'Выйти из тренировки?'}</h2>
              <button type="button" className="ft-icon-btn" onClick={() => setConfirmMode(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="ft-muted">
              {confirmMode === 'manual'
                ? 'Если вы уверены, что ввели формулу верно, подтвердите — ответ будет засчитан как правильный. Это действие нельзя отменить.'
                : 'Прогресс текущей тренировки не сохранится.'}
            </p>
            <div className="ft-actions ft-modal-actions">
              <button type="button" className="ft-primary" onClick={confirm}>
                {confirmMode === 'manual' ? 'Да, формула верна' : 'Выйти'}
              </button>
              <button type="button" className="ft-ghost" onClick={() => setConfirmMode(null)}>
                {confirmMode === 'manual' ? 'Отмена' : 'Остаться'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
