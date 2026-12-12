import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  abs,
  atom,
  cloneTree,
  collectRows,
  ensureIds,
  findRow,
  frac,
  func,
  hasEmptySlots,
  isLetter,
  makeRow,
  paren,
  power,
  sqrt,
  sub,
  sym,
} from './expr'
import MathFormula from './MathFormula'

const CYR_TO_LAT = {
  а: 'a', в: 'v', е: 'e', к: 'k', м: 'm', н: 'n',
  о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
}

const FormulaEditor = forwardRef(function FormulaEditor(
  { lhs, disabled = false, onChange, onSubmit },
  ref
) {
  const rootRef = useRef(null)
  const wrapRef = useRef(null)
  const equationRef = useRef(null)
  const rhsRef = useRef(null)
  if (!rhsRef.current) rhsRef.current = ensureIds(makeRow([]))
  const [activeId, setActiveId] = useState(() => rhsRef.current.id)
  const activeRef = useRef(activeId)
  const [version, setVersion] = useState(0)
  const undoRef = useRef([])
  const changeRef = useRef(onChange)
  changeRef.current = onChange

  const setActive = (id) => {
    activeRef.current = id
    setActiveId(id)
  }

  const notify = () => {
    const rhs = rhsRef.current
    changeRef.current?.({
      empty: !rhs.items.length,
      complete: Boolean(rhs.items.length) && !hasEmptySlots(rhs),
    })
  }

  const bump = () => {
    setVersion((value) => value + 1)
    notify()
  }

  const activeRow = () => findRow(rhsRef.current, activeRef.current) || rhsRef.current

  const pushUndo = () => {
    undoRef.current.push(cloneTree(rhsRef.current))
    if (undoRef.current.length > 80) undoRef.current.shift()
  }

  const appendNode = (node) => {
    if (disabled) return
    pushUndo()
    ensureIds(node)
    activeRow().items.push(node)
    bump()
  }

  const insertAtom = (text, kind = 'num') => appendNode(atom(text, kind))

  const insertSymbol = (name) => appendNode(sym(name))

  const insertFunc = (name) => {
    if (disabled) return
    pushUndo()
    const node = func(name, makeRow([]))
    activeRow().items.push(node)
    setActive(node.arg.id)
    bump()
  }

  const insertFraction = () => {
    if (disabled) return
    pushUndo()
    const active = activeRow()
    if (active.items.length) {
      const numerator = makeRow([...active.items])
      const denominator = makeRow([])
      active.items = [frac(numerator, denominator)]
      setActive(denominator.id)
    } else {
      const node = frac(makeRow([]), makeRow([]))
      active.items.push(node)
      setActive(node.num.id)
    }
    bump()
  }

  const insertSqrt = () => {
    if (disabled) return
    pushUndo()
    const node = sqrt(makeRow([]))
    activeRow().items.push(node)
    setActive(node.body.id)
    bump()
  }

  const insertParen = () => {
    if (disabled) return
    pushUndo()
    const node = paren(makeRow([]))
    activeRow().items.push(node)
    setActive(node.body.id)
    bump()
  }

  const insertAbs = () => {
    if (disabled) return
    pushUndo()
    const node = abs(makeRow([]))
    activeRow().items.push(node)
    setActive(node.body.id)
    bump()
  }

  const insertPower = () => {
    if (disabled) return
    pushUndo()
    const active = activeRow()
    if (active.items.length) {
      const last = active.items.pop()
      const node = power(makeRow([last]), makeRow([]))
      active.items.push(node)
      setActive(node.sup.id)
    } else {
      const node = power(makeRow([]), makeRow([]))
      active.items.push(node)
      setActive(node.base.id)
    }
    bump()
  }

  const insertSub = () => {
    if (disabled) return
    pushUndo()
    const active = activeRow()
    if (active.items.length) {
      const last = active.items.pop()
      const node = sub(makeRow([last]), makeRow([]))
      active.items.push(node)
      setActive(node.sub.id)
    } else {
      const node = sub(makeRow([]), makeRow([]))
      active.items.push(node)
      setActive(node.base.id)
    }
    bump()
  }

  const backspace = () => {
    if (disabled) return
    const active = activeRow()
    if (!active.items.length) return
    pushUndo()
    active.items.pop()
    bump()
  }

  const clear = () => {
    if (disabled) return
    if (!rhsRef.current.items.length) return
    pushUndo()
    rhsRef.current.items = []
    setActive(rhsRef.current.id)
    bump()
  }

  const undo = () => {
    if (disabled) return
    if (!undoRef.current.length) return
    rhsRef.current = undoRef.current.pop()
    setActive(rhsRef.current.id)
    bump()
  }

  const cycleSlot = (direction) => {
    if (disabled) return
    const rows = collectRows(rhsRef.current)
    if (!rows.length) {
      setActive(rhsRef.current.id)
      return
    }
    let index = rows.findIndex((row) => row.id === activeRef.current)
    if (index < 0) index = rows.length - 1
    index = (index + direction + rows.length) % rows.length
    setActive(rows[index].id)
    rootRef.current?.focus()
  }

  const typeText = (text) => {
    if (disabled || !text) return
    let value = text
    if (CYR_TO_LAT[value]) value = CYR_TO_LAT[value]
    for (const raw of Array.from(value)) {
      if (raw >= '0' && raw <= '9') insertAtom(raw, 'num')
      else if (raw === ',' || raw === '.') insertAtom(raw, 'num')
      else if ('+−-±·×*%'.includes(raw)) {
        insertAtom({ '*': '·', '-': '−', '×': '·' }[raw] || raw, 'op')
      } else if (raw === '/') insertFraction()
      else if (raw === '^') insertPower()
      else if (raw === '_') insertSub()
      else if (raw === '(') insertParen()
      else if (raw === '|') insertAbs()
      else if (raw === '√') insertSqrt()
      else if (raw !== '=' && isLetter(raw)) insertSymbol(raw)
    }
  }

  const action = (command) => {
    if (command.startsWith('func:')) insertFunc(command.split(':', 2)[1])
    else if (command === 'fraction') insertFraction()
    else if (command === 'power') insertPower()
    else if (command === 'sub') insertSub()
    else if (command === 'sqrt') insertSqrt()
    else if (command === 'paren') insertParen()
    else if (command === 'abs') insertAbs()
    else if (command === 'const') insertAtom('const', 'const')
    else if (command === 'ellipsis') insertAtom('…', 'ellipsis')
    else if (command === 'pm') insertAtom('±', 'op')
    else if (command === 'percent') insertAtom('%', 'op')
    else if (command === 'backspace') backspace()
    else if (command === 'clear') clear()
    else if (command === 'left') cycleSlot(-1)
    else if (command === 'right') cycleSlot(1)
    else if (command === 'undo') undo()
  }

  useImperativeHandle(ref, () => ({
    getRhs: () => rhsRef.current,
    isComplete: () => Boolean(rhsRef.current.items.length) && !hasEmptySlots(rhsRef.current),
    isEmpty: () => !rhsRef.current.items.length,
    cycleSlot,
    typeText,
    action,
    focus: () => rootRef.current?.focus(),
    reset: () => {
      rhsRef.current = ensureIds(makeRow([]))
      undoRef.current = []
      setActive(rhsRef.current.id)
      bump()
    },
  }))

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const equation = equationRef.current
    if (!wrap || !equation) return
    let size = 34
    equation.style.fontSize = `${size}px`
    let guard = 0
    while (equation.scrollWidth > wrap.clientWidth - 4 && size > 16 && guard < 40) {
      size -= 1.5
      equation.style.fontSize = `${size}px`
      guard += 1
    }
  }, [version, lhs])

  useEffect(() => {
    rootRef.current?.focus()
  }, [])

  const onKeyDown = (event) => {
    if (disabled) return
    const key = event.key
    if (key === 'Backspace') {
      event.preventDefault()
      backspace()
    } else if (key === 'Delete') {
      event.preventDefault()
      clear()
    } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
      event.preventDefault()
      cycleSlot(-1)
    } else if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'Tab') {
      event.preventDefault()
      cycleSlot(event.shiftKey && key === 'Tab' ? -1 : 1)
    } else if (key === 'Enter') {
      event.preventDefault()
      onSubmit?.()
    } else if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
      event.preventDefault()
      undo()
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey && key.length === 1) {
      event.preventDefault()
      typeText(key)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`ft-editor ${disabled ? 'disabled' : ''}`}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={onKeyDown}
      onPointerDown={() => rootRef.current?.focus()}
    >
      <span className="ft-editor-accent" aria-hidden="true" />
      <div className="ft-equation-wrap" ref={wrapRef}>
        <div className="ft-equation" ref={equationRef}>
          <MathFormula row={lhs} className="ft-lhs" />
          <span className="ft-eq-sign">=</span>
          <MathFormula
            row={rhsRef.current}
            activeId={activeId}
            onSlot={disabled ? undefined : (id) => { setActive(id); rootRef.current?.focus() }}
            className="ft-rhs"
          />
        </div>
      </div>
    </div>
  )
})

export default FormulaEditor
