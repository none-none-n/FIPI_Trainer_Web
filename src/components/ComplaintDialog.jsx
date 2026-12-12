import { useMemo, useState } from 'react'
import { Copy, Mail, Save } from 'lucide-react'
import { Modal } from './Common'

export default function ComplaintDialog({ task, email, onClose, onToast }) {
  const [saved, setSaved] = useState('')

  const text = useMemo(() => {
    if (!task) return ''
    return [
      'Сообщение о проблеме в задании — ФИПИ · Тренажёр ЕГЭ 2027 (физика)',
      '',
      `Задание: № ${task.isExtra ? 'вне структуры' : task.number}`,
      `Файл ФИПИ: ${task.image}`,
      `Тема: ${(task.themes || []).join('; ') || '—'}`,
      `Источник: ${task.source || '—'}`,
      `Эталонный ответ: ${task.answer}`,
      '',
      'Описание проблемы:',
      '',
      '',
      `Дата: ${new Date().toLocaleString('ru-RU')}`,
    ].join('\n')
  }, [task])

  const [value, setValue] = useState(text)

  const copy = async () => {
    await navigator.clipboard.writeText(value)
    onToast?.('Текст жалобы скопирован')
  }

  const save = async () => {
    const result = await window.api.saveComplaint(value)
    if (result?.ok) {
      setSaved(result.path)
      onToast?.('Жалоба сохранена, текст скопирован')
    }
  }

  return (
    <Modal
      title="Пожаловаться на задание"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Закрыть
          </button>
          <button className="btn" onClick={copy}>
            <Copy size={15} /> Копировать
          </button>
          <button className="btn btn-primary" onClick={save}>
            <Save size={15} /> Сохранить и скопировать
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0, color: 'var(--muted)' }}>
        Текст уже заполнен номером и файлом задания — осталось описать проблему.
        Почта для сообщений: <b>{email}</b>.
      </p>
      <textarea
        className="textarea"
        style={{ minHeight: 260 }}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {saved && (
        <div className="modal-note">
          Сохранено: {saved}
          <br />
          <Mail size={13} /> Отправьте файл на почту, когда она будет указана в приветствии.
        </div>
      )}
    </Modal>
  )
}
