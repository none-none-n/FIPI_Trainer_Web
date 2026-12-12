import { useEffect, useRef, useState } from 'react'

const MIN_WIDTH = 300
const MAX_WIDTH = 640
const DEFAULT_WIDTH = 430

function readWidth(key, fallback) {
  try {
    const saved = Number(localStorage.getItem(key))
    if (Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH) return saved
  } catch (_) {}
  return fallback
}

function readFlag(key) {
  try {
    return localStorage.getItem(key) === '1'
  } catch (_) {
    return false
  }
}

/*
 * Общая логика левой колонки списка: ширина с перетаскиванием,
 * сворачивание в узкую полосу и запоминание состояния.
 */
export default function useResizableList(namespace) {
  const widthKey = `${namespace}.listWidth`
  const collapsedKey = `${namespace}.listCollapsed`
  const [listWidth, setListWidth] = useState(() => readWidth(widthKey, DEFAULT_WIDTH))
  const [listCollapsed, setListCollapsed] = useState(() => readFlag(collapsedKey))
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1150px)').matches
  )
  const dragRef = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem(widthKey, String(Math.round(listWidth)))
    } catch (_) {}
  }, [widthKey, listWidth])

  useEffect(() => {
    try {
      localStorage.setItem(collapsedKey, listCollapsed ? '1' : '0')
    } catch (_) {}
  }, [collapsedKey, listCollapsed])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1150px)')
    const handler = (event) => setNarrow(event.matches)
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [])

  const startResize = (event) => {
    if (event.button !== 0) return
    event.preventDefault()
    dragRef.current = { x: event.clientX, width: listWidth }
    document.body.classList.add('resizing-columns')

    const onMove = (moveEvent) => {
      const state = dragRef.current
      if (!state) return
      const next = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, state.width + moveEvent.clientX - state.x)
      )
      setListWidth(next)
    }
    const onUp = () => {
      dragRef.current = null
      document.body.classList.remove('resizing-columns')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  useEffect(() => {
    return () => document.body.classList.remove('resizing-columns')
  }, [])

  return {
    listWidth,
    listCollapsed,
    setListCollapsed,
    collapsed: !narrow && listCollapsed,
    narrow,
    startResize,
  }
}
