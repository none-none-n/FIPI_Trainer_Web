const XLSX = require('xlsx')
const { byUid } = require('./data')

function addSheet(workbook, name, rows, widths = []) {
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = widths.map((wch) => ({ wch }))
  XLSX.utils.book_append_sheet(workbook, sheet, name)
  return sheet
}

async function exportStats(filePath, stats, attempts) {
  const workbook = XLSX.utils.book_new()

  const summary = [
    ['Показатель', 'Значение'],
    ['Всего попыток', stats.attemptsTotal],
    ['Верных', stats.correctTotal],
    ['Ошибочных', stats.wrongTotal],
    ['Точность, %', stats.accuracy],
    ['Уникальных заданий', stats.uniqueTasks],
    ['Отработано (5 дней)', stats.mastered],
    ['Ожидают отработки', stats.dailyDue],
    ['Среднее время, с', Math.round(stats.avgDuration)],
    ['Время сегодня, мин', Math.round(stats.usageToday / 60)],
    ['Время всего, мин', Math.round(stats.usageTotal / 60)],
    ['Решено сегодня', stats.solvedToday],
  ]
  addSheet(workbook, 'Сводка', summary, [38, 24])

  const numbers = [['№ задания', 'Попыток', 'Ошибок', 'Точность, %']]
  for (const row of stats.byNumber) {
    numbers.push([
      row.key,
      row.total,
      row.wrong,
      row.total ? Math.round((row.correct / row.total) * 100) : 0,
    ])
  }
  addSheet(workbook, 'По номерам', numbers, [14, 14, 14, 16])

  const themes = [['Тема КЭС', 'Попыток', 'Ошибок', 'Точность, %']]
  for (const row of stats.byTheme) {
    themes.push([row.key, row.total, row.wrong, Math.round(row.accuracy)])
  }
  addSheet(workbook, 'По темам', themes, [62, 12, 12, 14])

  const history = [
    ['Дата и время', 'Тема', 'Номер', 'Верно', 'Ответ', 'Эталон', 'Время, с', 'Причина ошибки', 'Режим'],
  ]
  for (const attempt of attempts) {
    const task = byUid.get(attempt.uid)
    history.push([
      attempt.ts,
      task ? (task.themes || [])[0] || task.image : '',
      task ? (task.isExtra ? '—' : task.number) : '',
      attempt.correct ? 'да' : 'нет',
      attempt.user_answer,
      attempt.expected,
      Math.round(attempt.duration || 0),
      attempt.reason,
      attempt.mode,
    ])
  }
  addSheet(workbook, 'Попытки', history, [22, 42, 10, 10, 18, 18, 12, 30, 14])

  XLSX.writeFile(workbook, filePath, { bookType: 'xlsx' })
  return filePath
}

module.exports = { exportStats }
