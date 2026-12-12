"""Сравнение ответа ученика с эталонными формулами.

Ключевая особенность: по умолчанию нижние индексы полностью игнорируются.
То есть ``v₀_x`` и ``v`` считаются одной и той же переменной, а ``E_п`` и
``E_к`` — тоже.  Это сделано по требованию: индексы не должны влиять ни на
процент совпадения, ни на итоговую правильность.
"""

from __future__ import annotations

from dataclasses import dataclass
from difflib import SequenceMatcher
from fractions import Fraction
from typing import Iterable

from .expr import (
    Abs,
    Atom,
    Frac,
    Func,
    Node,
    Paren,
    Pow,
    Row,
    Sqrt,
    Sub,
    Sym,
    node_symbol_key,
    sub_text,
)


# Каноническое выражение — вложенные кортежи:
#   ("num", Fraction)
#   ("sym", key)
#   ("add", (terms...))
#   ("mul", (factors...))
#   ("pow", base, exponent)
#   ("func", name, (args...))
#   ("abs", arg)
Canon = tuple


def _num(value: Fraction | int) -> Canon:
    return ("num", Fraction(value))


def _sym(key: str) -> Canon:
    return ("sym", key)


def _flatten(kind: str, values: Iterable[Canon]) -> list[Canon]:
    out: list[Canon] = []
    for value in values:
        if value[0] == kind:
            out.extend(value[1])
        else:
            out.append(value)
    return out


def _add(*terms: Canon) -> Canon:
    flat = _flatten("add", terms)
    coeff = Fraction(0)
    rest: list[Canon] = []
    for term in flat:
        if term[0] == "num":
            coeff += term[1]
        else:
            rest.append(term)
    if coeff != 0:
        rest.append(_num(coeff))
    if not rest:
        return _num(0)
    if len(rest) == 1:
        return rest[0]
    rest.sort(key=repr)
    return ("add", tuple(rest))


def _mul(*factors: Canon) -> Canon:
    flat = _flatten("mul", factors)
    if any(f == _num(0) for f in flat):
        return _num(0)
    coeff = Fraction(1)
    rest: list[Canon] = []
    for factor in flat:
        if factor[0] == "num":
            coeff *= factor[1]
        else:
            rest.append(factor)
    # Важно: одинаковые множители НЕ сворачиваем в степень.  Иначе при
    # игнорировании индексов p/p₀ превращалось бы в p/p = 1, и ученику
    # достаточно было бы ввести «1».  Структура формулы должна сохраняться.
    result: list[Canon] = []
    if coeff != 1 or not rest:
        result.append(_num(coeff))
    result.extend(rest)
    if not result:
        return _num(1)
    if len(result) == 1:
        return result[0]
    result.sort(key=repr)
    return ("mul", tuple(result))


def _pow(base: Canon, exponent: Canon) -> Canon:
    if exponent == _num(0):
        return _num(1)
    if exponent == _num(1):
        return base
    if base == _num(1):
        return _num(1)
    if base[0] == "pow":
        inner_base, inner_exp = base[1], base[2]
        return _pow(inner_base, _mul(inner_exp, exponent))
    if base[0] == "num" and exponent[0] == "num":
        exp = exponent[1]
        if exp.denominator == 1:
            return _num(base[1] ** int(exp))
    # (a·b)^n = a^n·b^n для целых n
    if base[0] == "mul" and exponent[0] == "num" and exponent[1].denominator == 1:
        return _mul(*(_pow(f, exponent) for f in base[1]))
    return ("pow", base, exponent)


def _div(a: Canon, b: Canon) -> Canon:
    return _mul(a, _pow(b, _num(-1)))


def _func(name: str, arg: Canon) -> Canon:
    return ("func", name, (arg,))


# ---------------------------------------------------------------------------
# Разбор дерева редактора в каноническое выражение
# ---------------------------------------------------------------------------


