"""Экранная математическая клавиатура и панель переменных."""

from __future__ import annotations

from PyQt6.QtCore import QPoint, QRect, QSize, Qt, pyqtSignal
from PyQt6.QtGui import QColor, QPainter, QPen
from PyQt6.QtWidgets import (
    QAbstractButton,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QLayout,
    QLayoutItem,
    QPushButton,
    QScrollArea,
    QSizePolicy,
    QVBoxLayout,
    QWidget,
    QWidgetItem,
)

from . import theme
from .expr import Atom, Node, Row, row_text
from .render import MathRenderer


# ---------------------------------------------------------------------------
# Потоковая раскладка для чипов переменных
# ---------------------------------------------------------------------------


class FlowLayout(QLayout):
    def __init__(self, parent=None, margin: int = 0, h_spacing: int = 7, v_spacing: int = 7):
        super().__init__(parent)
        self._items: list[QLayoutItem] = []
        self._h = h_spacing
        self._v = v_spacing
        self.setContentsMargins(margin, margin, margin, margin)

    def addItem(self, item: QLayoutItem) -> None:  # noqa: N802
        self._items.append(item)

    def count(self) -> int:
        return len(self._items)

    def itemAt(self, index: int) -> QLayoutItem | None:  # noqa: N802
        if 0 <= index < len(self._items):
            return self._items[index]
        return None

    def takeAt(self, index: int) -> QLayoutItem | None:  # noqa: N802
        if 0 <= index < len(self._items):
            return self._items.pop(index)
        return None

    def expandingDirections(self):  # noqa: N802
        return Qt.Orientation(0)

    def hasHeightForWidth(self) -> bool:  # noqa: N802
        return True

    def heightForWidth(self, width: int) -> int:  # noqa: N802
        return self._do_layout(QRect(0, 0, width, 0), True)

    def setGeometry(self, rect: QRect) -> None:  # noqa: N802
        super().setGeometry(rect)
        self._do_layout(rect, False)

    def sizeHint(self) -> QSize:  # noqa: N802
        return self.minimumSize()

    def minimumSize(self) -> QSize:  # noqa: N802
        size = QSize()
        for item in self._items:
            size = size.expandedTo(item.minimumSize())
        margins = self.contentsMargins()
        size += QSize(margins.left() + margins.right(), margins.top() + margins.bottom())
        return size

    def _do_layout(self, rect: QRect, test_only: bool) -> int:
        margins = self.contentsMargins()
        effective = rect.adjusted(margins.left(), margins.top(), -margins.right(), -margins.bottom())
        x = effective.x()
        y = effective.y()
        line_height = 0
        for item in self._items:
            widget = item.widget()
            if widget is not None and widget.isHidden():
                continue
            hint = item.sizeHint()
            next_x = x + hint.width() + self._h
            if next_x - self._h > effective.right() + 1 and line_height > 0:
                x = effective.x()
                y = y + line_height + self._v
                next_x = x + hint.width() + self._h
                line_height = 0
            if not test_only:
                item.setGeometry(QRect(QPoint(x, y), hint))
            x = next_x
            line_height = max(line_height, hint.height())
        return y + line_height - rect.y() + margins.bottom()


# ---------------------------------------------------------------------------
# Чип переменной
# ---------------------------------------------------------------------------


class MathChip(QAbstractButton):
    def __init__(self, node: Node, parent=None):
        super().__init__(parent)
        self.node = node
        self.renderer = MathRenderer(color=theme.TEXT, accent=theme.PRIMARY)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setToolTip(row_text(Row([node])))
        self.setAttribute(Qt.WidgetAttribute.WA_Hover, True)
        self._hover = False

    def sizeHint(self) -> QSize:  # noqa: N802
        box = self.renderer.layout_row(Row([self.node]), 21)
        return QSize(int(box.w) + 26, 42)

    def enterEvent(self, event) -> None:  # noqa: N802
        self._hover = True
        self.update()
        super().enterEvent(event)

    def leaveEvent(self, event) -> None:  # noqa: N802
        self._hover = False
        self.update()
        super().leaveEvent(event)

    def paintEvent(self, event) -> None:  # noqa: N802
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        p.setRenderHint(QPainter.RenderHint.TextAntialiasing, True)
        r = self.rect().adjusted(1, 1, -1, -1)
        if self.isDown():
            bg, border = QColor("#DCE8FF"), QColor("#9DBDff")
        elif self._hover:
            bg, border = QColor(theme.PRIMARY_SOFT), QColor("#BFD4FF")
        else:
            bg, border = QColor(theme.SURFACE), QColor(theme.BORDER)
        p.setPen(QPen(border, 1.2))
        p.setBrush(bg)
        p.drawRoundedRect(r, 9, 9)
        box = self.renderer.layout_row(Row([self.node]), 21)
        x = (self.width() - box.w) / 2
        base = (self.height() - box.h) / 2 + box.asc
        box.draw(p, x, base)


