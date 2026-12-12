/*
 * Математические выражения тренажёра формул.
 * Порт formula_trainer/expr.py: формулы из Excel превращаются в дерево,
 * которое умеет рисовать дроби, корни и степени, а также сравнивать ответ.
 */

export const SUBSCRIPTS = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
  'ₐ': 'a', 'ₑ': 'e', 'ₒ': 'o', 'ₓ': 'x', 'ₕ': 'h',
  'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm',
  'ₙ': 'n', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't',
  'ᵤ': 'u', 'ᵥ': 'v',
}

export const SUPERSCRIPTS = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-',
}

const FUNCTIONS = ['sin', 'cos', 'tan', 'ln', 'log']
const GREEK = new Set('αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ')
const SPECIAL_IDENT = new Set('ℰ')
const VEC_MARKS = new Set(['\u20d7', '\u20d6'])
const BAR_MARKS = new Set(['\u0304', '\u0305', '\u00af'])
const MINUS_CHARS = new Set(['−', '-', '–', '—'])
const MUL_CHARS = new Set(['·', '×', '*'])
const DIV_CHARS = new Set(['/', '÷'])
const UNSUPPORTED = new Set('≤≥→↔∑∫∠∞')
const SUB_STOP = new Set(' =+−-–—·×*/^()[]|<>±≤≥→↔√²³⁴⁵⁶⁷⁸⁹¹⁰%,')

let idCounter = 0

export function nextId() {
  idCounter += 1
  return `f${idCounter}`
}

export function makeRow(items = []) {
  return { type: 'row', items, id: nextId() }
}

export function atom(text, kind = 'num') {
  return { type: 'atom', text: String(text), kind }
}

export function sym(name, extra = {}) {
  return { type: 'sym', name, sub: '', vector: false, bar: false, prime: 0, star: false, ...extra }
}

export function frac(num, den) {
  return { type: 'frac', num, den }
}

export function sqrt(body) {
  return { type: 'sqrt', body }
}

export function power(base, sup) {
  return { type: 'pow', base, sup }
}

export function sub(base, lower) {
  return { type: 'sub', base, sub: lower }
}

export function paren(body) {
  return { type: 'paren', body }
}

export function abs(body) {
  return { type: 'abs', body }
}

export function func(name, arg) {
  return { type: 'func', name, arg }
}

export function cloneTree(node) {
  return structuredClone(node)
}

export function ensureIds(rowNode) {
  if (!rowNode || typeof rowNode !== 'object') return rowNode
  if (!rowNode.id) rowNode.id = nextId()
  if (rowNode.type === 'row') {
    for (const item of rowNode.items) ensureIds(item)
  } else if (rowNode.type === 'frac') {
    ensureIds(rowNode.num)
    ensureIds(rowNode.den)
  } else if (rowNode.type === 'sqrt') {
    ensureIds(rowNode.body)
  } else if (rowNode.type === 'pow') {
    ensureIds(rowNode.base)
    ensureIds(rowNode.sup)
  } else if (rowNode.type === 'sub') {
    ensureIds(rowNode.base)
    ensureIds(rowNode.sub)
  } else if (rowNode.type === 'paren' || rowNode.type === 'abs') {
    ensureIds(rowNode.body)
  } else if (rowNode.type === 'func') {
    ensureIds(rowNode.arg)
  }
  return rowNode
}

export function findRow(rowNode, id) {
  if (!rowNode) return null
  if (rowNode.type === 'row' && rowNode.id === id) return rowNode
  if (rowNode.type === 'row') {
    for (const item of rowNode.items) {
      const found = findRow(item, id)
      if (found) return found
    }
  } else if (rowNode.type === 'frac') {
    return findRow(rowNode.num, id) || findRow(rowNode.den, id)
  } else if (rowNode.type === 'sqrt') {
    return findRow(rowNode.body, id)
  } else if (rowNode.type === 'pow') {
    return findRow(rowNode.base, id) || findRow(rowNode.sup, id)
  } else if (rowNode.type === 'sub') {
    return findRow(rowNode.base, id) || findRow(rowNode.sub, id)
  } else if (rowNode.type === 'paren' || rowNode.type === 'abs') {
    return findRow(rowNode.body, id)
  } else if (rowNode.type === 'func') {
    return findRow(rowNode.arg, id)
  }
  return null
}

