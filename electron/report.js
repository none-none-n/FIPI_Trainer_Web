const crypto = require('crypto')
const db = require('./db')
const data = require('./data')
const teacherKey = require('./teacher-key.json')

const PLANNED_VARIANT = 20

function pad2(n) {
  return n < 10 ? `0${n}` : String(n)
}

function localDay(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function buildDaily(answers, usage, sessions) {
  const daily = {}
  const day = (key) => {
    if (!daily[key]) {
      daily[key] = { date: key, usageSec: 0, sessions: 0, sessionSec: 0, answers: 0, correct: 0, answerSec: 0 }
    }
    return daily[key]
  }
  usage.forEach((u) => {
    day(localDay(new Date(u.start))).usageSec += u.sec
  })
  sessions.forEach((x) => {
    const d = day(localDay(new Date(x.start)))
    d.sessions += 1
    d.sessionSec += x.durationSec
  })
  answers.forEach((a) => {
    const d = day(localDay(new Date(a.s)))
    d.answers += 1
    d.correct += a.ok
    d.answerSec += a.sec
  })
  return Object.keys(daily)
    .sort()
    .map((key) => {
      const d = daily[key]
      d.usageSec = Math.round(d.usageSec)
      d.sessionSec = Math.round(d.sessionSec)
      d.answerSec = Math.round(d.answerSec)
      return d
    })
}

function buildReport(student) {
  const taskByUid = new Map(data.tasks.map((t) => [t.uid, t]))
  const answers = db.allAttempts().map((a) => {
    const task = taskByUid.get(a.uid) || {}
    const start = new Date(a.ts)
    return {
      id: a.uid,
      s: start.toISOString(),
      e: new Date(start.getTime() + a.duration * 1000).toISOString(),
      sec: Math.round(a.duration * 10) / 10,
      c: a.user_answer ? 1 : 0,
      ok: a.correct ? 1 : 0,
      topic: (task.themes || [])[0] || '',
      src: task.source || '',
      y: '',
      mode: a.mode,
    }
  })
  const usage = db.usageLog().map((u) => ({
    start: new Date(u.start).toISOString(),
    end: new Date(u.end).toISOString(),
    sec: Math.round(u.sec),
  }))
  const sessions = db.variantSessions().map((v) => {
    const start = new Date(v.start)
    const end = new Date(v.end)
    const percent = v.answered ? Math.round((v.correct / v.answered) * 100) : 0
    return {
      start: start.toISOString(),
      end: end.toISOString(),
      durationSec: Math.max(1, Math.round((end - start) / 1000)),
      mode: 'Вариант 1–20',
      layout: 'variant',
      planned: PLANNED_VARIANT,
      answered: v.answered,
      correct: v.correct,
      percent,
    }
  })
  const correct = answers.reduce((acc, a) => acc + a.ok, 0)
  const usageSec = usage.reduce((acc, u) => acc + u.sec, 0)
  const answerSec = answers.reduce((acc, a) => acc + a.sec, 0)
  return {
    format: 'ege18-student-report',
    version: 2,
    created: new Date().toISOString(),
    student,
    totals: {
      answered: answers.length,
      correct,
      accuracyPct: answers.length ? Math.round((correct / answers.length) * 100) : 0,
      sessions: sessions.length,
      best: sessions.reduce((acc, s) => Math.max(acc, s.percent), 0),
      usageSec: Math.round(usageSec),
      answerSec: Math.round(answerSec),
      firstSeen: usage.length ? usage[0].start : null,
      lastSeen: usage.length ? usage[usage.length - 1].end : null,
    },
    daily: buildDaily(answers, usage, sessions),
    sessions,
    usage,
    answers,
  }
}

function encryptForTeacher(payload) {
  const aesKey = crypto.randomBytes(32)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  const publicKey = crypto.createPublicKey({ key: { kty: teacherKey.kty, n: teacherKey.n, e: teacherKey.e }, format: 'jwk' })
  const wrapped = crypto.publicEncrypt(
    { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    aesKey
  )
  return {
    format: 'ege18-encrypted-report',
    version: 1,
    alg: 'RSA-OAEP-SHA256 + AES-256-GCM',
    key: wrapped.toString('base64'),
    iv: iv.toString('base64'),
    data: Buffer.concat([ciphertext, tag]).toString('base64'),
  }
}

module.exports = { buildReport, encryptForTeacher }