class _CanonParser:
    def __init__(self, items: list[Node], ignore_subscripts: bool):
        self.tokens = self._tokens(items, ignore_subscripts)
        self.i = 0
        self.ignore = ignore_subscripts

    @staticmethod
    def _tokens(items: list[Node], ignore_subscripts: bool) -> list[tuple[str, object]]:
        tokens: list[tuple[str, object]] = []
        number = ""
        for item in items:
            if isinstance(item, Atom) and (item.kind == "num" or item.text in {",", "."}):
                number += item.text.replace(".", ",")
                continue
            if number:
                tokens.append(("num", _parse_number(number)))
                number = ""
            if isinstance(item, Atom):
                if item.kind in {"const", "ellipsis"}:
                    tokens.append(("primary", _sym("const" if item.kind == "const" else "…")))
                elif item.kind == "text":
                    tokens.append(("primary", _sym(item.text)))
                elif item.kind == "op" and item.text in {"+", "−", "±", "·", "×", "/", "÷", "%", "="}:
                    tokens.append(("op", "−" if item.text == "-" else ("·" if item.text == "×" else item.text)))
                else:
                    tokens.append(("op", item.text))
            elif isinstance(item, Sym):
                tokens.append(("primary", _sym(node_symbol_key(item, ignore_subscripts))))
            elif isinstance(item, Frac):
                left = _CanonParser(item.num.items, ignore_subscripts).parse()
                right = _CanonParser(item.den.items, ignore_subscripts).parse()
                tokens.append(("primary", _div(left, right)))
            elif isinstance(item, Sqrt):
                body = _CanonParser(item.body.items, ignore_subscripts).parse()
                tokens.append(("primary", _pow(body, _num(Fraction(1, 2)))))
            elif isinstance(item, Pow):
                base = _CanonParser(item.base.items, ignore_subscripts).parse()
                exp = _CanonParser(item.sup.items, ignore_subscripts).parse()
                tokens.append(("primary", _pow(base, exp)))
            elif isinstance(item, Sub):
                base = _CanonParser(item.base.items, ignore_subscripts).parse()
                if ignore_subscripts:
                    tokens.append(("primary", base))
                else:
                    text = sub_text(item.sub)
                    if text is not None and base[0] == "sym":
                        tokens.append(("primary", _sym(base[1] + "_" + text)))
                    else:
                        sub = _CanonParser(item.sub.items, ignore_subscripts).parse()
                        tokens.append(("primary", ("sub", base, sub)))
            elif isinstance(item, Paren):
                tokens.append(("primary", _CanonParser(item.body.items, ignore_subscripts).parse()))
            elif isinstance(item, Abs):
                body = _CanonParser(item.body.items, ignore_subscripts).parse()
                tokens.append(("primary", ("abs", body)))
            elif isinstance(item, Func):
                arg = _CanonParser(item.arg.items, ignore_subscripts).parse()
                tokens.append(("primary", ("func", item.name, (arg,))))
        if number:
            tokens.append(("num", _parse_number(number)))
        return tokens

    def peek(self) -> tuple[str, object] | None:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def next(self) -> tuple[str, object]:
        token = self.peek()
        if token is None:
            raise ValueError("Неожиданный конец выражения")
        self.i += 1
        return token

    def parse(self) -> Canon:
        value = self.parse_expr(0)
        if self.peek() is not None:
            raise ValueError(f"Лишний токен: {self.peek()}")
        return value

    def parse_expr(self, min_prec: int) -> Canon:
        left = self.parse_unary()
        while True:
            token = self.peek()
            if token is None:
                break
            kind, value = token
            if kind == "op" and value in {"+", "−", "±"}:
                prec = 10
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1)
                if value == "−":
                    left = _add(left, _mul(_num(-1), right))
                else:
                    left = _add(left, right)
                continue
            if kind == "op" and value == "/":
                prec = 20
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1)
                left = _div(left, right)
                continue
            if kind == "op" and value in {"·"}:
                prec = 20
                if prec < min_prec:
                    break
                self.next()
                right = self.parse_expr(prec + 1)
                left = _mul(left, right)
                continue
            if kind in {"num", "primary"}:
                prec = 20
                if prec < min_prec:
                    break
                right = self.parse_expr(prec + 1)
                left = _mul(left, right)
                continue
            break
        return left

    def parse_unary(self) -> Canon:
        token = self.peek()
        if token and token[0] == "op" and token[1] in {"+", "−", "±"}:
            self.next()
            operand = self.parse_unary()
            if token[1] == "−":
                return _mul(_num(-1), operand)
            return operand
        value = self.parse_primary()
        while True:
            token = self.peek()
            if token and token[0] == "op" and token[1] == "%":
                self.next()
                value = _mul(value, _num(Fraction(1, 100)))
                continue
            break
        return value

    def parse_primary(self) -> Canon:
        kind, value = self.next()
        if kind == "num":
            return _num(value)
        if kind == "primary":
            return value  # type: ignore[return-value]
        raise ValueError(f"Неожиданный токен: {kind} {value}")


