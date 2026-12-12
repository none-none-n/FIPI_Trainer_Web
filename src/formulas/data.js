/*
 * Загрузка формул и подготовка заданий.
 * Порт formula_trainer/data.py.
 */

import raw from './formulas.json'
import { atom, hasEmptySlots, parseSide, rowText, sym } from './expr'

const UNSUPPORTED = new Set('≤≥→∠∑∫')
const UNITS = ['Дж/(К·моль)', 'Дж/К', 'Дж', 'эВ', 'м/с', 'Н', 'Вт', 'Па']
const TRIVIAL_RE = /^[−+\-]?\d+(?:[.,]\d+)?$|^const$|^…$/

function cleanNumber(value) {
  return String(value == null ? '' : value).trim().replace(/\u00a0/g, ' ')
}

function stripUnits(text) {
  let value = String(text || '').trim()
  let changed = true
  while (changed) {
    changed = false
    for (const unit of UNITS) {
      if (value.endsWith(unit)) {
        value = value.slice(0, -unit.length).trimEnd()
        changed = true
      }
    }
  }
  return value
}

function splitVariants(formula) {
  return String(formula)
    .split(/[;↔]/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function isTrivial(rhs) {
  return TRIVIAL_RE.test(String(rhs).trim().replace(/\s+/g, ''))
}

function loadRecords() {
  const rows = Array.isArray(raw) ? raw : raw.formulas || []
  const records = []
  for (const row of rows) {
    if (!row || !row.name || !row.formula) continue
    records.push({
      section: cleanNumber(row.section),
      topic: cleanNumber(row.topic),
      name: cleanNumber(row.name),
      formula: cleanNumber(row.formula),
    })
  }
  return records
}

export function buildTasks(records, collectErrors = false) {
  const tasks = []
  const errors = []
  const seen = new Set()

  for (const rec of records) {
    const formula = rec.formula.trim()
    if (!formula) continue
    if ([...formula].some((ch) => UNSUPPORTED.has(ch))) {
      if (collectErrors) errors.push([rec.name, formula, 'формула содержит неподдерживаемый знак'])
      continue
    }

    const groups = new Map()
    for (const variant of splitVariants(formula)) {
      const pieces = variant.split('=').map((piece) => piece.trim())
      if (pieces.length < 2) {
        if (collectErrors) errors.push([rec.name, variant, 'нет знака ='])
        continue
      }
      const lhsSource = pieces[0]
      if (!lhsSource || [...lhsSource].some((ch) => UNSUPPORTED.has(ch))) continue
      let lhs
      try {
        lhs = parseSide(lhsSource)
      } catch (error) {
        if (collectErrors) errors.push([rec.name, lhsSource, `левая часть: ${error.message}`])
        continue
      }

      let rawAnswers = []
      for (const rhs of pieces.slice(1)) {
        const cleaned = stripUnits(rhs)
        if (!cleaned || [...cleaned].some((ch) => UNSUPPORTED.has(ch))) continue
        if (rawAnswers.includes(cleaned)) continue
        rawAnswers.push(cleaned)
      }
      const nonTrivial = rawAnswers.filter((value) => !isTrivial(value))
      if (nonTrivial.length) rawAnswers = nonTrivial
      if (!rawAnswers.length) continue

      const answerRows = []
      const answerSources = []
      for (const rhs of rawAnswers) {
        let parsed
        try {
          parsed = parseSide(rhs)
        } catch (error) {
          if (collectErrors) errors.push([rec.name, rhs, `правая часть: ${error.message}`])
          continue
        }
        if (!parsed.items.length) continue
        answerRows.push(parsed)
        answerSources.push(rhs)
      }
      if (!answerRows.length) continue

      const key = rowText(lhs)
      if (!groups.has(key)) {
        groups.set(key, { lhsSource, lhs, answers: [], sources: [] })
      }
      const group = groups.get(key)
      const existing = new Set(group.answers.map((item) => rowText(item)))
      answerRows.forEach((parsed, index) => {
        const text = rowText(parsed)
        if (existing.has(text)) return
        existing.add(text)
        group.answers.push(parsed)
        group.sources.push(answerSources[index])
      })
    }

    for (const [key, group] of groups.entries()) {
      const uidKey = `${rec.name}|${rec.section}|${key}`
      if (seen.has(uidKey)) continue
      seen.add(uidKey)
      tasks.push({
        uid: uidKey,
        section: rec.section,
        topic: rec.topic,
        name: rec.name,
        lhsSource: group.lhsSource,
        lhs: group.lhs,
        answers: group.answers,
        answerSources: group.sources,
      })
    }
  }

  return collectErrors ? [tasks, errors] : tasks
}

let cachedTasks = null
let cachedErrors = null

export function loadTasks(collectErrors = false) {
  if (!cachedTasks) {
    const result = buildTasks(loadRecords(), true)
    cachedTasks = result[0]
    cachedErrors = result[1]
  }
  return collectErrors ? [cachedTasks, cachedErrors] : cachedTasks
}

export function getSections(tasks) {
  const seen = []
  for (const task of tasks) {
    if (task.section && !seen.includes(task.section)) seen.push(task.section)
  }
  return seen
}

export function pickTasks(tasks, count = 10, section = '') {
  const pool = section ? tasks.filter((task) => task.section === section) : [...tasks]
  if (pool.length <= count) {
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    return pool
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}

export function blankRhs() {
  return {
    type: 'row',
    items: [],
    id: `blank-${Math.random().toString(36).slice(2)}`,
  }
}

export function formulaCompleteness(rhs) {
  return {
    isEmpty: !rhs || !rhs.items.length,
    complete: Boolean(rhs && rhs.items.length) && !hasEmptySlots(rhs),
  }
}

export { atom, sym }