/* Порядок строк совпадает с порядком слотов в PyQt-редакторе:
 * сначала вложенные строки, затем сама строка. */
export function collectRows(rowNode) {
  const out = []
  const walk = (node) => {
    if (!node) return
    if (node.type === 'row') {
      for (const item of node.items) walk(item)
      out.push(node)
    } else if (node.type === 'frac') {
      walk(node.num)
      walk(node.den)
    } else if (node.type === 'sqrt') {
      walk(node.body)
    } else if (node.type === 'pow') {
      walk(node.base)
      walk(node.sup)
    } else if (node.type === 'sub') {
      walk(node.base)
      walk(node.sub)
    } else if (node.type === 'paren' || node.type === 'abs') {
      walk(node.body)
    } else if (node.type === 'func') {
      walk(node.arg)
    }
  }
  walk(rowNode)
  return out
}

export class ParseError extends Error {}

export function isLetter(ch) {
  return /\p{L}/u.test(ch) || SPECIAL_IDENT.has(ch) || GREEK.has(ch)
}

function readRawSub(src, i) {
  if (i < src.length && src[i] === '{') {
    const j = src.indexOf('}', i + 1)
    if (j < 0) return [src.slice(i + 1), src.length]
    return [src.slice(i + 1, j), j + 1]
  }
  let j = i
  while (j < src.length) {
    const ch = src[j]
    if (/\s/.test(ch) || SUB_STOP.has(ch)) break
    j += 1
  }
  return [src.slice(i, j), j]
}

export function tokenize(src) {
  const tokens = []
  let i = 0
  const n = src.length
  while (i < n) {
    const ch = src[i]
    if (/\s/.test(ch)) {
      i += 1
      continue
    }
    if (ch >= '0' && ch <= '9') {
      let j = i
      while (j < n && src[j] >= '0' && src[j] <= '9') j += 1
      if (j < n && (src[j] === ',' || src[j] === '.') && j + 1 < n && src[j + 1] >= '0' && src[j + 1] <= '9') {
        j += 1
        while (j < n && src[j] >= '0' && src[j] <= '9') j += 1
      }
      tokens.push({ kind: 'NUM', value: src.slice(i, j) })
      i = j
      continue
    }
    if (ch === '_') {
      const [text, j] = readRawSub(src, i + 1)
      tokens.push({ kind: 'SUB', value: text })
      i = j
      continue
    }
    if (SUBSCRIPTS[ch]) {
      let j = i
      let text = ''
      while (j < n && SUBSCRIPTS[src[j]] !== undefined) {
        text += SUBSCRIPTS[src[j]]
        j += 1
      }
      tokens.push({ kind: 'SUB', value: text })
      i = j
      continue
    }
    if (SUPERSCRIPTS[ch]) {
      let j = i
      let text = ''
      while (j < n && SUPERSCRIPTS[src[j]] !== undefined) {
        text += SUPERSCRIPTS[src[j]]
        j += 1
      }
      tokens.push({ kind: 'SUP', value: text })
      i = j
      continue
    }
    if (ch === '^') {
      tokens.push({ kind: 'OP', value: '^' })
      i += 1
      continue
    }
    if (src.startsWith('...', i) || ch === '…') {
      tokens.push({ kind: 'ELLIPSIS', value: '…' })
      i += src.startsWith('...', i) ? 3 : 1
      continue
    }
    let matched = false
    for (const word of ['const', ...FUNCTIONS]) {
      if (src.startsWith(word, i)) {
        const after = i + word.length
        if (after >= n || !(src[after] >= 'a' && src[after] <= 'z') && !(src[after] >= 'A' && src[after] <= 'Z')) {
          tokens.push({ kind: word === 'const' ? 'CONST' : 'FUNC', value: word })
          i = after
          matched = true
          break
        }
      }
    }
    if (matched) continue
    if (ch === 'Δ' && i + 1 < n && isLetter(src[i + 1])) {
      tokens.push({ kind: 'IDENT', value: `Δ${src[i + 1]}` })
      i += 2
      continue
    }
    if (isLetter(ch)) {
      tokens.push({ kind: 'IDENT', value: ch })
      i += 1
      continue
    }
    if (VEC_MARKS.has(ch)) {
      tokens.push({ kind: 'VEC', value: ch })
      i += 1
      continue
    }
    if (BAR_MARKS.has(ch)) {
      tokens.push({ kind: 'BAR', value: ch })
      i += 1
      continue
    }
    if (ch === "'" || ch === '′' || ch === '’') {
      tokens.push({ kind: 'PRIME', value: "'" })
      i += 1
      continue
    }
    if (ch === '"') {
      tokens.push({ kind: 'PRIME', value: '"' })
      i += 1
      continue
    }
    if (MINUS_CHARS.has(ch)) {
      tokens.push({ kind: 'OP', value: '−' })
      i += 1
      continue
    }
    if (ch === '*') {
      const nxt = i + 1 < n ? src[i + 1] : ''
      tokens.push({
        kind: !nxt || /\s/.test(nxt) || '=+−-·×/)^'.includes(nxt) ? 'STAR' : 'OP',
        value: !nxt || /\s/.test(nxt) || '=+−-·×/)^'.includes(nxt) ? '*' : '·',
      })
      i += 1
      continue
    }
    if (MUL_CHARS.has(ch)) {
      tokens.push({ kind: 'OP', value: '·' })
      i += 1
      continue
    }
    if (DIV_CHARS.has(ch)) {
      tokens.push({ kind: 'OP', value: '/' })
      i += 1
      continue
    }
    if (UNSUPPORTED.has(ch)) throw new ParseError(`Неподдерживаемый символ: ${ch}`)
    if ('+±()|√%=,.'.includes(ch)) {
      tokens.push({ kind: 'OP', value: ch })
      i += 1
      continue
    }
    throw new ParseError(`Неподдерживаемый символ: ${ch} в ${src}`)
  }
  return tokens
}

