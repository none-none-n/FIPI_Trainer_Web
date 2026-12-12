import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Search,
  Video,
} from 'lucide-react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import useResizableList from '../lib/useResizableList'
import { answersMatch } from '../lib/answers'
import course from '../theory/course.json'

const lessonFiles = import.meta.glob('../theory/lessons/*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const lessonHtml = (file) => lessonFiles[`../theory/lessons/${file}`] || ''

const PROGRESS_KEY = 'fipi.theory.progress'
const LAST_KEY = 'fipi.theory.last'

function readProgress() {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}')
  } catch (_) {
    return {}
  }
}

function readLast() {
  try {
    return Number(localStorage.getItem(LAST_KEY)) || null
  } catch (_) {
    return null
  }
}

const stripTags = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

const TASKS_KEY = 'fipi.theory.tasks'

function readSolvedTasks() {
  try {
    return JSON.parse(localStorage.getItem(TASKS_KEY) || '{}')
  } catch (_) {
    return {}
  }
}

function checkTheoryAnswer(task, value) {
  const input = String(value ?? '').trim()
  if (!input) return false
  if (task.type === 'string' && task.regex) {
    try {
      return new RegExp(`^(?:${task.answer})$`, 'i').test(input)
    } catch (_) {
      return false
    }
  }
  return answersMatch(input, task.answer)
}

function lessonSegments(lesson) {
  const byId = new Map((lesson.tasks || []).map((task) => [String(task.id), task]))
  const parts = []
  let rest = lesson.html
  const marker = /<!--task:(\d+)-->/
  while (rest) {
    const match = rest.match(marker)
    if (!match) {
      parts.push({ html: rest })
      break
    }
    if (match.index > 0) parts.push({ html: rest.slice(0, match.index) })
    const task = byId.get(match[1])
    if (task) parts.push({ task })
    rest = rest.slice(match.index + match[0].length)
  }
  return parts
}

function TheoryTask({ task, solved, onSolved }) {
  const [value, setValue] = useState('')
  const [feedback, setFeedback] = useState(null)
  const done = Boolean(solved)

  const check = () => {
    if (done || !value.trim()) return
    if (checkTheoryAnswer(task, value)) {
      setFeedback({ kind: 'ok', text: '✓ Верно' })
      onSolved(task.id)
    } else {
      setFeedback({ kind: 'bad', text: '✗ Неверно' })
    }
  }

  return (
    <div className={`theory-task ${done ? 'solved' : ''}`}>
      <div className="theory-task-head">
        <span className="theory-task-label">Задание</span>
        {done && <span className="theory-task-badge">решено</span>}
      </div>
      <div className="theory-task-body" dangerouslySetInnerHTML={{ __html: task.html }} />
      <div className="theory-task-answer">
        <input
          value={value}
          placeholder="Ваш ответ"
          disabled={done}
          onChange={(event) => {
            setValue(event.target.value)
            if (feedback?.kind === 'bad') setFeedback(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') check()
          }}
        />
        <button type="button" className="btn btn-primary" onClick={check} disabled={done || !value.trim()}>
          Проверить
        </button>
        {feedback && <span className={`theory-task-result ${feedback.kind}`}>{feedback.text}</span>}
      </div>
    </div>
  )
}

/* Заменяет встроенные плееры на заглушку: видео грузится только по нажатию. */
function withVideoFacades(html) {
  if (!html || !html.includes('<iframe')) return html
  const doc = new DOMParser().parseFromString(`<div id="theory-root">${html}</div>`, 'text/html')
  const root = doc.getElementById('theory-root')
  root.querySelectorAll('iframe').forEach((frame) => {
    const src = frame.getAttribute('src')
    if (!src) return
    const wrap = doc.createElement('div')
    wrap.className = 'theory-video-embed'
    wrap.dataset.src = src
    wrap.innerHTML =
      '<button type="button" class="theory-video-play">' +
      '<span class="theory-play-icon">▶</span>' +
      '<span class="theory-video-play-title">Смотреть видео</span>' +
      '<span class="theory-video-play-sub">Ролик загрузится только после нажатия</span>' +
      '</button>'
    frame.replaceWith(wrap)
  })
  return root.innerHTML
}

/* Рендерит \( ... \) и \[ ... \] внутри HTML урока через KaTeX. */
function renderMath(root) {
  if (!root) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.nodeValue || !node.nodeValue.includes('\\')) continue
    if (node.parentElement?.closest('.katex, code, pre, script, style')) continue
    if (/\\\(|\\\[/.test(node.nodeValue)) nodes.push(node)
  }
  for (const node of nodes) {
    const parts = node.nodeValue.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g)
    if (parts.length < 2) continue
    const fragment = document.createDocumentFragment()
    for (const part of parts) {
      const inline = part.match(/^\\\(([\s\S]*)\\\)$/)
      const block = part.match(/^\\\[([\s\S]*)\\\]$/)
      const source = inline?.[1] ?? block?.[1]
      if (source === undefined) {
        if (part) fragment.appendChild(document.createTextNode(part))
        continue
      }
      const span = document.createElement('span')
      try {
        katex.render(source, span, { throwOnError: false, displayMode: Boolean(block) })
      } catch (_) {
        span.textContent = part
      }
      fragment.appendChild(span)
    }
    node.parentNode.replaceChild(fragment, node)
  }
}

