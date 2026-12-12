const FUNCTION_KEYS = [
  ['sin', 'func:sin', 'accent'],
  ['cos', 'func:cos', 'accent'],
  ['tan', 'func:tan', 'accent'],
  ['ln', 'func:ln', 'accent'],
  ['log', 'func:log', 'accent'],
  ['const', 'const', 'muted'],
  ['…', 'ellipsis', 'muted'],
  ['±', 'pm', 'muted'],
  ['%', 'percent', 'muted'],
]

const KEY_ROWS = [
  [
    ['x²', 'power', 'accent'],
    ['xₙ', 'sub', 'accent'],
    ['√', 'sqrt', 'accent'],
    ['a/b', 'fraction', 'primary'],
    ['|a|', 'abs', 'accent'],
    ['⌫', 'backspace', 'muted'],
  ],
  [
    ['7', 'text:7', 'key'],
    ['8', 'text:8', 'key'],
    ['9', 'text:9', 'key'],
    ['÷', 'fraction', 'accent'],
    ['(', 'paren', 'accent'],
    ['C', 'clear', 'muted'],
  ],
  [
    ['4', 'text:4', 'key'],
    ['5', 'text:5', 'key'],
    ['6', 'text:6', 'key'],
    ['×', 'text:×', 'accent'],
    [')', 'right', 'muted'],
    ['←', 'left', 'muted'],
  ],
  [
    ['1', 'text:1', 'key'],
    ['2', 'text:2', 'key'],
    ['3', 'text:3', 'key'],
    ['−', 'text:−', 'accent'],
    ['π', 'text:π', 'accent'],
    ['→', 'right', 'muted'],
  ],
  [
    ['0', 'text:0', 'key'],
    [',', 'text:,', 'key'],
    ['.', 'text:.', 'key'],
    ['+', 'text:+', 'key'],
    ['sin', 'func:sin', 'muted'],
    ['↶', 'undo', 'muted'],
  ],
]

export default function MathKeyboard({ onAction, onText, disabled = false }) {
  const press = (command) => {
    if (disabled) return
    if (command.startsWith('text:')) onText?.(command.slice(5))
    else onAction?.(command)
  }

  return (
    <div className={`ft-keyboard ${disabled ? 'disabled' : ''}`}>
      <div className="ft-keyboard-body">
        <div className="ft-keyboard-left">
          <div className="ft-key-label">Функции и константы</div>
          <div className="ft-func-grid">
            {FUNCTION_KEYS.map(([label, command, kind]) => (
              <button
                key={command}
                type="button"
                className={`ft-key ft-key-${kind}`}
                onClick={() => press(command)}
                disabled={disabled}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ft-keyboard-right">
          <div className="ft-key-label">Клавиатура</div>
          <div className="ft-key-grid">
            {KEY_ROWS.map((row, rowIndex) =>
              row.map(([label, command, kind]) => (
                <button
                  key={`${rowIndex}-${command}-${label}`}
                  type="button"
                  className={`ft-key ft-key-${kind}`}
                  onClick={() => press(command)}
                  disabled={disabled}
                >
                  {label}
                </button>
              ))
            )}
          </div>
        </div>
      </div>
      <p className="ft-keyboard-hint">
        Дроби, корни и степени вводятся кнопками. Стрелки ← → переключают числитель,
        знаменатель и другие места формулы.
      </p>
    </div>
  )
}