function row(...items) {
  return makeRow(items)
}

function stripOuterParen(rowNode) {
  if (rowNode.items.length === 1 && rowNode.items[0].type === 'paren') {
    return rowNode.items[0].body
  }
  return rowNode
}

function joinRows(left, right, op = null) {
  const items = [...left.items]
  if (op !== null) items.push(atom(op, 'op'))
  items.push(...right.items)
  return makeRow(items)
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens
    this.i = 0
  }

  peek() {
    return this.i < this.tokens.length ? this.tokens[this.i] : null
  }

  next() {
    const token = this.peek()
    if (!token) throw new ParseError('Неожиданный конец формулы')
    this.i += 1
    return token
  }

  accept(kind, value = null) {
    const token = this.peek()
    if (token && token.kind === kind && (value === null || token.value === value)) {
      this.i += 1
      return token
    }
    return null
  }

  parse() {
    const result = this.parseExpr(0, new Set())
    if (this.peek()) throw new ParseError(`Лишний фрагмент: ${this.peek().value}`)
    return result
  }

  static startsPrimary(token) {
    if (!token) return false
    if (['NUM', 'IDENT', 'CONST', 'ELLIPSIS', 'FUNC'].includes(token.kind)) return true
    return token.kind === 'OP' && ['(', '|', '√'].includes(token.value)
  }

  parseExpr(minPrec, stop) {
    let left = this.parseUnary(stop)
    for (;;) {
      const token = this.peek()
      if (!token || stop.has(token.value)) break
      if (token.kind === 'OP' && ['+', '−', '±'].includes(token.value)) {
        const prec = 10
        if (prec < minPrec) break
        this.next()
        const right = this.parseExpr(prec + 1, stop)
        left = joinRows(left, right, token.value)
        continue
      }
      if (token.kind === 'OP' && token.value === '/') {
        const prec = 20
        if (prec < minPrec) break
        this.next()
        const right = this.parseExpr(prec + 1, stop)
        left = row(frac(stripOuterParen(left), stripOuterParen(right)))
        continue
      }
      if (token.kind === 'OP' && token.value === '·') {
        const prec = 20
        if (prec < minPrec) break
        this.next()
        const right = this.parseExpr(prec + 1, stop)
        left = joinRows(left, right, '·')
        continue
      }
      if (Parser.startsPrimary(token)) {
        const prec = 20
        if (prec < minPrec) break
        const right = this.parseExpr(prec + 1, stop)
        left = joinRows(left, right, null)
        continue
      }
      break
    }
    return left
  }

  parseUnary(stop) {
    const token = this.peek()
    if (token && token.kind === 'OP' && ['+', '−', '±'].includes(token.value)) {
      this.next()
      const operand = this.parseUnary(stop)
      if (token.value === '+') return operand
      return makeRow([atom(token.value, 'op'), ...operand.items])
    }
    if (token && token.kind === 'FUNC') {
      return makeRow([this.parseFunction(stop)])
    }
    if (token && token.kind === 'OP' && token.value === '√') {
      this.next()
      if (this.accept('OP', '(')) {
        const body = this.parseExpr(0, new Set([')']))
        this.expect('OP', ')')
        return row(sqrt(stripOuterParen(body)))
      }
      const body = this.parseUnary(stop)
      return row(sqrt(body))
    }
    return this.parsePostfix(this.parsePrimary(stop), stop)
  }

  parsePostfix(node, stop) {
    for (;;) {
      const token = this.peek()
      if (!token) break
      if (token.kind === 'SUP') {
        this.next()
        node = row(power(stripOuterParen(node), this.parseSuperscript(token.value)))
        continue
      }
      if (token.kind === 'OP' && token.value === '^') {
        this.next()
        let sup
        if (this.accept('OP', '(')) {
          sup = this.parseExpr(0, new Set([')']))
          this.expect('OP', ')')
        } else {
          sup = this.parseUnary(stop)
        }
        node = row(power(stripOuterParen(node), sup))
        continue
      }
      if (token.kind === 'SUB') {
        this.next()
        if (!token.value) continue
        node = applySub(node, token.value)
        continue
      }
      if (token.kind === 'PRIME') {
        this.next()
        decorateLast(node, { prime: 1 })
        continue
      }
      if (token.kind === 'VEC') {
        this.next()
        decorateLast(node, { vector: true })
        continue
      }
      if (token.kind === 'BAR') {
        this.next()
        decorateLast(node, { bar: true })
        continue
      }
      if (token.kind === 'STAR') {
        this.next()
        decorateLast(node, { star: true })
        continue
      }
      if (token.kind === 'OP' && token.value === '%') {
        this.next()
        node = makeRow([...node.items, atom('%', 'op')])
        continue
      }
      break
    }
    return node
  }

  parsePrimary(stop) {
    const token = this.next()
    if (token.kind === 'NUM') return row(atom(token.value, 'num'))
    if (token.kind === 'IDENT') return row(sym(token.value))
    if (token.kind === 'CONST') return row(atom('const', 'const'))
    if (token.kind === 'ELLIPSIS') return row(atom('…', 'ellipsis'))
    if (token.kind === 'OP' && token.value === '(') {
      const body = this.parseExpr(0, new Set([')']))
      this.expect('OP', ')')
      return row(paren(body))
    }
    if (token.kind === 'OP' && token.value === '|') {
      const body = this.parseExpr(0, new Set(['|']))
      this.expect('OP', '|')
      return row(abs(body))
    }
    throw new ParseError(`Неожиданный токен: ${token.value}`)
  }

  parseFunction(stop) {
    const name = this.next().value
    let exponent = null
    let token = this.peek()
    if (token && token.kind === 'SUP') {
      this.next()
      exponent = this.parseSuperscript(token.value)
    } else if (token && token.kind === 'OP' && token.value === '^') {
      this.next()
      if (this.accept('OP', '(')) {
        exponent = this.parseExpr(0, new Set([')']))
        this.expect('OP', ')')
      } else {
        exponent = this.parseUnary(stop)
      }
    }
    let arg
    if (this.accept('OP', '(')) {
      arg = this.parseExpr(0, new Set([')']))
      this.expect('OP', ')')
    } else {
      const parts = []
      while (this.peek() && Parser.startsPrimary(this.peek()) && !stop.has(this.peek().value)) {
        const part = this.parseUnary(stop)
        parts.push(...part.items)
      }
      arg = makeRow(parts)
    }
    const node = func(name, arg)
    return exponent ? power(row(node), exponent) : node
  }

  parseSuperscript(text) {
    text = text.trim()
    if (!text) return makeRow([])
    const negative = text.startsWith('-')
    if (negative) text = text.slice(1)
    const items = []
    if (negative) items.push(atom('−', 'op'))
    items.push(atom(text, 'num'))
    return makeRow(items)
  }

  expect(kind, value) {
    const token = this.peek()
    if (!token || token.kind !== kind || token.value !== value) {
      throw new ParseError(`Ожидался ${value}`)
    }
    this.i += 1
  }
}

