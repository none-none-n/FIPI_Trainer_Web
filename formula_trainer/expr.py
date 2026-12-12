"""Математические выражения для тренажёра формул.

Формулы из Excel записаны обычным текстом (``v_x = v₀_x + a_x · t``).
Здесь эта запись превращается в дерево, которое умеет рисовать вертикальные
дроби, корни и степени, а также сравнивать ответ ученика с эталоном.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from fractions import Fraction
import copy
from typing import Iterator


# ---------------------------------------------------------------------------
# Узлы выражения
# ---------------------------------------------------------------------------


@dataclass
class Node:
    pass


@dataclass
class Row(Node):
    items: list[Node] = field(default_factory=list)

    def is_empty(self) -> bool:
        return not self.items


@dataclass
class Atom(Node):
    """Простой атом: цифра, знак, слово const, многоточие."""

    text: str
    kind: str = "num"  # num | op | const | ellipsis | text

    def key(self) -> str:
        return self.text


@dataclass
class Sym(Node):
    """Переменная или константа, возможно с индексом и украшениями."""

    name: str
    sub: str = ""
    vector: bool = False
    bar: bool = False
    prime: int = 0
    star: bool = False

    def key(self) -> str:
        return self.name + (("_" + self.sub) if self.sub else "")


@dataclass
class Frac(Node):
    num: Row
    den: Row


@dataclass
class Sqrt(Node):
    body: Row


@dataclass
class Pow(Node):
    base: Row
    sup: Row


@dataclass
class Sub(Node):
    base: Row
    sub: Row


@dataclass
class Paren(Node):
    body: Row


@dataclass
class Abs(Node):
    body: Row


@dataclass
class Func(Node):
    name: str
    arg: Row


def clone(node: Node) -> Node:
    return copy.deepcopy(node)


# ---------------------------------------------------------------------------
# Токенизатор
# ---------------------------------------------------------------------------


class ParseError(ValueError):
    pass


@dataclass
class Token:
    kind: str
    value: str
    pos: int


SUBSCRIPTS = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
    "₊": "+", "₋": "-", "₌": "=", "₍": "(", "₎": ")",
    "ₐ": "a", "ₑ": "e", "ₒ": "o", "ₓ": "x", "ₕ": "h",
    "ᵢ": "i", "ⱼ": "j", "ₖ": "k", "ₗ": "l", "ₘ": "m",
    "ₙ": "n", "ₚ": "p", "ᵣ": "r", "ₛ": "s", "ₜ": "t",
    "ᵤ": "u", "ᵥ": "v",
}
SUPERSCRIPTS = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
    "⁺": "+", "⁻": "-",
}
FUNCTIONS = ("sin", "cos", "tan", "ln", "log")
GREEK = set("αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ")
SPECIAL_IDENT = set("ℰ")
VEC_MARKS = {"\u20d7", "\u20d6"}
BAR_MARKS = {"\u0304", "\u0305", "\u00af"}
MINUS_CHARS = {"−", "-", "–", "—"}
MUL_CHARS = {"·", "×", "*"}
DIV_CHARS = {"/", "÷"}
UNSUPPORTED = set("≤≥→↔∑∫∠∞")

# символы, на которых заканчивается «сырой» нижний индекс
_SUB_STOP = set(" =+−-–—·×*/^()[]|<>±≤≥→↔√²³⁴⁵⁶⁷⁸⁹¹⁰%,")


def _is_letter(ch: str) -> bool:
    return ch.isalpha() or ch in SPECIAL_IDENT or ch in GREEK


def _read_raw_sub(src: str, i: int) -> tuple[str, int]:
    """Читает нижний индекс после '_' (буквы, цифры, точка, слэш)."""
    if i < len(src) and src[i] == "{":
        j = src.find("}", i + 1)
        if j < 0:
            return src[i + 1:], len(src)
        return src[i + 1:j], j + 1
    j = i
    while j < len(src):
        ch = src[j]
        if ch.isspace() or ch in _SUB_STOP:
            break
        j += 1
    return src[i:j], j


def tokenize(src: str) -> list[Token]:
    tokens: list[Token] = []
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        if ch.isspace():
            i += 1
            continue
        if ch.isascii() and ch.isdigit():
            j = i
            while j < n and src[j].isascii() and src[j].isdigit():
                j += 1
            if j < n and src[j] in ",." and j + 1 < n and src[j + 1].isdigit():
                j += 1
                while j < n and src[j].isdigit():
                    j += 1
            tokens.append(Token("NUM", src[i:j], i))
            i = j
            continue
        if ch == "_":
            text, j = _read_raw_sub(src, i + 1)
            tokens.append(Token("SUB", text, i))
            i = j
            continue
        if ch in SUBSCRIPTS:
            j = i
            text = ""
            while j < n and src[j] in SUBSCRIPTS:
                text += SUBSCRIPTS[src[j]]
                j += 1
            tokens.append(Token("SUB", text, i))
            i = j
            continue
        if ch in SUPERSCRIPTS:
            j = i
            text = ""
            while j < n and src[j] in SUPERSCRIPTS:
                text += SUPERSCRIPTS[src[j]]
                j += 1
            tokens.append(Token("SUP", text, i))
            i = j
            continue
        if ch == "^":
            tokens.append(Token("OP", "^", i))
            i += 1
            continue
        if src.startswith("...", i) or ch == "…":
            j = i + (3 if ch == "." else 1)
            tokens.append(Token("ELLIPSIS", "…", i))
            i = j
            continue
        # функции и const
        matched = False
        for word in ("const",) + FUNCTIONS:
            if src.startswith(word, i):
                after = i + len(word)
                # слово должно закончиться (латинская буква продолжает слово)
                if after >= n or not (src[after].isascii() and src[after].isalpha()):
                    tokens.append(Token("CONST" if word == "const" else "FUNC", word, i))
                    i = after
                    matched = True
                    break
        if matched:
            continue
        if ch == "Δ" and i + 1 < n and _is_letter(src[i + 1]):
            tokens.append(Token("IDENT", "Δ" + src[i + 1], i))
            i += 2
            continue
        if _is_letter(ch):
            tokens.append(Token("IDENT", ch, i))
            i += 1
            continue
        if ch in VEC_MARKS:
            tokens.append(Token("VEC", ch, i))
            i += 1
            continue
        if ch in BAR_MARKS:
            tokens.append(Token("BAR", ch, i))
            i += 1
            continue
        if ch in {"'", "′", "’"}:
            tokens.append(Token("PRIME", "'", i))
            i += 1
            continue
        if ch == '"':
            tokens.append(Token("PRIME", '"', i))
            i += 1
            continue
        if ch in MINUS_CHARS:
            tokens.append(Token("OP", "−", i))
            i += 1
            continue
        if ch == "*":
            # t* (звёздочка как часть обозначения) vs a*b (умножение)
            nxt = src[i + 1] if i + 1 < n else ""
            tokens.append(Token("STAR", "*", i) if (not nxt or nxt.isspace() or nxt in "=+−-·×/)^") else Token("OP", "·", i))
            i += 1
            continue
        if ch in MUL_CHARS:
            tokens.append(Token("OP", "·", i))
            i += 1
            continue
        if ch in DIV_CHARS:
            tokens.append(Token("OP", "/", i))
            i += 1
            continue
        if ch in UNSUPPORTED:
            raise ParseError(f"Неподдерживаемый символ: {ch!r}")
        if ch in "+±()|√%=,.":
            tokens.append(Token("OP", ch, i))
            i += 1
            continue
        raise ParseError(f"Неподдерживаемый символ: {ch!r} в {src!r}")
    return tokens


# ---------------------------------------------------------------------------
# Парсер в дерево для рисования
# ---------------------------------------------------------------------------


def _row(*items: Node) -> Row:
    return Row(list(items))


def _strip_outer_paren(row: Row) -> Row:
    if len(row.items) == 1 and isinstance(row.items[0], Paren):
        return row.items[0].body
    return row


def _join_rows(left: Row, right: Row, op: str | None = None) -> Row:
    items = list(left.items)
    if op is not None:
        items.append(Atom(op, "op"))
    items.extend(right.items)
    return Row(items)


class Parser:
    def __init__(self, tokens: list[Token]):
        self.tokens = tokens
        self.i = 0

    def peek(self) -> Token | None:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def next(self) -> Token:
        tok = self.peek()
        if tok is None:
            raise ParseError("Неожиданный конец формулы")
        self.i += 1
        return tok

    def accept(self, kind: str, value: str | None = None) -> Token | None:
        tok = self.peek()
        if tok and tok.kind == kind and (value is None or tok.value == value):
            self.i += 1
            return tok
        return None

    def parse(self) -> Row:
        row = self.parse_expr(0, set())
        if self.peek() is not None:
            tok = self.peek()
            raise ParseError(f"Лишний фрагмент: {tok.value!r}")
        return row

    # -- вспомогательные проверки -----------------------------------------
    @staticmethod
    def _starts_primary(tok: Token | None) -> bool:
        if tok is None:
            return False
        if tok.kind in {"NUM", "IDENT", "CONST", "ELLIPSIS", "FUNC"}:
            return True
        return tok.kind == "OP" and tok.value in {"(", "|", "√"}

    def parse_expr(self, min_prec: int, stop: set[str]) -> Row:
        left = self.parse_unary(stop)
        while True:
            tok = self.peek()
            if tok is None or tok.value in stop:
                break
            if tok.kind == "OP" and tok.value in {"+", "−", "±"}:
                prec = 10
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1, stop)
                left = _join_rows(left, right, tok.value)
                continue
            if tok.kind == "OP" and tok.value == "/":
                prec = 20
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1, stop)
                left = _row(Frac(_strip_outer_paren(left), _strip_outer_paren(right)))
                continue
            if tok.kind == "OP" and tok.value == "·":
                prec = 20
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1, stop)
                left = _join_rows(left, right, "·")
                continue
            # неявное умножение: 2πR, mv², 4πε₀S
            if self._starts_primary(tok):
                prec = 20
                if prec < min_prec:
                    break
                right = self.parse_expr(prec + 1, stop)
                left = _join_rows(left, right, None)
                continue
            break
        return left

    def parse_unary(self, stop: set[str]) -> Row:
        tok = self.peek()
        if tok and tok.kind == "OP" and tok.value in {"+", "−", "±"}:
            self.next()
            operand = self.parse_unary(stop)
            if tok.value == "+":
                return operand
            return _row(Atom(tok.value, "op"), *operand.items)
        if tok and tok.kind == "FUNC":
            node = self.parse_function(stop)
            return _row(node)
        if tok and tok.kind == "OP" and tok.value == "√":
            self.next()
            if self.accept("OP", "("):
                body = self.parse_expr(0, {")"})
                self._expect("OP", ")")
                return _row(Sqrt(_strip_outer_paren(body)))
            body = self.parse_unary(stop)
            return _row(Sqrt(body))
        return self.parse_postfix(self.parse_primary(stop), stop)

    def parse_postfix(self, node: Row, stop: set[str]) -> Row:
        while True:
            tok = self.peek()
            if tok is None:
                break
            if tok.kind == "SUP":
                self.next()
                sup = self.parse_superscript(tok.value)
                node = _row(Pow(_strip_outer_paren(node), sup))
                continue
            if tok.kind == "OP" and tok.value == "^":
                self.next()
                if self.accept("OP", "("):
                    sup = self.parse_expr(0, {")"})
                    self._expect("OP", ")")
                else:
                    sup = self.parse_unary(stop)
                node = _row(Pow(_strip_outer_paren(node), sup))
                continue
            if tok.kind == "SUB":
                self.next()
                if not tok.value:
                    continue
                node = _apply_sub(node, tok.value)
                continue
            if tok.kind == "PRIME":
                self.next()
                _decorate_last(node, prime=1)
                continue
            if tok.kind == "VEC":
                self.next()
                _decorate_last(node, vector=True)
                continue
            if tok.kind == "BAR":
                self.next()
                _decorate_last(node, bar=True)
                continue
            if tok.kind == "STAR":
                self.next()
                _decorate_last(node, star=True)
                continue
            if tok.kind == "OP" and tok.value == "%":
                self.next()
                node = _row(*node.items, Atom("%", "op"))
                continue
            break
        return node

    def parse_primary(self, stop: set[str]) -> Row:
        tok = self.next()
        if tok.kind == "NUM":
            return _row(Atom(tok.value, "num"))
        if tok.kind == "IDENT":
            return _row(Sym(tok.value))
        if tok.kind == "CONST":
            return _row(Atom("const", "const"))
        if tok.kind == "ELLIPSIS":
            return _row(Atom("…", "ellipsis"))
        if tok.kind == "OP" and tok.value == "(":
            body = self.parse_expr(0, {")"})
            self._expect("OP", ")")
            return _row(Paren(body))
        if tok.kind == "OP" and tok.value == "|":
            body = self.parse_expr(0, {"|"})
            self._expect("OP", "|")
            return _row(Abs(body))
        raise ParseError(f"Неожиданный токен: {tok.value!r}")

    def parse_function(self, stop: set[str]) -> Node:
        name = self.next().value
        power: Row | None = None
        tok = self.peek()
        if tok and tok.kind == "SUP":
            self.next()
            power = self.parse_superscript(tok.value)
        elif tok and tok.kind == "OP" and tok.value == "^":
            self.next()
            if self.accept("OP", "("):
                power = self.parse_expr(0, {")"})
                self._expect("OP", ")")
            else:
                power = self.parse_unary(stop)
        arg: Row
        if self.accept("OP", "("):
            arg = self.parse_expr(0, {")"})
            self._expect("OP", ")")
        else:
            parts: list[Node] = []
            while self.peek() is not None and self._starts_primary(self.peek()) and self.peek().value not in stop:
                part = self.parse_unary(stop)
                parts.extend(part.items)
            arg = Row(parts)
        func: Node = Func(name, arg)
        if power is not None:
            return Pow(_row(func), power)
        return func

    @staticmethod
    def parse_superscript(text: str) -> Row:
        text = text.strip()
        if not text:
            return Row([])
        neg = text.startswith("-")
        if neg:
            text = text[1:]
        items: list[Node] = []
        if neg:
            items.append(Atom("−", "op"))
        items.append(Atom(text, "num"))
        return Row(items)

    def _expect(self, kind: str, value: str) -> None:
        tok = self.peek()
        if tok is None or tok.kind != kind or tok.value != value:
            raise ParseError(f"Ожидался {value!r}")
        self.i += 1


def _decorate_last(row: Row, *, vector: bool = False, bar: bool = False, prime: int = 0, star: bool = False) -> None:
    for item in reversed(row.items):
        if isinstance(item, Sym):
            item.vector = item.vector or vector
            item.bar = item.bar or bar
            item.prime += prime
            item.star = item.star or star
            return
        if isinstance(item, Pow) and item.base.items:
            _decorate_last(item.base, vector=vector, bar=bar, prime=prime, star=star)
            return
        break


def _apply_sub(row: Row, text: str) -> Row:
    if len(row.items) == 1 and isinstance(row.items[0], Sym):
        row.items[0].sub += text
        return row
    if len(row.items) == 1 and isinstance(row.items[0], Pow):
        if len(row.items[0].base.items) == 1 and isinstance(row.items[0].base.items[0], Sym):
            row.items[0].base.items[0].sub += text
            return row
    return _row(Sub(row, _row(Atom(text, "text"))))


def parse_side(source: str) -> Row:
    """Разбирает одну часть формулы (без знака '=')."""
    src = source.strip()
    if not src:
        raise ParseError("Пустая формула")
    return Parser(tokenize(src)).parse()


# ---------------------------------------------------------------------------
# Утилиты для данных и редактора
# ---------------------------------------------------------------------------


def iter_symbols(row: Row) -> Iterator[Sym]:
    for item in row.items:
        if isinstance(item, Sym):
            yield item
        elif isinstance(item, (Frac,)):
            yield from iter_symbols(item.num)
            yield from iter_symbols(item.den)
        elif isinstance(item, (Sqrt,)):
            yield from iter_symbols(item.body)
        elif isinstance(item, (Pow,)):
            yield from iter_symbols(item.base)
            yield from iter_symbols(item.sup)
        elif isinstance(item, (Sub,)):
            yield from iter_symbols(item.base)
            yield from iter_symbols(item.sub)
        elif isinstance(item, (Paren, Abs)):
            yield from iter_symbols(item.body)
        elif isinstance(item, Func):
            yield from iter_symbols(item.arg)


def iter_constants(row: Row) -> Iterator[Atom]:
    for item in row.items:
        if isinstance(item, Atom) and item.kind in {"const", "ellipsis"}:
            yield item
        elif isinstance(item, Frac):
            yield from iter_constants(item.num)
            yield from iter_constants(item.den)
        elif isinstance(item, Sqrt):
            yield from iter_constants(item.body)
        elif isinstance(item, Pow):
            yield from iter_constants(item.base)
            yield from iter_constants(item.sup)
        elif isinstance(item, Sub):
            yield from iter_constants(item.base)
            yield from iter_constants(item.sub)
        elif isinstance(item, (Paren, Abs)):
            yield from iter_constants(item.body)
        elif isinstance(item, Func):
            yield from iter_constants(item.arg)


def has_empty_slots(row: Row) -> bool:
    for item in row.items:
        if isinstance(item, Frac):
            if not item.num.items or not item.den.items or has_empty_slots(item.num) or has_empty_slots(item.den):
                return True
        elif isinstance(item, Sqrt):
            if not item.body.items or has_empty_slots(item.body):
                return True
        elif isinstance(item, Pow):
            if not item.base.items or not item.sup.items or has_empty_slots(item.base) or has_empty_slots(item.sup):
                return True
        elif isinstance(item, Sub):
            if not item.base.items or not item.sub.items or has_empty_slots(item.base) or has_empty_slots(item.sub):
                return True
        elif isinstance(item, (Paren, Abs)):
            if not item.body.items or has_empty_slots(item.body):
                return True
        elif isinstance(item, Func):
            if not item.arg.items or has_empty_slots(item.arg):
                return True
    return False


def _plain(node: Node) -> str:
    if isinstance(node, Atom):
        return node.text
    if isinstance(node, Sym):
        s = node.name + (("_" + node.sub) if node.sub else "")
        s += "'" * node.prime
        return s
    if isinstance(node, Frac):
        return f"({_row_text(node.num)})/({_row_text(node.den)})"
    if isinstance(node, Sqrt):
        return f"√({_row_text(node.body)})"
    if isinstance(node, Pow):
        return f"({_row_text(node.base)})^({_row_text(node.sup)})"
    if isinstance(node, Sub):
        return f"({_row_text(node.base)})_({_row_text(node.sub)})"
    if isinstance(node, Paren):
        return f"({_row_text(node.body)})"
    if isinstance(node, Abs):
        return f"|{_row_text(node.body)}|"
    if isinstance(node, Func):
        return f"{node.name}({_row_text(node.arg)})"
    if isinstance(node, Row):
        return _row_text(node)
    return ""


def _row_text(row: Row) -> str:
    return "".join(_plain(item) for item in row.items)


def row_text(row: Row) -> str:
    """Текстовая запись дерева (для отладки и подсказок)."""
    return _row_text(row)


def node_symbol_key(sym: Sym, ignore_subscripts: bool = True) -> str:
    name = sym.name
    if not ignore_subscripts and sym.sub:
        name += "_" + sym.sub
    return name


def sub_text(row: Row) -> str | None:
    """Простой текст индекса, если его можно слить с переменной."""
    parts: list[str] = []
    for item in row.items:
        if isinstance(item, Atom) and item.kind in {"num", "text", "op"}:
            parts.append(item.text)
        elif isinstance(item, Sym):
            parts.append(item.name + item.sub)
        else:
            return None
    return "".join(parts)