export default function Theory({ onToast }) {
  const { listWidth, setListCollapsed, collapsed, narrow, startResize } =
    useResizableList('fipi.theory')

  const allLessons = useMemo(
    () =>
      course.sections.flatMap((section) =>
        section.lessons.map((lesson) => ({ ...lesson, section, html: lessonHtml(lesson.file) }))
      ),
    []
  )

  const [progress, setProgress] = useState(readProgress)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(() => readLast() || allLessons[0]?.id || null)
  const [openSections, setOpenSections] = useState(() => {
    const start = course.sections.find((s) => s.lessons.some((l) => l.id === (readLast() || allLessons[0]?.id)))
    return new Set((start || course.sections[0]) ? [(start || course.sections[0]).id] : [])
  })
  const [viewedIds, setViewedIds] = useState(() => new Set(Object.keys(readProgress())))
  const [solvedTasks, setSolvedTasks] = useState(readSolvedTasks)

  const markTaskSolved = (id) => {
    setSolvedTasks((prev) => {
      const next = { ...prev, [id]: true }
      try {
        localStorage.setItem(TASKS_KEY, JSON.stringify(next))
      } catch (_) {}
      return next
    })
  }
  const readerRef = useRef(null)
  const bodyRef = useRef(null)

  const query = search.trim().toLowerCase()

  const matchedSections = useMemo(() => {
    if (!query) return course.sections
    return course.sections
      .map((section) => ({
        ...section,
        lessons: section.lessons.filter((lesson) => {
          const hay = `${lesson.title} ${stripTags(lessonHtml(lesson.file))}`.toLowerCase()
          return hay.includes(query) || section.title.toLowerCase().includes(query)
        }),
      }))
      .filter((section) => section.lessons.length > 0)
  }, [query])

  const selected = allLessons.find((lesson) => lesson.id === selectedId) || allLessons[0]

  const orderedLessons = allLessons
  const selectedIndex = selected ? orderedLessons.findIndex((lesson) => lesson.id === selected.id) : -1
  const prevLesson = selectedIndex > 0 ? orderedLessons[selectedIndex - 1] : null
  const nextLesson =
    selectedIndex >= 0 && selectedIndex < orderedLessons.length - 1
      ? orderedLessons[selectedIndex + 1]
      : null

  useEffect(() => {
    if (!selected) return undefined
    try {
      localStorage.setItem(LAST_KEY, String(selected.id))
    } catch (_) {}
    if (readerRef.current) readerRef.current.scrollTop = 0
    return undefined
  }, [selected?.id])

  useEffect(() => {
    renderMath(bodyRef.current)
  }, [selected?.id])

  useEffect(() => {
    const root = bodyRef.current
    if (!root) return undefined
    const onClick = (event) => {
      const button = event.target.closest?.('.theory-video-play')
      if (!button) return
      const wrap = button.closest('.theory-video-embed')
      if (!wrap || wrap.classList.contains('loaded')) return
      const source = wrap.dataset.src
      if (!source) return
      const frame = document.createElement('iframe')
      const join = source.includes('?') ? '&' : '?'
      frame.src = `${source}${join}autoplay=false`
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
      frame.allowFullscreen = true
      frame.loading = 'lazy'
      wrap.classList.add('loaded')
      wrap.replaceChildren(frame)
    }
    root.addEventListener('click', onClick)
    return () => root.removeEventListener('click', onClick)
  }, [selected?.id])

  useEffect(() => {
    if (!selected) return
    setOpenSections((prev) => {
      if (prev.has(selected.section.id)) return prev
      return new Set([...prev, selected.section.id])
    })
  }, [selected?.id])

  const toggleSection = (id) => {
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const chooseLesson = (lesson) => {
    setSelectedId(lesson.id)
    if (narrow) setListCollapsed(true)
  }

  const markUnread = () => {
    if (!selected) return
    const next = { ...progress }
    let viewed
    if (next[selected.id]) {
      delete next[selected.id]
      viewed = false
      onToast?.('Отметка об изучении снята')
    } else {
      next[selected.id] = Date.now()
      viewed = true
      onToast?.('Урок отмечен изученным')
    }
    setProgress(next)
    setViewedIds(new Set(Object.keys(next)))
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(next))
    } catch (_) {}
    return viewed
  }

  const viewedCount = orderedLessons.filter((lesson) => viewedIds.has(String(lesson.id))).length

  const isViewed = selected ? viewedIds.has(String(selected.id)) : false

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Теория</h1>
          <p>
            {course.title} · {orderedLessons.length} уроков · изучено {viewedCount} из{' '}
            {orderedLessons.length}
          </p>
        </div>
        <div className="theory-head-actions">
          <div className="theory-progress" title="Прогресс по теории хранится на этом компьютере">
            <div className="theory-progress-bar">
              <span
                style={{
                  width: `${orderedLessons.length ? Math.round((viewedCount / orderedLessons.length) * 100) : 0}%`,
                }}
              />
            </div>
            <span className="theory-progress-text">
              {orderedLessons.length
                ? Math.round((viewedCount / orderedLessons.length) * 100)
                : 0}
              %
            </span>
          </div>
        </div>
      </div>

      <div
        className={`tasks-layout with-list-resize theory-layout ${collapsed ? 'collapsed' : ''}`}
        style={{ '--list-w': `${Math.round(listWidth)}px` }}
      >
        {collapsed ? (
          <button
            type="button"
            className="list-rail"
            onClick={() => setListCollapsed(false)}
            title="Показать оглавление"
          >
            <ChevronRight size={16} />
            <span>Оглавление</span>
          </button>
        ) : (
          <>
            <div className="card list-card theory-outline">
              <div className="list-head">
                <div className="search" style={{ width: 'auto', flex: 1, minWidth: 0 }}>
                  <Search size={15} />
                  <input
                    placeholder="Поиск по теории…"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                {!narrow && (
                  <button
                    type="button"
                    className="icon-btn list-collapse"
                    onClick={() => setListCollapsed(true)}
                    title="Свернуть оглавление"
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}
              </div>
              <div className="list-scroll">
                {matchedSections.map((section) => {
                  const open = query ? true : openSections.has(section.id)
                  const done = section.lessons.filter((lesson) => viewedIds.has(String(lesson.id))).length
                  return (
                    <div className="theory-section" key={section.id}>
                      <button
                        type="button"
                        className="theory-section-head"
                        onClick={() => toggleSection(section.id)}
                        title={section.title}
                      >
                        <span className="theory-chevron">
                          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </span>
                        <span className="theory-section-title">{section.title}</span>
                        <span className="theory-section-count">
                          {done}/{section.lessons.length}
                        </span>
                      </button>
                      {open && (
                        <div className="theory-lessons">
                          {section.lessons.map((lesson) => {
                            const active = lesson.id === selected?.id
                            const hasVideo = /<iframe|<video/i.test(lesson.html)
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                className={`theory-lesson ${active ? 'active' : ''}`}
                                onClick={() => chooseLesson(lesson)}
                                title={lesson.title}
                              >
                                <span className="theory-lesson-dot">
                                  {viewedIds.has(String(lesson.id)) ? (
                                    <Check size={12} strokeWidth={3} />
                                  ) : hasVideo ? (
                                    <Video size={12} />
                                  ) : (
                                    <FileText size={12} />
                                  )}
                                </span>
                                <span className="theory-lesson-title">{lesson.title}</span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
                {matchedSections.length === 0 && (
                  <div className="empty-hint">По запросу ничего не найдено</div>
                )}
              </div>
            </div>

            <div
              className="tasks-splitter"
              onPointerDown={startResize}
              title="Потяните, чтобы изменить ширину оглавления"
              role="separator"
              aria-orientation="vertical"
            />
          </>
        )}

        <div className="card theory-reader" ref={readerRef}>
          {selected ? (
            <>
              <div className="theory-breadcrumb">{selected.section.title}</div>
              <div className="theory-title-row">
                <h2>{selected.title}</h2>
                {selected.url && (
                  <button
                    type="button"
                    className="icon-btn"
                    title="Открыть урок на Stepik"
                    onClick={() => window.api.openExternal(selected.url)}
                  >
                    <ExternalLink size={16} />
                  </button>
                )}
              </div>

              <div className="theory-body" ref={bodyRef}>
                {selected.html.trim() ? (
                  lessonSegments(selected).map((part, index) =>
                    part.task ? (
                      <TheoryTask
                        key={`task-${part.task.id}`}
                        task={part.task}
                        solved={solvedTasks[part.task.id]}
                        onSolved={markTaskSolved}
                      />
                    ) : (
                      <div
                        key={`text-${index}`}
                        className="theory-text"
                        dangerouslySetInnerHTML={{ __html: withVideoFacades(part.html) }}
                      />
                    )
                  )
                ) : (
                  <div className="empty-hint">В этом уроке пока нет материалов.</div>
                )}
              </div>

              <div className="theory-footer">
                <div className="theory-nav">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && chooseLesson(prevLesson)}
                  >
                    <ChevronLeft size={15} /> Назад
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && chooseLesson(nextLesson)}
                  >
                    Далее <ChevronRight size={15} />
                  </button>
                </div>
                {isViewed ? (
                  <button type="button" className="btn btn-ghost" onClick={markUnread} title="Снять отметку">
                    <Check size={15} /> Изучено
                  </button>
                ) : (
                  <button type="button" className="btn btn-soft" onClick={markUnread}>
                    <Check size={15} /> Отметить изученным
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="empty-hint">
              <BookOpen size={18} /> Выберите урок в оглавлении
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