function decorateLast(rowNode, { vector = false, bar = false, prime = 0, star = false }) {
  for (let i = rowNode.items.length - 1; i >= 0; i -= 1) {
    const item = rowNode.items[i]
    if (item.type === 'sym') {
      item.vector = item.vector || vector
      item.bar = item.bar || bar
      item.prime += prime
      item.star = item.star || star
      return
    }
    if (item.type === 'pow' && item.base.items.length) {
      decorateLast(item.base, { vector, bar, prime, star })
      return
    }
    break
  }
}

function applySub(rowNode, text) {
  if (rowNode.items.length === 1 && rowNode.items[0].type === 'sym') {
    rowNode.items[0].sub += text
    return rowNode
  }
  if (rowNode.items.length === 1 && rowNode.items[0].type === 'pow') {
    const base = rowNode.items[0].base
    if (base.items.length === 1 && base.items[0].type === 'sym') {
      base.items[0].sub += text
      return rowNode
    }
  }
  return row(sub(rowNode, row(atom(text, 'text'))))
}

export function parseSide(source) {
  const src = String(source || '').trim()
  if (!src) throw new ParseError('Пустая формула')
  return new Parser(tokenize(src)).parse()
}

export function hasEmptySlots(rowNode) {
  for (const item of rowNode.items) {
    if (item.type === 'frac') {
      if (!item.num.items.length || !item.den.items.length || hasEmptySlots(item.num) || hasEmptySlots(item.den)) return true
    } else if (item.type === 'sqrt') {
      if (!item.body.items.length || hasEmptySlots(item.body)) return true
    } else if (item.type === 'pow') {
      if (!item.base.items.length || !item.sup.items.length || hasEmptySlots(item.base) || hasEmptySlots(item.sup)) return true
    } else if (item.type === 'sub') {
      if (!item.base.items.length || !item.sub.items.length || hasEmptySlots(item.base) || hasEmptySlots(item.sub)) return true
    } else if (item.type === 'paren' || item.type === 'abs') {
      if (!item.body.items.length || hasEmptySlots(item.body)) return true
    } else if (item.type === 'func') {
      if (!item.arg.items.length || hasEmptySlots(item.arg)) return true
    }
  }
  return false
}

