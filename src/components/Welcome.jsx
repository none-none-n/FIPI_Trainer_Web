import { ExternalLink, Send } from 'lucide-react'
import { Modal } from './Common'

export default function Welcome({ contacts, email, onClose }) {
  return (
    <div className="welcome-overlay">
      <div className="welcome">
        <div className="welcome-hero">
          <div className="welcome-kicker">ФИПИ · ТРЕНАЖЁР · ЕГЭ 2027 · ФИЗИКА</div>
          <h2>Привет!</h2>
          <p>
            Это тренажёр по физике на основе банка ФИПИ. Задания, справочные
            материалы, ошибки, статистика и тренажёр формул — в одном месте.
          </p>
        </div>
        <div className="welcome-body">
          <h3 style={{ margin: '4px 0 6px' }}>Разработчики и обратная связь</h3>
          {contacts.map((contact) => (
            <div className="contact-card" key={contact.url}>
              <div className="grow">
                <div className="contact-name">{contact.name}</div>
                <div className="contact-link">
                  {contact.kind}: {contact.url}
                </div>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => window.api.openExternal(contact.url)}
              >
                <ExternalLink size={14} /> Открыть
              </button>
            </div>
          ))}

          <div className="contact-card" style={{ marginTop: 4 }}>
            <div className="grow">
              <div className="contact-name">Сообщения о сбоях и ошибках в заданиях</div>
              <div className="contact-link">
                Почта: {email} · в каждом задании есть кнопка «Пожаловаться», она
                сама составит письмо с номером и файлом задания.
              </div>
            </div>
          </div>

          <div className="welcome-foot">
            <span style={{ color: 'var(--muted)', fontSize: 13 }}>Приятной подготовки!</span>
            <span style={{ flex: 1 }} />
            <button className="btn btn-primary btn-lg" onClick={onClose}>
              <Send size={16} /> Начать заниматься
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
