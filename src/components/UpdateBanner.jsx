export default function UpdateBanner({ update, onInstall }) {
  if (!update) return null
  let text
  if (update.status === 'available') {
    text = `Доступна версия ${update.version}. Загружаем обновление…`
  } else if (update.status === 'downloading') {
    text = `Загрузка версии ${update.version}: ${update.percent}%`
  } else {
    text = `Версия ${update.version} загружена. Программа перезапустится через ${update.seconds} с.`
  }
  return (
    <div className="update-banner" role="status">
      <span>{text}</span>
      {update.status === 'ready' && (
        <button type="button" className="btn btn-primary btn-sm" onClick={onInstall}>
          Перезапустить сейчас
        </button>
      )}
    </div>
  )
}
