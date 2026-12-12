import { useEffect } from 'react'
import { X } from 'lucide-react'

export function Modal({ title, onClose, children, footer, wide = false, closable = true }) {
  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape' && closable) onClose?.()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [closable, onClose])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && closable) onClose?.()
      }}
    >
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog">
        <div className="modal-head">
          <h3>{title}</h3>
          <div className="right">
            {closable && (
              <button className="icon-btn" onClick={onClose} title="Закрыть">
                <X size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Toast({ text }) {
  if (!text) return null
  return <div className="toast">{text}</div>
}

export function Empty({ text }) {
  return <div className="empty-state">{text}</div>
}
