const fs = require('fs')
const path = require('path')
const initSqlJs = require('sql.js')
const { dbPath } = require('./paths')

let SQL = null
let db = null
let persistTimer = null

function isoDay(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function isoNow(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${isoDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function persist() {
  if (!db) return
  try {
    const data = Buffer.from(db.export())
    fs.writeFileSync(dbPath, data)
  } catch (error) {
    console.error('DB persist failed', error)
  }
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    persist()
  }, 120)
}

function rows(sql, params = []) {
  const stmt = db.prepare(sql)
  try {
    stmt.bind(params)
    const out = []
    while (stmt.step()) out.push(stmt.getAsObject())
    return out
  } finally {
    stmt.free()
  }
}

function one(sql, params = []) {
  return rows(sql, params)[0] || null
}

function run(sql, params = []) {
  db.run(sql, params)
  schedulePersist()
}

async function open() {
  if (db) return db
  const wasmCandidates = [
    path.join(path.dirname(require.resolve('sql.js')), 'sql-wasm.wasm'),
    path.join(
      process.resourcesPath || '',
      'app.asar.unpacked',
      'node_modules',
      'sql.js',
      'dist',
      'sql-wasm.wasm'
    ),
    path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ]
  let wasmBinary = null
  let lastError = null
  for (const candidate of wasmCandidates) {
    try {
      wasmBinary = fs.readFileSync(candidate)
      break
    } catch (error) {
      lastError = error
    }
  }
  if (!wasmBinary) {
    throw new Error(`Не найден sql-wasm.wasm: ${lastError?.message || 'unknown'}`)
  }
  SQL = await initSqlJs({ wasmBinary })
  let binary = null
  try {
    binary = fs.readFileSync(dbPath)
  } catch (_) {}
  db = binary ? new SQL.Database(new Uint8Array(binary)) : new SQL.Database()
  db.run(`
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL,
      correct INTEGER NOT NULL,
      duration REAL NOT NULL DEFAULT 0,
      reason TEXT DEFAULT '',
      detail TEXT DEFAULT '',
      user_answer TEXT DEFAULT '',
      expected TEXT DEFAULT '',
      mode TEXT DEFAULT 'training',
      variant_id INTEGER,
      ts TEXT NOT NULL,
      day TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_attempts_uid ON attempts(uid);
    CREATE TABLE IF NOT EXISTS favorites (
      uid TEXT PRIMARY KEY,
      ts TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      uids TEXT NOT NULL,
      created TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage (
      day TEXT PRIMARY KEY,
      seconds REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS usage_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start TEXT NOT NULL,
      end TEXT NOT NULL,
      sec REAL NOT NULL
    );
  `)
  persist()
  return db
}

function addAttempt(input) {
  const ts = input.ts || isoNow()
  const day = ts.slice(0, 10)
  run(
    `INSERT INTO attempts
      (uid, correct, duration, reason, detail, user_answer, expected, mode, variant_id, ts, day)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      input.uid,
      input.correct ? 1 : 0,
      Math.max(0, Number(input.duration) || 0),
      input.reason || '',
      input.detail || '',
      input.userAnswer || '',
      input.expected || '',
      input.mode || 'training',
      input.variantId || null,
      ts,
      day,
    ]
  )
  return { ts, day }
}

function statusMap() {
  const result = {}
  for (const row of rows(`
    SELECT uid,
           COUNT(*) AS attempts,
           SUM(correct) AS correct,
           SUM(CASE WHEN correct = 0 THEN 1 ELSE 0 END) AS wrong,
           AVG(duration) AS avg_duration,
           MAX(ts) AS last_ts
    FROM attempts GROUP BY uid
  `)) {
    const last = one(
      'SELECT correct, ts FROM attempts WHERE uid = ? ORDER BY ts DESC, id DESC LIMIT 1',
      [row.uid]
    )
    result[row.uid] = {
      attempts: row.attempts,
      correct: row.correct || 0,
      wrong: row.wrong || 0,
      avgDuration: row.avg_duration || 0,
      lastTs: row.last_ts,
      lastCorrect: last ? last.correct === 1 : null,
    }
  }
  return result
}

function favorites() {
  return rows('SELECT uid FROM favorites ORDER BY ts ASC').map((r) => r.uid)
}

function toggleFavorite(uid) {
  const existing = one('SELECT uid FROM favorites WHERE uid = ?', [uid])
  if (existing) run('DELETE FROM favorites WHERE uid = ?', [uid])
  else run('INSERT INTO favorites (uid, ts) VALUES (?,?)', [uid, isoNow()])
  return !existing
}

function dailyMap() {
  const state = {}
  for (const row of rows('SELECT uid, correct, ts, day FROM attempts ORDER BY ts ASC, id ASC')) {
    let st = state[row.uid]
    if (!st) {
      st = { streak: 0, wrongCount: 0, lastWrong: null, lastSuccessDay: null, done: false }
      state[row.uid] = st
    }
    if (row.correct) {
      if (st.lastSuccessDay !== row.day) {
        let consecutive = false
        if (st.lastSuccessDay) {
          const prev = new Date(`${st.lastSuccessDay}T00:00:00`)
          const cur = new Date(`${row.day}T00:00:00`)
          consecutive = Math.round((cur - prev) / 86400000) === 1
        }
        st.streak = consecutive ? st.streak + 1 : 1
        st.lastSuccessDay = row.day
      }
    } else {
      st.wrongCount += 1
      st.lastWrong = row.ts
      st.streak = 0
      st.done = false
    }
    st.done = st.streak >= 5
  }
  return state
}

function usageMap() {
  const result = {}
  for (const row of rows('SELECT day, seconds FROM usage')) result[row.day] = row.seconds
  return result
}

function addUsage(seconds) {
  const day = isoDay()
  const value = Math.max(0, Number(seconds) || 0)
  if (!value) return
  const end = new Date()
  const start = new Date(end.getTime() - value * 1000)
  run(
    'INSERT INTO usage (day, seconds) VALUES (?,?) ON CONFLICT(day) DO UPDATE SET seconds = seconds + excluded.seconds',
    [day, value]
  )
  run('INSERT INTO usage_log (start, end, sec) VALUES (?,?,?)', [isoNow(start), isoNow(end), value])
}

function usageLog() {
  return rows('SELECT start, end, sec FROM usage_log ORDER BY id ASC')
}

function variantSessions() {
  return rows(`
    SELECT variant_id,
           MIN(ts) AS start,
           MAX(ts) AS end,
           COUNT(*) AS answered,
           SUM(correct) AS correct
    FROM attempts WHERE variant_id IS NOT NULL
    GROUP BY variant_id ORDER BY start ASC
  `)
}

function allAttempts() {
  return rows(
    'SELECT id, uid, correct, duration, reason, detail, user_answer, expected, mode, variant_id, ts, day FROM attempts ORDER BY ts ASC, id ASC'
  )
}

function getSetting(key) {
  const row = one('SELECT value FROM settings WHERE key = ?', [key])
  return row ? row.value : null
}

function setSetting(key, value) {
  run(
    'INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, String(value)]
  )
}

function createVariant(name, uids) {
  run('INSERT INTO variants (name, uids, created) VALUES (?,?,?)', [
    name,
    JSON.stringify(uids),
    isoNow(),
  ])
  const row = one('SELECT last_insert_rowid() AS id')
  return row ? row.id : null
}

function listVariants() {
  return rows('SELECT id, name, uids, created FROM variants ORDER BY id DESC').map((r) => ({
    ...r,
    uids: JSON.parse(r.uids || '[]'),
  }))
}

function variantProgress() {
  const result = {}
  for (const row of rows(`
    SELECT variant_id,
           COUNT(DISTINCT uid) AS attempted,
           COUNT(DISTINCT CASE WHEN correct = 1 THEN uid END) AS correct
    FROM attempts WHERE variant_id IS NOT NULL GROUP BY variant_id
  `)) {
    result[row.variant_id] = { attempted: row.attempted, correct: row.correct }
  }
  return result
}

module.exports = {
  open,
  addAttempt,
  statusMap,
  favorites,
  toggleFavorite,
  dailyMap,
  usageMap,
  addUsage,
  usageLog,
  allAttempts,
  variantSessions,
  getSetting,
  setSetting,
  createVariant,
  listVariants,
  variantProgress,
  isoDay,
  persist,
}
