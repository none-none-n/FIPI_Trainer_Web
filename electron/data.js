const fs = require('fs')
const path = require('path')
const { dataDir, imagesDir } = require('./paths')

const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'))
const tasks = raw.tasks
const plan = raw.plan

const imageIndex = new Map()
try {
  for (const name of fs.readdirSync(imagesDir)) {
    imageIndex.set(name.toLowerCase(), name)
    const stem = name.replace(/\.[^.]+$/, '').toLowerCase()
    if (!imageIndex.has(stem)) imageIndex.set(stem, name)
  }
} catch (_) {}

for (const task of tasks) {
  const key = String(task.image || '').toLowerCase()
  task.imageFile = imageIndex.get(key) || `${task.image}.png`
}

const byUid = new Map(tasks.map((t) => [t.uid, t]))
const mainTasks = tasks.filter((t) => !t.isExtra)
const extraTasks = tasks.filter((t) => t.isExtra)

const NUMBER_RE = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/
const SPACES_RE = /\s+/g

function normalizeAnswer(value) {
  if (value === null || value === undefined) return ''
  let s = String(value).trim().toLowerCase().replace(/ё/g, 'е')
  s = s
    .replace(/\u2212/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/,/g, '.')
  s = s.replace(SPACES_RE, ' ').trim().replace(/^[.;\s]+|[.;\s]+$/g, '')
  return s
}

function asNumber(token) {
  if (!NUMBER_RE.test(token)) return null
  const value = Number(token.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

function answersMatch(userAnswer, expected) {
  const user = normalizeAnswer(userAnswer)
  const exp = normalizeAnswer(expected)
  if (!user || !exp) return false
  if (user === exp) return true
  const userTokens = user.split(' ')
  const expTokens = exp.split(' ')
  if (userTokens.length !== expTokens.length) return false
  const userNums = userTokens.map(asNumber)
  const expNums = expTokens.map(asNumber)
  if (userNums.every((v) => v !== null) && expNums.every((v) => v !== null)) {
    for (let i = 0; i < userNums.length; i += 1) {
      const a = userNums[i]
      const b = expNums[i]
      if (Math.abs(a - b) > Math.max(1e-9, 1e-7 * Math.max(Math.abs(a), Math.abs(b)))) {
        return false
      }
    }
    return true
  }
  return false
}

function shorten(text, limit = 60) {
  if (!text) return ''
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}

function taskTitle(task) {
  if (!task) return ''
  if (task.isExtra) return 'Вне структуры'
  return `№ ${task.number}`
}

function levelRank(level) {
  const order = { базовый: 1, повышенный: 2, высокий: 3, '—': 4 }
  return order[level] || 4
}

module.exports = {
  tasks,
  plan,
  byUid,
  mainTasks,
  extraTasks,
  answersMatch,
  normalizeAnswer,
  shorten,
  taskTitle,
  levelRank,
}
