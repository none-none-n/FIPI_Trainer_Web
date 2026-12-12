const db = require('./db')
const { byUid, mainTasks, extraTasks } = require('./data')

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

function round(value, digits = 1) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function buildStats() {
  const attempts = db.allAttempts()
  const statuses = db.statusMap()
  const daily = db.dailyMap()
  const usage = db.usageMap()
  const today = db.isoDay()
  const monthPrefix = today.slice(0, 7)
  const yearPrefix = today.slice(0, 4)

  let correct = 0
  let wrong = 0
  let durationSum = 0
  const unique = new Set()
  const byNumber = new Map()
  const byTheme = new Map()
  const activity = new Map()

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = db.isoDay(d)
    activity.set(key, { day: key, label: WEEKDAYS[d.getDay()], correct: 0, wrong: 0 })
  }

  for (const attempt of attempts) {
    const task = byUid.get(attempt.uid)
    unique.add(attempt.uid)
    durationSum += attempt.duration || 0
    if (attempt.correct) correct += 1
    else wrong += 1

    if (task && !task.isExtra) {
      const num = task.number
      const numRow = byNumber.get(num) || { key: String(num), total: 0, wrong: 0, correct: 0 }
      numRow.total += 1
      numRow.wrong += attempt.correct ? 0 : 1
      numRow.correct += attempt.correct ? 1 : 0
      byNumber.set(num, numRow)
    }
    if (task) {
      for (const theme of task.themes || []) {
        const row = byTheme.get(theme) || { key: theme, total: 0, wrong: 0, correct: 0 }
        row.total += 1
        row.wrong += attempt.correct ? 0 : 1
        row.correct += attempt.correct ? 1 : 0
        byTheme.set(theme, row)
      }
    }
    const dayRow = activity.get(attempt.day)
    if (dayRow) {
      if (attempt.correct) dayRow.correct += 1
      else dayRow.wrong += 1
    }
  }

  const attemptsToday = attempts.filter((a) => a.day === today)
  const usageToday = usage[today] || 0
  const usageMonth = Object.entries(usage)
    .filter(([day]) => day.startsWith(monthPrefix))
    .reduce((sum, [, value]) => sum + value, 0)
  const usageYear = Object.entries(usage)
    .filter(([day]) => day.startsWith(yearPrefix))
    .reduce((sum, [, value]) => sum + value, 0)
  const usageTotal = Object.values(usage).reduce((sum, value) => sum + value, 0)

  let mastered = 0
  let dailyDue = 0
  for (const uid of Object.keys(daily)) {
    const state = daily[uid]
    const status = statuses[uid]
    if (state.done) mastered += 1
    if (state.wrongCount > 0 && !state.done && (!status || status.lastCorrect !== true)) {
      dailyDue += 1
    }
  }

  const total = attempts.length
  const accuracy = total ? (correct / total) * 100 : 0

  const nums = [...byNumber.values()].sort((a, b) => Number(a.key) - Number(b.key))
  const themes = [...byTheme.values()]
    .map((row) => ({ ...row, accuracy: row.total ? (row.correct / row.total) * 100 : 0 }))
    .sort((a, b) => b.wrong - a.wrong || b.total - a.total)
    .slice(0, 20)

  const reasonsMap = new Map()
  for (const attempt of attempts) {
    if (attempt.correct || !attempt.reason) continue
    reasonsMap.set(attempt.reason, (reasonsMap.get(attempt.reason) || 0) + 1)
  }
  const reasons = [...reasonsMap.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const seen = new Set()
  const recentErrors = []
  for (let i = attempts.length - 1; i >= 0 && recentErrors.length < 8; i -= 1) {
    const a = attempts[i]
    if (a.correct || seen.has(a.uid)) continue
    const task = byUid.get(a.uid)
    if (!task) continue
    seen.add(a.uid)
    recentErrors.push({
      uid: a.uid,
      title: task.isExtra ? 'Вне структуры' : `№ ${task.number}`,
      theme: (task.themes || [])[0] || 'Без темы',
      reason: a.reason || 'Без причины',
      ts: a.ts,
    })
  }

  return {
    attemptsTotal: total,
    correctTotal: correct,
    wrongTotal: wrong,
    accuracy: round(accuracy),
    uniqueTasks: unique.size,
    mastered,
    dailyDue,
    avgDuration: total ? durationSum / total : 0,
    taskTimeTotal: durationSum,
    usageToday,
    usageMonth,
    usageYear,
    usageTotal,
    attemptsToday: attemptsToday.length,
    correctToday: attemptsToday.filter((a) => a.correct).length,
    solvedToday: attemptsToday.length,
    byNumber: nums,
    byTheme: themes,
    activity: [...activity.values()],
    reasons,
    recentErrors,
    mainTotal: mainTasks.length,
    extraTotal: extraTasks.length,
  }
}

module.exports = { buildStats }
