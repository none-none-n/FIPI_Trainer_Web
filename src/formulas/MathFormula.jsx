import React from 'react'

function Caret() {
  return <span className="mcaret" aria-hidden="true" />
}

function Slot({ row, activeId, onSlot }) {
  const active = row.id === activeId
  return (
    <span
      className={`mslot ${active ? 'active' : ''}`}
      onPointerDown={
        onSlot
          ? (event) => {
              event.preventDefault()
              event.stopPropagation()
              onSlot(row.id)
            }
          : undefined
      }
    >
      {active && <Caret />}
    </span>
  )
}

function needsParens(row) {
  if (!row.items.length) return false
  if (row.items.some((item) => ['frac', 'sqrt', 'sub'].includes(item.type))) return true
  if (row.items.some((item) => item.type === 'atom' && item.kind === 'op' && ['+', '−', '±'].includes(item.text))) return true
  return row.items.length > 3
}

function SymView({ node }) {
  const name = node.name || ''
  const sub = node.sub || ''
  const subItalic = sub && !/[А-Яа-яЁё]/.test(sub) && !/\d/.test(sub)
  return (
    <span className={`msym ${node.vector ? 'vector' : ''} ${node.bar ? 'bar' : ''}`}>
      <span className="msym-name">{name}</span>
      {sub && <sub className={`msym-sub ${subItalic ? 'italic' : ''}`}>{sub}</sub>}
      {node.prime > 0 && <sup className="msym-prime">{'′'.repeat(node.prime)}</sup>}
      {node.star && <sup className="msym-prime">*</sup>}
      {node.vector && <span className="mvector-mark" aria-hidden="true" />}
    </span>
  )
}

function MathNode({ node, activeId, onSlot }) {
  if (!node) return null
  switch (node.type) {
    case 'atom': {
      const text = node.text === '-' ? '−' : node.text
      return <span className={`matom matom-${node.kind}`}>{text}</span>
    }
    case 'sym':
      return <SymView node={node} />
    case 'frac':
      return (
        <span className="mfrac">
          <span className="mfrac-num">
            <MathRow row={node.num} activeId={activeId} onSlot={onSlot} />
          </span>
          <span className="mfrac-line" />
          <span className="mfrac-den">
            <MathRow row={node.den} activeId={activeId} onSlot={onSlot} />
          </span>
        </span>
      )
    case 'sqrt':
      return (
        <span className="msqrt">
          <span className="msqrt-sign">√</span>
          <span className="msqrt-body">
            <MathRow row={node.body} activeId={activeId} onSlot={onSlot} />
          </span>
        </span>
      )
    case 'pow':
      return (
        <span className="mpow">
          <MathRow row={node.base} activeId={activeId} onSlot={onSlot} />
          <span className="mpow-sup">
            <MathRow row={node.sup} activeId={activeId} onSlot={onSlot} />
          </span>
        </span>
      )
    case 'sub':
      return (
        <span className="msub">
          <MathRow row={node.base} activeId={activeId} onSlot={onSlot} />
          <span className="msub-sub">
            <MathRow row={node.sub} activeId={activeId} onSlot={onSlot} />
          </span>
        </span>
      )
    case 'paren':
      return (
        <span className="mwrap">
          <span className="mparen">(</span>
          <MathRow row={node.body} activeId={activeId} onSlot={onSlot} />
          <span className="mparen">)</span>
        </span>
      )
    case 'abs':
      return (
        <span className="mwrap mabs">
          <span className="mabs-line">|</span>
          <MathRow row={node.body} activeId={activeId} onSlot={onSlot} />
          <span className="mabs-line">|</span>
        </span>
      )
    case 'func': {
      const wrapped = needsParens(node.arg)
      return (
        <span className="mfunc">
          <span className="mfunc-name">{node.name}</span>
          <span className="mfunc-arg">
            {wrapped && <span className="mparen small">(</span>}
            <MathRow row={node.arg} activeId={activeId} onSlot={onSlot} />
            {wrapped && <span className="mparen small">)</span>}
          </span>
        </span>
      )
    }
    default:
      return null
  }
}

export function MathRow({ row, activeId, onSlot }) {
  if (!row) return null
  if (!row.items.length) {
    return <Slot row={row} activeId={activeId} onSlot={onSlot} />
  }
  return (
    <span className="mrow">
      {row.items.map((item, index) => (
        <MathNode key={`${item.type}-${index}`} node={item} activeId={activeId} onSlot={onSlot} />
      ))}
      {row.id === activeId && <Caret />}
    </span>
  )
}

export default function MathFormula({ row, activeId, onSlot, className = '' }) {
  return (
    <span className={`mformula ${className}`}>
      <MathRow row={row} activeId={activeId} onSlot={onSlot} />
    </span>
  )
}