export function nodeSymbolKey(symNode, ignoreSubscripts = true) {
  return symNode.name + (!ignoreSubscripts && symNode.sub ? `_${symNode.sub}` : '')
}

export function subText(rowNode) {
  const parts = []
  for (const item of rowNode.items) {
    if (item.type === 'atom' && ['num', 'text', 'op'].includes(item.kind)) parts.push(item.text)
    else if (item.type === 'sym') parts.push(item.name + item.sub)
    else return null
  }
  return parts.join('')
}

function plain(node) {
  if (node.type === 'atom') return node.text
  if (node.type === 'sym') return node.name + (node.sub ? `_${node.sub}` : '') + "'".repeat(node.prime)
  if (node.type === 'frac') return `(${rowText(node.num)})/(${rowText(node.den)})`
  if (node.type === 'sqrt') return `√(${rowText(node.body)})`
  if (node.type === 'pow') return `(${rowText(node.base)})^(${rowText(node.sup)})`
  if (node.type === 'sub') return `(${rowText(node.base)})_(${rowText(node.sub)})`
  if (node.type === 'paren') return `(${rowText(node.body)})`
  if (node.type === 'abs') return `|${rowText(node.body)}|`
  if (node.type === 'func') return `${node.name}(${rowText(node.arg)})`
  if (node.type === 'row') return rowText(node)
  return ''
}

export function rowText(rowNode) {
  return rowNode.items.map(plain).join('')
}
