/*
 * Сравнение ответа с эталонными формулами.
 * Порт formula_trainer/compare.py. По умолчанию нижние индексы игнорируются.
 */

import { nodeSymbolKey, subText } from './expr'

class Rat {
  constructor(n, d = 1n) {
    n = BigInt(n)
    d = BigInt(d)
    if (d === 0n) throw new Error('division by zero')
    if (d < 0n) {
      n = -n
      d = -d
    }
    const g = gcd(n < 0n ? -n : n, d)
    this.n = n / g
    this.d = d / g
  }

  add(other) {
    return new Rat(this.n * other.d + other.n * this.d, this.d * other.d)
  }

  mul(other) {
    return new Rat(this.n * other.n, this.d * other.d)
  }

  neg() {
    return new Rat(-this.n, this.d)
  }

  isZero() {
    return this.n === 0n
  }

  isOne() {
    return this.n === 1n && this.d === 1n
  }

  isInteger() {
    return this.d === 1n
  }

  powInt(exp) {
    let e = BigInt(exp)
    let base = this
    if (e < 0n) {
      base = new Rat(this.d, this.n)
      e = -e
    }
    let result = new Rat(1)
    let factor = base
    while (e > 0n) {
      if (e & 1n) result = result.mul(factor)
      factor = factor.mul(factor)
      e >>= 1n
    }
    return result
  }