def _parse_number(text: str) -> Fraction:
    text = text.strip().replace(" ", "")
    if not text:
        return Fraction(0)
    if text in {",", "."}:
        return Fraction(0)
    return Fraction(text.replace(",", "."))


def canonical(row: Row, ignore_subscripts: bool = True) -> Canon | None:
    if not row.items:
        return None
    try:
        return _CanonParser(row.items, ignore_subscripts).parse()
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Процент совпадения
# ---------------------------------------------------------------------------


def ast_tokens(ast: Canon) -> list[str]:
    kind = ast[0]
    if kind in {"num", "sym"}:
        return [f"{kind}:{ast[1]}"]
    if kind == "add":
        out = ["("]
        for i, term in enumerate(ast[1]):
            if i:
                out.append("+")
            out.extend(ast_tokens(term))
        out.append(")")
        return out
    if kind == "mul":
        out = ["("]
        for i, term in enumerate(ast[1]):
            if i:
                out.append("*")
            out.extend(ast_tokens(term))
        out.append(")")
        return out
    if kind == "pow":
        return ["pow(", *ast_tokens(ast[1]), "^", *ast_tokens(ast[2]), ")"]
    if kind == "func":
        out = [f"func:{ast[1]}("]
        for arg in ast[2]:
            out.extend(ast_tokens(arg))
        out.append(")")
        return out
    if kind == "abs":
        return ["abs(", *ast_tokens(ast[1]), ")"]
    if kind == "sub":
        return ["sub(", *ast_tokens(ast[1]), ",", *ast_tokens(ast[2]), ")"]
    return [repr(ast)]


@dataclass
class Comparison:
    percent: int = 0
    exact: bool = False
    matched_index: int | None = None
    student_ast: Canon | None = None

    @property
    def matched(self) -> bool:
        return self.exact


def compare(student: Row, answers: list[Row], ignore_subscripts: bool = True) -> Comparison:
    """Сравнивает ответ со всеми допустимыми вариантами эталона.

    100% ставится только при точном (с точностью до перестановки множителей)
    совпадении.  Для близких, но неверных формул процент ограничен 99.
    """
    student_ast = canonical(student, ignore_subscripts)
    if student_ast is None:
        return Comparison(0, False, None, None)

    best = 0
    best_index = None
    for index, answer in enumerate(answers):
        answer_ast = canonical(answer, ignore_subscripts)
        if answer_ast is None:
            continue
        if answer_ast == student_ast:
            return Comparison(100, True, index, student_ast)
        ratio = SequenceMatcher(None, ast_tokens(answer_ast), ast_tokens(student_ast)).ratio()
        percent = min(99, max(0, round(ratio * 100)))
        if percent > best:
            best = percent
            best_index = index
    return Comparison(best, False, best_index, student_ast)


def percent(student: Row, answers: list[Row], ignore_subscripts: bool = True) -> int:
    return compare(student, answers, ignore_subscripts).percent


def is_correct(student: Row, answers: list[Row], ignore_subscripts: bool = True) -> bool:
    return compare(student, answers, ignore_subscripts).exact