class SymbolPalette(QWidget):
    symbol_clicked = pyqtSignal(object)

    def __init__(self, parent=None):
        super().__init__(parent)
        self._layout = FlowLayout(self, margin=2)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Minimum)
        self._empty = QLabel("Для этой формулы переменные не нужны", self)
        self._empty.setObjectName("Muted")
        self._empty.hide()

    def set_symbols(self, symbols: list[Node]) -> None:
        while self._layout.count():
            item = self._layout.takeAt(0)
            if item and item.widget():
                item.widget().deleteLater()
        for node in symbols:
            chip = MathChip(node, self)
            chip.clicked.connect(lambda checked=False, n=node: self.symbol_clicked.emit(n))
            self._layout.addWidget(chip)
        if not symbols:
            self._layout.addWidget(self._empty)
            self._empty.show()
        else:
            self._empty.hide()
        self.updateGeometry()


# ---------------------------------------------------------------------------
# Клавиатура
# ---------------------------------------------------------------------------


class MathKeyboard(QWidget):
    text_key = pyqtSignal(str)
    action = pyqtSignal(str)
    symbol_clicked = pyqtSignal(object)

    def __init__(self, parent=None):
        super().__init__(parent)
        self._build()

    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(8)

        body = QHBoxLayout()
        body.setSpacing(14)
        root.addLayout(body)

        # --- левая часть: только функции (подсказки величин не показываем) ---
        left = QVBoxLayout()
        left.setSpacing(6)
        # Список величин формулы по требованию убран из интерфейса.
        self.palette = SymbolPalette()
        self.palette.hide()

        func_label = QLabel("Функции и константы")
        func_label.setObjectName("Muted")
        left.addWidget(func_label)

        fgrid = QGridLayout()
        fgrid.setSpacing(6)
        funcs = [
            ("sin", "func:sin", "KeyAccent"),
            ("cos", "func:cos", "KeyAccent"),
            ("tan", "func:tan", "KeyAccent"),
            ("ln", "func:ln", "KeyAccent"),
            ("log", "func:log", "KeyAccent"),
            ("const", "const", "KeyMuted"),
            ("…", "ellipsis", "KeyMuted"),
            ("±", "pm", "KeyMuted"),
            ("%", "percent", "KeyMuted"),
        ]
        for index, (text, cmd, style) in enumerate(funcs):
            btn = self._button(text, style)
            btn.clicked.connect(lambda checked=False, c=cmd: self._emit_cmd(c))
            fgrid.addWidget(btn, index // 5, index % 5)
        left.addLayout(fgrid)
        left.addStretch(1)
        body.addLayout(left, 5)

        # --- правая часть: цифры и операции ---
        right = QVBoxLayout()
        right.setSpacing(6)
        ktitle = QLabel("Клавиатура")
        ktitle.setObjectName("Muted")
        right.addWidget(ktitle)
        grid = QGridLayout()
        grid.setSpacing(6)
        rows = [
            [("x²", "power", "KeyAccent"), ("xₙ", "sub", "KeyAccent"), ("√", "sqrt", "KeyAccent"),
             ("a/b", "fraction", "KeyPrimary"), ("|a|", "abs", "KeyAccent"), ("⌫", "backspace", "KeyMuted")],
            [("7", "text:7", "Key"), ("8", "text:8", "Key"), ("9", "text:9", "Key"),
             ("÷", "fraction", "KeyAccent"), ("(", "paren", "KeyAccent"), ("C", "clear", "KeyMuted")],
            [("4", "text:4", "Key"), ("5", "text:5", "Key"), ("6", "text:6", "Key"),
             ("×", "text:×", "KeyAccent"), (")", "right", "KeyMuted"), ("←", "left", "KeyMuted")],
            [("1", "text:1", "Key"), ("2", "text:2", "Key"), ("3", "text:3", "Key"),
             ("−", "text:−", "KeyAccent"), ("π", "text:π", "KeyAccent"), ("→", "right", "KeyMuted")],
            [("0", "text:0", "Key"), (",", "text:,", "Key"), (".", "text:.", "Key"),
             ("+", "text:+", "KeyAccent"), ("sin", "func:sin", "KeyMuted"), ("↶", "undo", "KeyMuted")],
        ]
        for r, row in enumerate(rows):
            for c, (text, cmd, style) in enumerate(row):
                btn = self._button(text, style)
                btn.clicked.connect(lambda checked=False, cmd=cmd: self._emit_cmd(cmd))
                grid.addWidget(btn, r, c)
        right.addLayout(grid)
        right.addStretch(1)
        body.addLayout(right, 4)

        hint = QLabel("Дроби, корни и степени вводятся кнопками. Стрелки ← → переключают числитель, знаменатель и другие места формулы.")
        hint.setObjectName("Muted")
        hint.setWordWrap(True)
        root.addWidget(hint)

    def _button(self, text: str, style: str) -> QPushButton:
        btn = QPushButton(text)
        btn.setObjectName(style)
        btn.setCursor(Qt.CursorShape.PointingHandCursor)
        btn.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)
        return btn

    def _emit_cmd(self, cmd: str) -> None:
        if cmd.startswith("text:"):
            self.text_key.emit(cmd[5:])
        elif cmd.startswith("func:"):
            self.action.emit(cmd)
        else:
            self.action.emit(cmd)

    def set_symbols(self, symbols: list[Node]) -> None:
        self.palette.set_symbols(symbols)
