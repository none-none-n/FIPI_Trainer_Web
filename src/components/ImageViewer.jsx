import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react'

export default function ImageViewer({ src, title, onClose }) {
  const [zoom, setZoom] = useState(100)
  const [fullscreen, setFullscreen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.()
        } else {
          onClose?.()
        }
      }
      if (event.key === 'F11') {
        event.preventDefault()
        toggleFullscreen()
      }
      if (event.ctrlKey) {
        if (event.key === '+' || event.key === '=') {
          event.preventDefault()
          setZoom((z) => Math.min(300, z + 15))
        }
        if (event.key === '-') {
          event.preventDefault()
          setZoom((z) => Math.max(15, z - 15))
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else rootRef.current?.requestFullscreen?.()
  }

  const onWheel = (event) => {
    if (!event.ctrlKey) return
    event.preventDefault()
    setZoom((z) => Math.max(15, Math.min(300, z + (event.deltaY < 0 ? 10 : -10))))
  }

  return (
    <div className="viewer-modal" ref={rootRef} onWheel={onWheel}>
      <div className="viewer-top">
        <span className="title">{title || 'Просмотр изображения'}</span>
        <div className="right">
          <button className="viewer-btn" onClick={() => setZoom((z) => Math.max(15, z - 15))}>
            <Minus size={16} />
          </button>
          <span style={{ minWidth: 48, textAlign: 'center' }}>{zoom}%</span>
          <button className="viewer-btn" onClick={() => setZoom((z) => Math.min(300, z + 15))}>
            <Plus size={16} />
          </button>
          <input
            type="range"
            min="15"
            max="300"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            style={{ width: 140 }}
          />
          <button className="viewer-btn" onClick={() => setZoom(100)} title="100%">
            <RotateCcw size={15} /> 100%
          </button>
          <button className="viewer-btn" onClick={toggleFullscreen} title="Полный экран (F11)">
            <Maximize2 size={15} /> {fullscreen ? 'Выйти' : 'Экран'}
          </button>
          <button className="viewer-btn" onClick={onClose} title="Закрыть (Esc)">
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="viewer-canvas">
        <img
          src={src}
          alt={title || ''}
          style={{ transform: `scale(${zoom / 100})`, maxWidth: zoom <= 100 ? '92%' : 'none' }}
          draggable={false}
        />
      </div>
    </div>
  )
}