  key() {
    return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`
  }
}

function gcd(a, b) {
  a = a < 0n ? -a : a
  b = b < 0n ? -b : b
  while (b) {
    const t = a % b
    a = b
    b = t
  }
  return a || 1n
}

function parseNumber(text) {
  const cleaned = String(text).trim().replace(/\s+/g, '')
  if (!cleaned || cleaned === ',' || cleaned === '.') return new Rat(0)
  let src = cleaned.replace(',', '.')
  const expMatch = /^([+-]?)(\d*)(?:\.(\d*))?[eE]([+-]?\d+)$/.exec(src)
  if (expMatch) {
    const sign = expMatch[1] === '-' ? -1n : 1n
    const whole = expMatch[2] || '0'
    const tail = expMatch[3] || ''
    const digits = BigInt((whole + tail) || '0')
    const exp = Number(expMatch[4]) - tail.length
    const numerator = sign * digits
    if (exp >= 0) return new Rat(numerator * 10n ** BigInt(exp))
    return new Rat(numerator, 10n ** BigInt(-exp))
  }
  const decMatch = /^([+-]?)(\d*)\.(\d*)$/.exec(src)
  if (decMatch) {
    const sign = decMatch[1] === '-' ? -1n : 1n
    const whole = decMatch[2] || '0'
    const tail = decMatch[3] || ''
    const digits = BigInt((whole + tail) || '0')
    return new Rat(sign * digits, 10n ** BigInt(tail.length))
  }
  if (/^[+-]?\d+$/.test(src)) return new Rat(BigInt(src))
  throw new Error(`bad number ${text}`)
}

const num = (value) => ({ k: 'num', v: value instanceof Rat ? value : new Rat(value) })
const symCanon = (key) => ({ k: 'sym', name: key })

function flatten(kind, values) {
  const out = []
  for (const value of values) {
    if (value.k === kind) out.push(...value.items)
    else out.push(value)
  }
  return out
}

function add(...terms) {
  const flat = flatten('add', terms)
  let coeff = new Rat(0)
  const rest = []
  for (const term of flat) {
    if (term.k === 'num') coeff = coeff.add(term.v)
    else rest.push(term)
  }
  if (!coeff.isZero()) rest.push(num(coeff))
  if (!rest.length) return num(new Rat(0))
  if (rest.length === 1) return rest[0]
  rest.sort((a, b) => canonKey(a).localeCompare(canonKey(b)))
  return { k: 'add', items: rest }
}

function mul(...factors) {
  const flat = flatten('mul', factors)
  if (flat.some((f) => f.k === 'num' && f.v.isZero())) return num(new Rat(0))
  let coeff = new Rat(1)
  const rest = []
  for (const factor of flat) {
    if (factor.k === 'num') coeff = coeff.mul(factor.v)
    else rest.push(factor)
  }
  const result = []
  if (!coeff.isOne() || !rest.length) result.push(num(coeff))
  result.push(...rest)
  if (!result.length) return num(new Rat(1))
  if (result.length === 1) return result[0]
  result.sort((a, b) => canonKey(a).localeCompare(canonKey(b)))
  return { k: 'mul', items: result }
}

function pow(base, exponent) {
  if (exponent.k === 'num' && exponent.v.isZero()) return num(new Rat(1))
  if (exponent.k === 'num' && exponent.v.isOne()) return base
  if (base.k === 'num' && base.v.isOne()) return num(new Rat(1))
  if (base.k === 'pow') return pow(base.base, mul(base.exp, exponent))
  if (base.k === 'num' && exponent.k === 'num' && exponent.v.isInteger()) {
    return num(base.v.powInt(exponent.v.n))
  }
  if (base.k === 'mul' && exponent.k === 'num' && exponent.v.isInteger()) {
    return mul(...base.items.map((factor) => pow(factor, exponent)))
  }
  return { k: 'pow', base, exp: exponent }
}

function div(a, b) {
  return mul(a, pow(b, num(new Rat(-1))))
}

function funcCanon(name, arg) {
  return { k: 'func', name, args: [arg] }
}

export function canonKey(ast) {
  switch (ast.k) {
    case 'num':
      return `num:${ast.v.key()}`
    case 'sym':
      return `sym:${ast.name}`
    case 'add':
      return `add(${ast.items.map(canonKey).join(',')})`
    case 'mul':
      return `mul(${ast.items.map(canonKey).join(',')})`
    case 'pow':
      return `pow(${canonKey(ast.base)},${canonKey(ast.exp)})`
    case 'func':
      return `func:${ast.name}(${ast.args.map(canonKey).join(',')})`
    case 'abs':
      return `abs(${canonKey(ast.arg)})`
    case 'sub':
      return `sub(${canonKey(ast.base)},${canonKey(ast.sub)})`
    default:
      return String(ast)
  }
}

class CanonParser {
  constructor(items, ignoreSubscripts) {
    this.ignore = ignoreSubscripts
    this.tokens = this.makeTokens(items, ignoreSubscripts)
    this.i = 0
  }

  makeTokens(items, ignoreSubscripts) {
    const tokens = []
    let number = ''
    const flush = () => {
      if (!number) return
      tokens.push({ kind: 'num', value: parseNumber(number) })
      number = ''
    }
    for (const item of items) {
      if (item.type === 'atom' && (item.kind === 'num' || item.text === ',' || item.text === '.')) {
        number += item.text.replace('.', ',')
        continue
      }
      flush()
      if (item.type === 'atom') {
        if (item.kind === 'const' || item.kind === 'ellipsis') {
          tokens.push({ kind: 'primary', value: symCanon(item.kind === 'const' ? 'const' : '…') })
        } else if (item.kind === 'text') {
          tokens.push({ kind: 'primary', value: symCanon(item.text) })
        } else if (item.kind === 'op' && ['+', '−', '±', '·', '×', '/', '÷', '%', '='].includes(item.text)) {
          tokens.push({
            kind: 'op',
            value: item.text === '-' ? '−' : item.text === '×' ? '·' : item.text,
          })
        } else {
          tokens.push({ kind: 'op', value: item.text })
        }
      } else if (item.type === 'sym') {
        tokens.push({ kind: 'primary', value: symCanon(nodeSymbolKey(item, ignoreSubscripts)) })
      } else if (item.type === 'frac') {
        const left = new CanonParser(item.num.items, ignoreSubscripts).parse()
        const right = new CanonParser(item.den.items, ignoreSubscripts).parse()
        tokens.push({ kind: 'primary', value: div(left, right) })
      } else if (item.type === 'sqrt') {
        const body = new CanonParser(item.body.items, ignoreSubscripts).parse()
        tokens.push({ kind: 'primary', value: pow(body, num(new Rat(1, 2n))) })
      } else if (item.type === 'pow') {
        const base = new CanonParser(item.base.items, ignoreSubscripts).parse()
        const exp = new CanonParser(item.sup.items, ignoreSubscripts).parse()
        tokens.push({ kind: 'primary', value: pow(base, exp) })
      } else if (item.type === 'sub') {
        const base = new CanonParser(item.base.items, ignoreSubscripts).parse()
        if (ignoreSubscripts) {
          tokens.push({ kind: 'primary', value: base })
        } else {
          const text = subText(item.sub)
          if (text !== null && base.k === 'sym') {
            tokens.push({ kind: 'primary', value: symCanon(`${base.name}_${text}`) })
          } else {
            const lower = new CanonParser(item.sub.items, ignoreSubscripts).parse()
            tokens.push({ kind: 'primary', value: { k: 'sub', base, sub: lower } })
          }
        }
      } else if (item.type === 'paren') {
        tokens.push({ kind: 'primary', value: new CanonParser(item.body.items, ignoreSubscripts).parse() })
      } else if (item.type === 'abs') {
        const body = new CanonParser(item.body.items, ignoreSubscripts).parse()
        tokens.push({ kind: 'primary', value: { k: 'abs', arg: body } })
      } else if (item.type === 'func') {
        const arg = new CanonParser(item.arg.items, ignoreSubscripts).parse()
        tokens.push({ kind: 'primary', value: funcCanon(item.name, arg) })
      }
    }
    flush()
    return tokens
  }

  peek() {
    return this.i < this.tokens.length ? this.tokens[this.i] : null
  }

  next() {
    const token = this.peek()
    if (!token) throw new Error('Неожиданный конец выражения')
    this.i += 1
    return token
  }

  parse() {
    const value = this.parseExpr(0)
    if (this.peek()) throw new Error('Лишний токен')
    return value
  }

  parseExpr(minPrec) {
    let left = this.parseUnary()
    for (;;) {
      const token = this.peek()
      if (!token) break
      const { kind, value } = token
      if (kind === 'op' && ['+', '−', '±'].includes(value)) {
        const prec = 10
        if (prec < minPrec) break
        this.next()
        const right = this.parseExpr(prec + 1)
        left = value === '−' ? add(left, mul(num(new Rat(-1)), right)) : add(left, right)
        continue
      }
      if (kind === 'op' && value === '/') {
        const prec = 20
        if (prec < minPrec) break
        this.next()
        left = div(left, this.parseExpr(prec + 1))
        continue
      }
      if (kind === 'op' && value === '·') {
        const prec = 20
        if (prec < minPrec) break
        this.next()
        left = mul(left, this.parseExpr(prec + 1))
        continue
      }
      if (kind === 'num' || kind === 'primary') {
        const prec = 20
        if (prec < minPrec) break
        left = mul(left, this.parseExpr(prec + 1))
        continue
      }
      break
    }
    return left
  }

  parseUnary() {
    const token = this.peek()
    if (token && token.kind === 'op' && ['+', '−', '±'].includes(token.value)) {
      this.next()
      const operand = this.parseUnary()
      return token.value === '−' ? mul(num(new Rat(-1)), operand) : operand
    }
    let value = this.parsePrimary()
    for (;;) {
      const next = this.peek()
      if (next && next.kind === 'op' && next.value === '%') {
        this.next()
        value = mul(value, num(new Rat(1, 100n)))
        continue
      }
      break
    }
    return value
  }

  parsePrimary() {
    const token = this.next()
    if (token.kind === 'num') return num(token.value)
    if (token.kind === 'primary') return token.value
    throw new Error(`Неожиданный токен: ${token.kind} ${token.value}`)
  }
}

export function canonical(rowNode, ignoreSubscripts = true) {
  if (!rowNode || !rowNode.items.length) return null
  try {
    return new CanonParser(rowNode.items, ignoreSubscripts).parse()
  } catch (_) {
    return null
  }
}

export function astTokens(ast) {
  switch (ast.k) {
    case 'num':
      return [`num:${ast.v.key()}`]
    case 'sym':
      return [`sym:${ast.name}`]
    case 'add': {
      const out = ['(']
      ast.items.forEach((term, index) => {
        if (index) out.push('+')
        out.push(...astTokens(term))
      })
      out.push(')')
      return out
    }
    case 'mul': {
      const out = ['(']
      ast.items.forEach((term, index) => {
        if (index) out.push('*')
        out.push(...astTokens(term))
      })
      out.push(')')
      return out
    }
    case 'pow':
      return ['pow(', ...astTokens(ast.base), '^', ...astTokens(ast.exp), ')']
    case 'func': {
      const out = [`func:${ast.name}(`]
      for (const arg of ast.args) out.push(...astTokens(arg))
      out.push(')')
      return out
    }
    case 'abs':
      return ['abs(', ...astTokens(ast.arg), ')']
    case 'sub':
      return ['sub(', ...astTokens(ast.base), ',', ...astTokens(ast.sub), ')']
    default:
      return [String(ast)]
  }
}

function findLongestMatch(a, b, alo, ahi, blo, bhi, b2j) {
  let besti = alo
  let bestj = blo
  let bestsize = 0
  let j2len = new Map()
  for (let i = alo; i < ahi; i += 1) {
    const newj2len = new Map()
    const indices = b2j.get(a[i]) || []
    for (const j of indices) {
      if (j < blo) continue
      if (j >= bhi) break
      const k = (j2len.get(j - 1) || 0) + 1
      newj2len.set(j, k)
      if (k > bestsize) {
        besti = i - k + 1
        bestj = j - k + 1
        bestsize = k
      }
    }
    j2len = newj2len
  }
  return [besti, bestj, bestsize]
}

function sequenceRatio(a, b) {
  if (!a.length && !b.length) return 1
  const b2j = new Map()
  b.forEach((token, index) => {
    if (!b2j.has(token)) b2j.set(token, [])
    b2j.get(token).push(index)
  })
  const queue = [[0, a.length, 0, b.length]]
  let matches = 0
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop()
    const [i, j, size] = findLongestMatch(a, b, alo, ahi, blo, bhi, b2j)
    if (size) {
      matches += size
      if (alo < i && blo < j) queue.push([alo, i, blo, j])
      if (i + size < ahi && j + size < bhi) queue.push([i + size, ahi, j + size, bhi])
    }
  }
  return (2 * matches) / (a.length + b.length)
}

function pyRound(value) {
  const floor = Math.floor(value)
  const diff = value - floor
  if (diff < 0.5) return floor
  if (diff > 0.5) return floor + 1
  return floor % 2 === 0 ? floor : floor + 1
}

export function compare(student, answers, ignoreSubscripts = true) {
  const studentAst = canonical(student, ignoreSubscripts)
  if (studentAst === null) return { percent: 0, exact: false, matchedIndex: null, studentAst: null }
  let best = 0
  let bestIndex = null
  for (let index = 0; index < answers.length; index += 1) {
    const answerAst = canonical(answers[index], ignoreSubscripts)
    if (answerAst === null) continue
    if (canonKey(answerAst) === canonKey(studentAst)) {
      return { percent: 100, exact: true, matchedIndex: index, studentAst }
    }
    const percent = Math.min(99, Math.max(0, pyRound(sequenceRatio(astTokens(answerAst), astTokens(studentAst)) * 100)))
    if (percent > best) {
      best = percent
      bestIndex = index
    }
  }
  return { percent: best, exact: false, matchedIndex: bestIndex, studentAst }
}
