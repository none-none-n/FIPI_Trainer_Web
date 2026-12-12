const NUMBER_RE = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/

export function normalizeAnswer(value) {
  if (value === null || value === undefined) return ''
  let s = String(value).trim().toLowerCase().replace(/ё/g, 'е')
  s = s
    .replace(/\u2212/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/,/g, '.')
  s = s.replace(/\s+/g, ' ').trim().replace(/^[.;\s]+|[.;\s]+$/g, '')
  return s
}

function asNumber(token) {
  if (!NUMBER_RE.test(token)) return null
  const value = Number(token.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

export function answersMatch(userAnswer, expected) {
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
