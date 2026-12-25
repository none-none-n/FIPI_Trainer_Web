import { useState } from 'react'
import { Check, Download, ExternalLink, FolderOpen, Send } from 'lucide-react'
import { THEMES } from '../lib/constants'

const PREVIEW = {
  light: { bg: '#eef2fa', card: '#ffffff', accent: '#2f6bff', side: '#ffffff', text: '#111827' },
  dark: { bg: '#0b0f1a', card: '#131a2a', accent: '#7c8dff', side: '#0d1320', text: '#eef3ff' },
  blue: { bg: '#e8f1ff', card: '#ffffff', accent: '#1f6feb', side: '#0f2a4a', text: '#0d2440' },
  warm: { bg: '#fbf3e7', card: '#fffdf9', accent: '#c2701a', side: '#2f2317', text: '#332413' },
  purple: { bg: '#f4efff', card: '#ffffff', accent: '#7c3aed', side: '#1d1235', text: '#211437' },
  graphite: { bg: '#14181c', card: '#1b2127', accent: '#2dd4bf', side: '#0f1316', text: '#e8eef4' },
}

function ThemePreview({ theme }) {
  const p = PREVIEW[theme.key] || PREVIEW.light
  return (
    <div className="theme-preview" style={{ background: p.bg }}>
      <div className="tp-side" style={{ background: p.side }}>
        <div style={{ height: 8, margin: 6, borderRadius: 4, background: p.accent, opacity: 0.9 }} />
      </div>
      <div className="tp-main">
        <div className="tp-line" style={{ width: '55%', background: p.text, opacity: 0.85 }} />
        <div className="tp-line" style={{ width: '35%', background: p.accent }} />
        <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
          <div style={{ flex: 1, height: 16, borderRadius: 4, background: p.card, border: `1px solid ${p.text}22` }} />
          <div style={{ flex: 1, height: 16, borderRadius: 4, background: p.card, border: `1px solid ${p.text}22` }} />
        </div>
      </div>
    </div>
  )
}

export default function Settings({
  config,
  setConfig,
  stats,
  contacts,
  complaintEmail,
  paths,
  version,
  onShowWelcome,
  onToast,
}) {
  const [name, setName] = useState(config.learnerName || '')
  const [busy, setBusy] = useState(false)

  const exportExcel = async () => {
    const result = await window.api.exportExcel()
    if (result?.ok) onToast?.(`Экспортировано: ${result.path}`)
  }

  const share = async () => {
    setBusy(true)
    try {
      const result = await window.api.shareReport(config.learnerName)
      if (result?.ok) onToast?.(`Файл сохранён: ${result.path}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Настройки</h1>
          <p>Оформление, звук, профиль, данные и контакты</p>
        </div>
      </div>

      <div className="settings-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card card-pad">
            <h3 className="section-title">Оформление</h3>
            <p className="section-sub">Выберите тему — интерфейс перестроится сразу, без перезапуска.</p>
            <div className="theme-grid">
              {THEMES.map((theme) => (
                <div
                  key={theme.key}
                  className={`theme-card ${config.theme === theme.key ? 'active' : ''}`}
                  onClick={() => setConfig({ theme: theme.key })}
                >
                  <ThemePreview theme={theme} />
                  <div className="theme-name">
                    {theme.name}
                    {config.theme === theme.key && <Check size={15} className="theme-check" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Звук</h3>
            <div className="row-between">
              <span>Звук верного ответа</span>
              <button
                className={`toggle ${config.soundSuccess ? 'on' : ''}`}
                onClick={() => setConfig({ soundSuccess: !config.soundSuccess })}
              />
            </div>
            <div className="row-between">
              <span>Звук ошибки</span>
              <button
                className={`toggle ${config.soundError ? 'on' : ''}`}
                onClick={() => setConfig({ soundError: !config.soundError })}
              />
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Профиль</h3>
            <p className="section-sub">Имя сохраняется в статистике и на главной.</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Ваше имя"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button
                className="btn btn-primary"
                onClick={() => {
                  setConfig({ learnerName: name.trim().slice(0, 60) })
                  onToast?.('Имя сохранено')
                }}
              >
                Сохранить
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Данные</h3>
            <div className="kv" style={{ marginTop: 6 }}>
              <div className="k">База прогресса</div>
              <div className="v">{paths?.db || '—'}</div>
              <div className="k">Каталог данных</div>
              <div className="v">{paths?.data || '—'}</div>
              <div className="k">Изображения</div>
              <div className="v">{paths?.images || '—'}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <button className="btn" onClick={() => window.api.openPath(paths?.data)}>
                <FolderOpen size={15} /> Открыть папку
              </button>
              <button className="btn" onClick={exportExcel}>
                <Download size={15} /> Экспорт в Excel
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Статистика для преподавателя</h3>
            <p className="section-sub">
              Сохраняется зашифрованный файл .ege18. Открыть его может только приложение преподавателя.
            </p>
            <div className="modal-note">
              Имя в файле: {config.learnerName || 'не указано — задайте его в блоке «Профиль» выше'}
            </div>
            <div style={{ marginTop: 12 }}>
              <button className="btn btn-primary" onClick={share} disabled={busy || !config.learnerName}>
                <Send size={15} /> {busy ? 'Готовим файл…' : 'Сохранить файл для преподавателя'}
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card card-pad">
            <h3 className="section-title">О программе</h3>
            <p style={{ color: 'var(--muted)', marginTop: 4 }}>
              ФИПИ · Тренажёр ЕГЭ 2027 (физика) · версия {version}
            </p>
            <div className="kv">
              <div className="k">Банк заданий</div>
              <div className="v">{stats?.mainTotal} основных + {stats?.extraTotal} вне структуры</div>
              <div className="k">Изображения</div>
              <div className="v">локальные PNG, без интернета</div>
              <div className="k">Прогресс</div>
              <div className="v">SQLite рядом с приложением</div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button className="btn" onClick={onShowWelcome}>
                <Send size={15} /> Показать приветствие и контакты
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Разработчики</h3>
            <p className="section-sub">Алексей Александрович и Елизавета Марсельевна</p>
            <div className="mini-list">
              {contacts.map((contact) => (
                <div className="mini-row" key={contact.url}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{contact.name}</div>
                    <div className="muted">{contact.kind}: {contact.url}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => window.api.openExternal(contact.url)}>
                    <ExternalLink size={13} /> Открыть
                  </button>
                </div>
              ))}
            </div>
            <div className="modal-note">Почта для сообщений о сбоях: {complaintEmail}</div>
          </div>

          <div className="card card-pad">
            <h3 className="section-title">Состояние</h3>
            <div className="kv">
              <div className="k">Попыток</div>
              <div className="v">{stats?.attemptsTotal || 0}</div>
              <div className="k">Верных</div>
              <div className="v">{stats?.correctTotal || 0}</div>
              <div className="k">Ошибок</div>
              <div className="v">{stats?.wrongTotal || 0}</div>
              <div className="k">Отработано</div>
              <div className="v">{stats?.mastered || 0}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
