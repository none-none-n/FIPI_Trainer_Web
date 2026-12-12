"""Отрисовка математических выражений средствами QPainter.

Дроби рисуются вертикально, корни — с «крышей», степени и индексы —
уменьшенным шрифтом.  Компонент не зависит от тренажёра: его можно
использовать в любом приложении на PyQt6.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import math
from typing import Callable

from PyQt6.QtCore import QPointF, QRectF, Qt
from PyQt6.QtGui import QColor, QFont, QFontMetricsF, QPainter, QPainterPath, QPen
from PyQt6.QtWidgets import QWidget

from .expr import Abs, Atom, Frac, Func, Node, Paren, Pow, Row, Sqrt, Sub, Sym


@dataclass
class Slot:
    row: Row
    rect: QRectF
    baseline: float
    depth: int
    empty: bool = False


@dataclass
class LBox:
    w: float
    asc: float
    desc: float
    draw: Callable[[QPainter, float, float], None]
    slots: list[Slot] = field(default_factory=list)

    @property
    def h(self) -> float:
        return self.asc + self.desc


def shift_slots(slots: list[Slot], dx: float, dy: float) -> list[Slot]:
    return [
        Slot(s.row, s.rect.translated(dx, dy), s.baseline + dy, s.depth, s.empty)
        for s in slots
    ]


class MathRenderer:
    def __init__(
        self,
        color: QColor | str = "#10203B",
        family: str = "Cambria Math",
        accent: QColor | str = "#2F6BFF",
    ):
        self.color = QColor(color)
        self.accent = QColor(accent)
        self.family = family
        self._fonts: dict[tuple[float, bool, bool], QFont] = {}
        self._metrics: dict[tuple[float, bool, bool], QFontMetricsF] = {}

    def font(self, size: float, italic: bool = False, bold: bool = False) -> QFont:
        key = (round(size, 2), italic, bold)
        if key not in self._fonts:
            f = QFont(self.family)
            f.setPixelSize(max(9, int(round(size))))
            f.setItalic(italic)
            f.setBold(bold)
            f.setStyleStrategy(QFont.StyleStrategy.PreferAntialias)
            self._fonts[key] = f
            self._metrics[key] = QFontMetricsF(f)
        return self._fonts[key]

    def metrics(self, size: float, italic: bool = False, bold: bool = False) -> QFontMetricsF:
        self.font(size, italic, bold)
        return self._metrics[(round(size, 2), italic, bold)]

    # ------------------------------------------------------------------
    # Публичный API
    # ------------------------------------------------------------------
    def layout_row(self, row: Row, size: float, depth: int = 0) -> LBox:
        return self._layout_row(row, size, depth)

    # ------------------------------------------------------------------
    # Строка и узлы
    # ------------------------------------------------------------------
    def _layout_row(self, row: Row, size: float, depth: int) -> LBox:
        if not row.items:
            ph_w = max(26.0, size * 0.72)
            ph_asc = size * 0.62
            ph_desc = size * 0.24
            return LBox(
                ph_w, ph_asc, ph_desc,
                lambda p, x, y: None,
                [Slot(row, QRectF(0, -ph_asc, ph_w, ph_asc + ph_desc), 0.0, depth, True)],
            )

        boxes: list[LBox] = []
        positions: list[float] = []
        x = 0.0
        for item in row.items:
            box = self._layout_node(item, size, depth + 1)
            boxes.append(box)
            positions.append(x)
            x += box.w
        width = max(x, 1.0)
        asc = max((b.asc for b in boxes), default=size * 0.7)
        desc = max((b.desc for b in boxes), default=size * 0.25)

        slots: list[Slot] = []
        for box, pos in zip(boxes, positions):
            slots.extend(shift_slots(box.slots, pos, 0.0))
        slots.append(Slot(row, QRectF(0, -asc, width, asc + desc), 0.0, depth, False))

        def draw(p: QPainter, x0: float, base: float) -> None:
            for box, pos in zip(boxes, positions):
                box.draw(p, x0 + pos, base)

        return LBox(width, asc, desc, draw, slots)

    def _layout_node(self, item: Node, size: float, depth: int) -> LBox:
        if isinstance(item, Atom):
            return self._layout_atom(item, size)
        if isinstance(item, Sym):
            return self._layout_sym(item, size)
        if isinstance(item, Frac):
            return self._layout_frac(item, size, depth)
        if isinstance(item, Sqrt):
            return self._layout_sqrt(item, size, depth)
        if isinstance(item, Pow):
            return self._layout_pow(item, size, depth)
        if isinstance(item, Sub):
            return self._layout_sub(item, size, depth)
        if isinstance(item, Paren):
            body = self._layout_row(item.body, size, depth + 1)
            return self._wrap_parens(body, size, depth)
        if isinstance(item, Abs):
            body = self._layout_row(item.body, size, depth + 1)
            return self._wrap_abs(body, size)
        if isinstance(item, Func):
            return self._layout_func(item, size, depth)
        # на всякий случай
        return self._layout_atom(Atom("?", "text"), size)

    def _layout_atom(self, item: Atom, size: float) -> LBox:
        italic = False
        draw_size = size
        if item.kind == "const":
            draw_size = size * 0.94
        elif item.kind == "ellipsis":
            draw_size = size
        font = self.font(draw_size, italic)
        met = self.metrics(draw_size, italic)
        text = item.text
        if text == "-":
            text = "−"
        width = max(met.horizontalAdvance(text), 1.0)
        asc = met.ascent()
        desc = met.descent()
        color = self.color

        def draw(p: QPainter, x: float, base: float) -> None:
            p.setFont(font)
            p.setPen(color)
            p.drawText(QPointF(x, base), text)

        return LBox(width, asc, desc, draw)

    def _layout_sym(self, sym: Sym, size: float) -> LBox:
        base_font = self.font(size, italic=True)
        base_met = self.metrics(size, italic=True)
        base_w = max(base_met.horizontalAdvance(sym.name), 1.0)
        base_asc = base_met.ascent()
        base_desc = base_met.descent()

        sub_font = None
        sub_w = 0.0
        sub_asc = 0.0
        sub_desc = 0.0
        sub_size = size * 0.60
        if sym.sub:
            # кириллические/цифровые индексы — прямым шрифтом, латинские — курсивом
            sub_italic = not any("А" <= ch <= "я" or ch == "ё" or ch == "Ё" for ch in sym.sub) and not any(ch.isdigit() for ch in sym.sub)
            sub_font = self.font(sub_size, italic=sub_italic)
            sub_met = self.metrics(sub_size, italic=sub_italic)
            sub_w = sub_met.horizontalAdvance(sym.sub)
            sub_asc = sub_met.ascent()
            sub_desc = sub_met.descent()

        prime_font = self.font(size * 0.58, italic=False)
        prime_met = self.metrics(size * 0.58, italic=False)
        prime_w = prime_met.horizontalAdvance("′") * sym.prime
        star_w = prime_met.horizontalAdvance("*") if sym.star else 0.0

        width = base_w + sub_w + prime_w + star_w
        asc = base_asc
        desc = base_desc
        sub_base = 0.18 * size
        if sub_font is not None:
            asc = max(asc, sub_asc - sub_base)
            desc = max(desc, sub_desc + sub_base)
        if sym.vector:
            asc = max(asc, base_asc + 0.14 * size)
        if sym.bar:
            asc = max(asc, base_asc + 0.08 * size)
        if sym.prime:
            asc = max(asc, size * 0.72)
        if sym.star:
            asc = max(asc, size * 0.72)

        color = self.color
        accent = self.accent

        def draw(p: QPainter, x: float, base: float) -> None:
            p.setFont(base_font)
            p.setPen(color)
            p.drawText(QPointF(x, base), sym.name)
            if sub_font is not None:
                p.setFont(sub_font)
                p.drawText(QPointF(x + base_w, base + sub_base), sym.sub)
            carry = x + base_w + sub_w
            if sym.prime:
                p.setFont(prime_font)
                p.drawText(QPointF(carry, base - 0.52 * size), "′" * sym.prime)
                carry += prime_w
            if sym.star:
                p.setFont(prime_font)
                p.drawText(QPointF(carry, base - 0.52 * size), "*")
            if sym.vector:
                y = base - base_asc - 0.035 * size
                pen = QPen(accent, max(1.3, size * 0.036))
                pen.setCapStyle(Qt.PenCapStyle.RoundCap)
                p.setPen(pen)
                p.drawLine(QPointF(x + 1, y), QPointF(x + base_w - 2, y))
                p.drawLine(QPointF(x + base_w - 2, y), QPointF(x + base_w - 0.18 * size, y - 0.09 * size))
                p.drawLine(QPointF(x + base_w - 2, y), QPointF(x + base_w - 0.18 * size, y + 0.09 * size))
            if sym.bar:
                y = base - base_asc + 0.02 * size
                pen = QPen(color, max(1.2, size * 0.03))
                p.setPen(pen)
                p.drawLine(QPointF(x + 1, y), QPointF(x + base_w - 1, y))

        return LBox(width, asc, desc, draw)

    def _layout_frac(self, frac: Frac, size: float, depth: int) -> LBox:
        num = self._layout_row(frac.num, size, depth + 1)
        den = self._layout_row(frac.den, size, depth + 1)
        pad_x = max(3.0, size * 0.16)
        pad_y = max(2.0, size * 0.12)
        line = max(1.4, size * 0.045)
        axis = size * 0.22
        bar_y = -axis
        num_base = bar_y - pad_y - line / 2 - num.desc
        den_base = bar_y + pad_y + line / 2 + den.asc
        width = max(num.w, den.w) + 2 * pad_x
        asc = axis + pad_y + line / 2 + num.asc + num.desc
        desc = -axis + pad_y + line / 2 + den.asc + den.desc
        num_x = (width - num.w) / 2
        den_x = (width - den.w) / 2
        slots = shift_slots(num.slots, num_x, num_base) + shift_slots(den.slots, den_x, den_base)
        color = self.color

        def draw(p: QPainter, x: float, base: float) -> None:
            num.draw(p, x + num_x, base + num_base)
            den.draw(p, x + den_x, base + den_base)
            pen = QPen(color, line)
            pen.setCapStyle(Qt.PenCapStyle.RoundCap)
            p.setPen(pen)
            p.drawLine(QPointF(x + 1, base + bar_y), QPointF(x + width - 1, base + bar_y))

        return LBox(width, asc, desc, draw, slots)

    def _layout_sqrt(self, sqrt: Sqrt, size: float, depth: int) -> LBox:
        body = self._layout_row(sqrt.body, size, depth + 1)
        gap = max(2.0, size * 0.11)
        tail = size * 0.15
        radical_w = max(12.0, size * 0.52)
        over_y = -body.asc - gap
        width = body.w + radical_w + 2
        body_x = radical_w + 2
        asc = body.asc + gap
        desc = max(body.desc, tail)
        color = self.color
        pen_w = max(1.6, size * 0.05)

        def draw(p: QPainter, x: float, base: float) -> None:
            pen = QPen(color, pen_w)
            pen.setCapStyle(Qt.PenCapStyle.RoundCap)
            pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
            p.setPen(pen)
            path = QPainterPath()
            path.moveTo(x, base - 0.16 * size)
            path.lineTo(x + 0.20 * radical_w, base + 0.03 * size)
            path.lineTo(x + 0.46 * radical_w, base + over_y + 0.02 * size)
            path.lineTo(x + 0.64 * radical_w, base + over_y)
            path.lineTo(x + width, base + over_y)
            p.drawPath(path)
            body.draw(p, x + body_x, base)

        slots = shift_slots(body.slots, body_x, 0.0)
        return LBox(width, asc, desc, draw, slots)

    def _layout_pow(self, pow_node: Pow, size: float, depth: int) -> LBox:
        sup = self._layout_row(pow_node.sup, size * 0.60, depth + 1)
        if len(pow_node.base.items) == 1 and isinstance(pow_node.base.items[0], Func):
            return self._layout_func(pow_node.base.items[0], size, depth, power=sup)
        base = self._layout_row(pow_node.base, size, depth + 1)
        raise_ = size * 0.42
        overlap = min(base.w * 0.10, sup.w * 0.25)
        sup_x = base.w - overlap
        width = max(base.w, sup_x + sup.w)
        asc = max(base.asc, raise_ + sup.asc)
        desc = max(base.desc, sup.desc - raise_)
        slots = shift_slots(base.slots, 0.0, 0.0) + shift_slots(sup.slots, sup_x, -raise_)

        def draw(p: QPainter, x: float, base_y: float) -> None:
            base.draw(p, x, base_y)
            sup.draw(p, x + sup_x, base_y - raise_)

        return LBox(width, asc, desc, draw, slots)

    def _layout_sub(self, sub_node: Sub, size: float, depth: int) -> LBox:
        base = self._layout_row(sub_node.base, size, depth + 1)
        sub = self._layout_row(sub_node.sub, size * 0.60, depth + 1)
        lower = size * 0.16
        width = base.w + sub.w
        asc = max(base.asc, sub.asc - lower)
        desc = max(base.desc, sub.desc + lower)
        slots = shift_slots(base.slots, 0.0, 0.0) + shift_slots(sub.slots, base.w, lower)

        def draw(p: QPainter, x: float, base_y: float) -> None:
            base.draw(p, x, base_y)
            sub.draw(p, x + base.w, base_y + lower)

        return LBox(width, asc, desc, draw, slots)

    def _wrap_parens(self, body: LBox, size: float, depth: int) -> LBox:
        side = max(7.0, size * 0.25)
        asc = body.asc + size * 0.06
        desc = body.desc + size * 0.06
        width = body.w + 2 * side
        color = self.color
        pen_w = max(1.6, size * 0.05)

        def draw(p: QPainter, x: float, base: float) -> None:
            pen = QPen(color, pen_w)
            pen.setCapStyle(Qt.PenCapStyle.RoundCap)
            p.setPen(pen)
            p.setBrush(Qt.BrushStyle.NoBrush)
            left = QPainterPath()
            left.moveTo(x + side * 0.78, base - asc)
            left.cubicTo(x - side * 0.10, base - asc * 0.55, x - side * 0.10, base + desc * 0.55, x + side * 0.78, base + desc)
            p.drawPath(left)
            right = QPainterPath()
            right.moveTo(x + width - side * 0.78, base - asc)
            right.cubicTo(x + width + side * 0.10, base - asc * 0.55, x + width + side * 0.10, base + desc * 0.55, x + width - side * 0.78, base + desc)
            p.drawPath(right)
            body.draw(p, x + side, base)

        return LBox(width, asc, desc, draw, shift_slots(body.slots, side, 0.0))

    def _wrap_abs(self, body: LBox, size: float) -> LBox:
        pad = max(4.0, size * 0.13)
        asc = body.asc + size * 0.05
        desc = body.desc + size * 0.05
        width = body.w + 2 * pad
        color = self.color
        pen_w = max(1.5, size * 0.045)

        def draw(p: QPainter, x: float, base: float) -> None:
            pen = QPen(color, pen_w)
            pen.setCapStyle(Qt.PenCapStyle.RoundCap)
            p.setPen(pen)
            p.drawLine(QPointF(x + pad * 0.45, base - asc + 1), QPointF(x + pad * 0.45, base + desc - 1))
            p.drawLine(QPointF(x + width - pad * 0.45, base - asc + 1), QPointF(x + width - pad * 0.45, base + desc - 1))
            body.draw(p, x + pad, base)

        return LBox(width, asc, desc, draw, shift_slots(body.slots, pad, 0.0))

    def _layout_func(self, func: Func, size: float, depth: int, power: LBox | None = None) -> LBox:
        name_font = self.font(size, italic=False)
        name_met = self.metrics(size, italic=False)
        name_w = max(name_met.horizontalAdvance(func.name), 1.0)
        name_asc = name_met.ascent()
        name_desc = name_met.descent()

        arg = self._layout_row(func.arg, size, depth + 1)
        need = self._func_arg_needs_parens(func.arg, size)
        arg_side = max(7.0, size * 0.24) if need else 0.0
        arg_box = self._wrap_parens(arg, size, depth) if need else arg
        gap = max(2.0, size * 0.09)

        power_w = 0.0
        power_asc = 0.0
        power_desc = 0.0
        power_raise = 0.0
        power_overlap = 0.0
        if power is not None:
            power_raise = size * 0.42
            power_overlap = min(name_w * 0.10, power.w * 0.25)
            power_w = power.w - power_overlap
            power_asc = power_raise + power.asc
            power_desc = power.desc - power_raise

        width = name_w + power_w + gap + arg_box.w
        asc = max(name_asc, power_asc, arg_box.asc)
        desc = max(name_desc, power_desc, arg_box.desc)
        arg_x = name_w + power_w + gap
        color = self.color

        def draw(p: QPainter, x: float, base: float) -> None:
            p.setFont(name_font)
            p.setPen(color)
            p.drawText(QPointF(x, base), func.name)
            if power is not None:
                power.draw(p, x + name_w - power_overlap, base - power_raise)
            arg_box.draw(p, x + arg_x, base)

        slots = shift_slots(arg_box.slots, arg_x, 0.0)
        if power is not None:
            slots += shift_slots(power.slots, name_w - power_overlap, -power_raise)
        return LBox(width, asc, desc, draw, slots)

    def _func_arg_needs_parens(self, arg: Row, size: float) -> bool:
        if not arg.items:
            return False
        if any(isinstance(it, (Frac, Sqrt, Sub)) for it in arg.items):
            return True
        for it in arg.items:
            if isinstance(it, Atom) and it.kind == "op" and it.text in {"+", "−", "±"}:
                return True
        return len(arg.items) > 3


# ---------------------------------------------------------------------------
# Простое read-only поле для показа готовой формулы
# ---------------------------------------------------------------------------


class MathView(QWidget):
    def __init__(self, parent=None, color: str = "#10203B", family: str = "Cambria Math"):
        super().__init__(parent)
        self._row: Row | None = None
        self.renderer = MathRenderer(color=color, family=family)
        self.setMinimumHeight(70)
        self.setSizePolicy(self.sizePolicy().horizontalPolicy(), self.sizePolicy().verticalPolicy())

    def set_row(self, row: Row | None) -> None:
        self._row = row
        self.update()

    def row(self) -> Row | None:
        return self._row

    def paintEvent(self, event) -> None:  # noqa: N802
        if not self._row or not self._row.items:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.TextAntialiasing, True)
        p.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        avail_w = max(50, self.width() - 16)
        avail_h = max(40, self.height() - 8)
        box = None
        size = 34.0
        while size >= 14:
            box = self.renderer.layout_row(self._row, size)
            if box.w <= avail_w and box.h <= avail_h:
                break
            size -= 1.5
        if box is None:
            return
        x = (self.width() - box.w) / 2
        base = (self.height() - box.h) / 2 + box.asc
        box.draw(p, x, base)
