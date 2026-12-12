import { useState } from 'react'
import { Modal } from './Common'
import { REASONS } from '../lib/constants'

export default function ReasonDialog({ onCancel, onSubmit }) {
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')

  return (
    <Modal
      title="Что помешало решить верно?"
      onClose={onCancel}
      closable={false}
      footer={
        <button
          className="btn btn-primary"
          disabled={!reason || (reason === 'Другое' && !detail.trim())}
          onClick={() => onSubmit(reason, detail.trim())}
        >
          Сохранить причину
        </button>
      }
    >
      <p style={{ marginTop: 0, color: 'var(--muted)' }}>
        Причина попадёт в статистику ошибок — так видно, что чаще всего мешает.
      </p>
      <div className="reason-list">
        {REASONS.map((item) => (
          <label
            key={item}
            className={`reason-option ${reason === item ? 'selected' : ''}`}
          >
            <input
              type="radio"
              name="reason"
              checked={reason === item}
              onChange={() => setReason(item)}
            />
            <span>{item}</span>
          </label>
        ))}
      </div>
      {reason === 'Другое' && (
        <textarea
          className="textarea"
          style={{ marginTop: 10 }}
          placeholder="Опишите причину"
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
        />
      )}
    </Modal>
  )
}
