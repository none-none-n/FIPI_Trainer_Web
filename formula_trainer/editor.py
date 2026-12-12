"""Редактор формулы с вертикальными дробями и слотами."""

from __future__ import annotations

import copy

from PyQt6.QtCore import QPointF, QRectF, QSize, Qt, QTimer, pyqtSignal
from PyQt6.QtGui import QColor, QPainter, QPen
from PyQt6.QtWidgets import QWidget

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
    clone,
    has_empty_slots,
)
from .render import LBox, MathRenderer, Slot


CYR_TO_LAT = {
    "а": "a", "в": "v", "е": "e", "к": "k", "м": "m", "н": "n",
    "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x",
}


class FormulaEditor(QWidget):
    changed = pyqtSignal()
    submit_requested = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.renderer = MathRenderer(color="#10203B", accent="#2F6BFF")
        self.lhs: Row = Row([])
        self.rhs: Row = Row([])
        self.active_row: Row = self.rhs
        self._undo: list[Row] = []
        self._slots: list[tuple[Slot, QRectF, float]] = []
        self._text_size = 36.0
        self._caret_on = True
        self._blink = QTimer(self)
        self._blink.setInterval(530)
        self._blink.timeout.connect(self._blink_slot)
        self.setFocusPolicy(Qt.FocusPolicy.StrongFocus)
        self.setMinimumHeight(150)
        self.setSizePolicy(self.sizePolicy().horizontalPolicy(), self.sizePolicy().verticalPolicy())

    # ------------------------------------------------------------------
    # данные
    # ------------------------------------------------------------------
    def set_equation(self, lhs: Row, rhs: Row | None = None) -> None:
        self.lhs = clone(lhs)
        self.rhs = rhs if rhs is not None else Row([])
        self.active_row = self.rhs
        self._undo.clear()
        self.update()
        self.changed.emit()

    def rhs_row(self) -> Row:
        return self.rhs

    def is_empty(self) -> bool:
        return not self.rhs.items

    def is_complete(self) -> bool:
        return bool(self.rhs.items) and not has_empty_slots(self.rhs)

    def clear(self) -> None:
        if not self.rhs.items:
            return
        self._push_undo()
        self.rhs.items.clear()
        self.active_row = self.rhs
        self._after_change()

    def undo(self) -> None:
        if not self._undo:
            return
        self.rhs = self._undo.pop()
        self.active_row = self.rhs
        self._after_change()

    def _push_undo(self) -> None:
        self._undo.append(copy.deepcopy(self.rhs))
        if len(self._undo) > 80:
            self._undo.pop(0)

    def _after_change(self) -> None:
        self._caret_on = True
        self._blink.start()
        self.update()
        self.changed.emit()

    # ------------------------------------------------------------------
    # вставка
    # ------------------------------------------------------------------
    def insert_node(self, node: Node) -> None:
        self._push_undo()
        self.active_row.items.append(clone(node))
        self._after_change()

    def insert_atom(self, text: str, kind: str = "num") -> None:
        self.insert_node(Atom(text, kind))

    def insert_operator(self, text: str) -> None:
        self.insert_node(Atom(text, "op"))

    def insert_symbol(self, name: str) -> None:
        self.insert_node(Sym(name))

    def insert_func(self, name: str) -> None:
        self._push_undo()
        func = Func(name, Row([]))
        self.active_row.items.append(func)
        self.active_row = func.arg
        self._after_change()

    def insert_fraction(self) -> None:
        self._push_undo()
        if self.active_row.items:
            old = self.active_row.items
            frac = Frac(Row(old), Row([]))
            self.active_row.items = [frac]
            self.active_row = frac.den
        else:
            frac = Frac(Row([]), Row([]))
            self.active_row.items.append(frac)
            self.active_row = frac.num
        self._after_change()

    def insert_sqrt(self) -> None:
        self._push_undo()
        node = Sqrt(Row([]))
        self.active_row.items.append(node)
        self.active_row = node.body
        self._after_change()

    def insert_paren(self) -> None:
        self._push_undo()
        node = Paren(Row([]))
        self.active_row.items.append(node)
        self.active_row = node.body
        self._after_change()

    def insert_abs(self) -> None:
        self._push_undo()
        node = Abs(Row([]))
        self.active_row.items.append(node)
        self.active_row = node.body
        self._after_change()

    def insert_power(self) -> None:
        self._push_undo()
        if self.active_row.items:
            last = self.active_row.items.pop()
            node = Pow(Row([last]), Row([]))
            self.active_row.items.append(node)
            self.active_row = node.sup
        else:
            node = Pow(Row([]), Row([]))
            self.active_row.items.append(node)
            self.active_row = node.base
        self._after_change()

    def insert_sub(self) -> None:
        self._push_undo()
        if self.active_row.items:
            last = self.active_row.items.pop()
            node = Sub(Row([last]), Row([]))
            self.active_row.items.append(node)
            self.active_row = node.sub
        else:
            node = Sub(Row([]), Row([]))
            self.active_row.items.append(node)
            self.active_row = node.base
        self._after_change()

    def backspace(self) -> None:
        if not self.active_row.items:
            return
        self._push_undo()
        self.active_row.items.pop()
        self._after_change()

    # ------------------------------------------------------------------
    # навигация по слотам
    # ------------------------------------------------------------------
    def cycle_slot(self, direction: int) -> None:
        # Пересчитываем геометрию здесь же: между кликами кнопок paintEvent
        # может ещё не успеть обновить список слотов.
        self._layout()
        rows: list[Row] = []
        for entry in self._slots:
            row = entry[0].row
            if row not in rows:
                rows.append(row)
        if not rows:
            self.active_row = self.rhs
            self.update()
            return
        try:
            index = next(i for i, row in enumerate(rows) if row is self.active_row)
        except StopIteration:
            index = len(rows) - 1
        index = (index + direction) % len(rows)
        self.active_row = rows[index]
        self._caret_on = True
        self._blink.start()
        self.update()

    def _ensure_slots(self) -> None:
        if not self._slots:
            self._layout()
            self.update()

    def _find_slot_at(self, pos: QPointF) -> Slot | None:
        hits = []
        for slot, rect, baseline in self._slots:
            if rect.contains(pos):
                area = max(1.0, rect.width() * rect.height())
                hits.append((slot.depth, -area, slot))
        if not hits:
            return None
        hits.sort(key=lambda item: (item[0], item[1]), reverse=True)
        return hits[0][2]

    # ------------------------------------------------------------------
    # геометрия
    # ------------------------------------------------------------------
    def _layout(self) -> tuple[MathRenderer, LBox, LBox, LBox, float, float, float, float]:
        pad = 18.0
        accent = 8.0
        avail_w = max(120.0, self.width() - 2 * pad - accent)
        avail_h = max(80.0, self.height() - 2 * pad)
        size = 38.0
        lhs = eq = rhs = None
        while size >= 13:
            lhs = self.renderer.layout_row(self.lhs, size)
            eq = self.renderer.layout_row(Row([Atom("=", "op")]), size)
            rhs = self.renderer.layout_row(self.rhs, size)
            total_w = lhs.w + size * 0.45 + eq.w + size * 0.45 + rhs.w
            total_h = max(lhs.h, eq.h, rhs.h)
            if total_w <= avail_w and total_h <= avail_h:
                break
            size -= 1.5
        assert lhs is not None and eq is not None and rhs is not None
        gap = size * 0.45
        total_w = lhs.w + gap + eq.w + gap + rhs.w
        asc = max(lhs.asc, eq.asc, rhs.asc)
        desc = max(lhs.desc, eq.desc, rhs.desc)
        total_h = asc + desc
        x = (self.width() - total_w) / 2
        x = max(pad + accent, x)
        base = (self.height() - total_h) / 2 + asc
        lhs_x = x
        eq_x = lhs_x + lhs.w + gap
        rhs_x = eq_x + eq.w + gap
        self._text_size = size
        self._slots = []
        for slot in rhs.slots:
            rect = slot.rect.translated(rhs_x, base)
            self._slots.append((slot, rect, base + slot.baseline))
        if not any(slot.row is self.active_row for slot, _, _ in self._slots):
            self.active_row = self.rhs
        return self.renderer, lhs, eq, rhs, lhs_x, eq_x, rhs_x, base

    def paintEvent(self, event) -> None:  # noqa: N802
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        p.setRenderHint(QPainter.RenderHint.TextAntialiasing, True)

        # карточка
        rect = QRectF(0.5, 0.5, self.width() - 1, self.height() - 1)
        p.setPen(QPen(QColor("#D7E3F8"), 1.2))
        p.setBrush(QColor("#FFFFFF"))
        p.drawRoundedRect(rect, 16, 16)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#2F6BFF"))
        p.drawRoundedRect(QRectF(0, 20, 5, max(20, self.height() - 40)), 2.5, 2.5)

        renderer, lhs, eq, rhs, lhs_x, eq_x, rhs_x, base = self._layout()
        lhs.draw(p, lhs_x, base)
        eq.draw(p, eq_x, base)
        rhs.draw(p, rhs_x, base)

        # пустые слоты
        active_slot = None
        for slot, abs_rect, abs_base in self._slots:
            if slot.row is self.active_row:
                active_slot = (slot, abs_rect, abs_base)
            if slot.empty:
                is_active = slot.row is self.active_row
                pen = QPen(QColor("#2F6BFF") if is_active else QColor("#A9C0E8"), 2.0 if is_active else 1.3)
                pen.setStyle(Qt.PenStyle.DashLine)
                p.setPen(pen)
                p.setBrush(QColor("#EAF2FF") if is_active else QColor("#F8FBFF"))
                p.drawRoundedRect(abs_rect.adjusted(0.5, 0.5, -0.5, -0.5), 5, 5)

        if active_slot is not None and self.hasFocus():
            slot, abs_rect, abs_base = active_slot
            size = self._text_size
            y_under = abs_base + size * 0.30
            p.setPen(QPen(QColor(47, 107, 255, 90), 2.0))
            p.drawLine(QPointF(abs_rect.left(), y_under), QPointF(abs_rect.right(), y_under))
            if self._caret_on:
                if slot.empty:
                    cx = abs_rect.left() + 7
                    top = abs_base - size * 0.52
                    bottom = abs_base + size * 0.28
                else:
                    cx = abs_rect.right() + 2
                    top = abs_base - size * 0.72
                    bottom = abs_base + size * 0.24
                p.setPen(QPen(QColor("#2F6BFF"), max(2.0, size * 0.055)))
                p.drawLine(QPointF(cx, top), QPointF(cx, bottom))

    # ------------------------------------------------------------------
    # мышь/клавиатура
    # ------------------------------------------------------------------
    def mousePressEvent(self, event) -> None:  # noqa: N802
        self.setFocus(Qt.FocusReason.MouseFocusReason)
        self._ensure_slots()
        slot = self._find_slot_at(event.position())
        if slot is not None:
            self.active_row = slot.row
            self._caret_on = True
            self._blink.start()
            self.update()
        super().mousePressEvent(event)

    def focusInEvent(self, event) -> None:  # noqa: N802
        self._blink.start()
        self._caret_on = True
        self.update()
        super().focusInEvent(event)

    def focusOutEvent(self, event) -> None:  # noqa: N802
        self._blink.stop()
        self.update()
        super().focusOutEvent(event)

    def _blink_slot(self) -> None:
        self._caret_on = not self._caret_on
        self.update()

    def keyPressEvent(self, event) -> None:  # noqa: N802
        key = event.key()
        mods = event.modifiers()
        if key == Qt.Key.Key_Backspace:
            self.backspace()
            return
        if key in {Qt.Key.Key_Delete}:
            self.clear()
            return
        if key in {Qt.Key.Key_Left, Qt.Key.Key_Up}:
            self.cycle_slot(-1)
            return
        if key in {Qt.Key.Key_Right, Qt.Key.Key_Down, Qt.Key.Key_Tab}:
            if key == Qt.Key.Key_Tab and mods & Qt.KeyboardModifier.ShiftModifier:
                self.cycle_slot(-1)
            else:
                self.cycle_slot(1)
            return
        if key in {Qt.Key.Key_Return, Qt.Key.Key_Enter}:
            self.submit_requested.emit()
            return
        if key == Qt.Key.Key_Z and mods & Qt.KeyboardModifier.ControlModifier:
            self.undo()
            return

        text = event.text()
        if not text:
            return
        self.type_text(text)
        event.accept()

    def type_text(self, text: str) -> None:
        if not text:
            return
        if text in CYR_TO_LAT:
            text = CYR_TO_LAT[text]
        for ch in text:
            if ch.isdigit():
                self.insert_atom(ch, "num")
            elif ch in {",", "."}:
                self.insert_atom(ch, "num")
            elif ch in {"+", "−", "-", "±", "·", "×", "*", "%"}:
                self.insert_operator({"*": "·", "-": "−", "×": "·"}.get(ch, ch))
            elif ch == "/":
                self.insert_fraction()
            elif ch == "^":
                self.insert_power()
            elif ch == "_":
                self.insert_sub()
            elif ch == "(":
                self.insert_paren()
            elif ch == "|":
                self.insert_abs()
            elif ch == "√":
                self.insert_sqrt()
            elif ch.isalpha() and ch != "=":
                self.insert_symbol(ch)

    def sizeHint(self) -> QSize:  # noqa: N802
        return QSize(920, 190)
