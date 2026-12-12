"""Главный виджет тренажёра формул.

Может использоваться как самостоятельное окно (см. app.py) или как модуль
другой программы::

    from formula_trainer import FormulaTrainerWidget
    trainer = FormulaTrainerWidget(show_welcome=False, questions=10)
    layout.addWidget(trainer)
"""

from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass
import random

from PyQt6.QtCore import Qt, QTimer, pyqtSignal
from PyQt6.QtGui import QColor
from PyQt6.QtWidgets import (
    QComboBox,
    QDialog,
    QFrame,
    QGraphicsDropShadowEffect,
    QHBoxLayout,
    QLabel,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QScrollArea,
    QSizePolicy,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)

from . import theme
from .compare import Comparison, compare
from .data import Task, load_tasks, pick_tasks, sections
from .editor import FormulaEditor
from .expr import Atom, Frac, Row, Sym, parse_side
from .keyboard import MathKeyboard
from .render import MathView


_UNSET = object()


@dataclass
class Result:
    task: Task
    correct: bool
    manual: bool
    shown_solution: bool
    attempts: int
    percent: int


class SolutionDialog(QDialog):
    def __init__(self, task: Task, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Эталонная формула")
        self.setMinimumSize(720, 300)
        self.setStyleSheet(f"QDialog {{ background: {theme.BG}; }}")
        layout = QVBoxLayout(self)
        layout.setContentsMargins(24, 20, 24, 20)
        layout.setSpacing(10)

        title = QLabel("Эталонная формула")
        title.setObjectName("Title")
        layout.addWidget(title)

        subtitle = QLabel(task.name)
        subtitle.setObjectName("Muted")
        subtitle.setWordWrap(True)
        layout.addWidget(subtitle)

        card = QFrame()
        card.setObjectName("Card")
        card_layout = QVBoxLayout(card)
        card_layout.setContentsMargins(18, 12, 18, 12)
        view = MathView()
        view.setMinimumHeight(150)
        row = Row(deepcopy(task.lhs.items) + [Atom("=", "op")] + deepcopy(task.answers[0].items))
        view.set_row(row)
        card_layout.addWidget(view)
        layout.addWidget(card, 1)

        note = QLabel("Один из допустимых вариантов записи.")
        note.setObjectName("Muted")
        layout.addWidget(note)

        close = QPushButton("Понятно")
        close.setObjectName("Primary")
        close.clicked.connect(self.accept)
        row_layout = QHBoxLayout()
        row_layout.addStretch(1)
        row_layout.addWidget(close)
        layout.addLayout(row_layout)


class FormulaTrainerWidget(QWidget):
    answer_checked = pyqtSignal(dict)
    manual_confirmed = pyqtSignal(dict)
    session_finished = pyqtSignal(dict)

    def __init__(
        self,
        parent=None,
        data_path: str | None = None,
        questions: int = 10,
        section: str | None = None,
        show_welcome: bool = True,
        rng_seed: int | None = None,
    ):
        super().__init__(parent)
        self.setObjectName("Root")
        self.setAttribute(Qt.WidgetAttribute.WA_StyledBackground, True)
        self._rng = random.Random(rng_seed)
        self._data_path = data_path
        self._default_questions = questions
        self._default_section = section
        self._show_welcome = show_welcome
        self._tasks: list[Task] = []
        self._errors: list[tuple[str, str, str]] = []
        self._session: list[Task] = []
        self._index = 0
        self._results: list[Result] = []
        self._section: str | None = section
        self._count = questions
        self._loading = False
        self._solved = False
        self._manual = False
        self._recorded = False
        self._solution_shown = False
        self._attempts = 0
        self._last_percent = 0
        self._last_color = ""
        self._task: Task | None = None

        self._load_data()
        if self._default_section is None and self._tasks:
            available = sections(self._tasks)
            if available:
                self._default_section = available[0]
                self._section = available[0]
        self._build_ui()
        if not show_welcome and self._tasks:
            QTimer.singleShot(0, self.start_session)

    # ------------------------------------------------------------------
    # данные и построение интерфейса
    # ------------------------------------------------------------------
    def _load_data(self) -> None:
        try:
            self._tasks, self._errors = load_tasks(self._data_path, collect_errors=True)
        except Exception as exc:  # noqa: BLE001
            self._tasks = []
            self._errors = [("Загрузка", "", str(exc))]

    def _build_ui(self) -> None:
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        self.stack = QStackedWidget(self)
        self.stack.setObjectName("Root")
        outer.addWidget(self.stack)
        self.welcome_page = self._build_welcome()
        self.session_page = self._build_session()
        self.results_page = self._build_results()
        self.stack.addWidget(self.welcome_page)
        self.stack.addWidget(self.session_page)
        self.stack.addWidget(self.results_page)
        self.stack.setCurrentWidget(self.welcome_page)

    # ------------------------------------------------------------------
    # стартовый экран
    # ------------------------------------------------------------------
    def _build_welcome(self) -> QWidget:
        page = QWidget()
        page.setObjectName("Root")
        page.setAttribute(Qt.WidgetAttribute.WA_StyledBackground, True)
        root = QVBoxLayout(page)
        root.setContentsMargins(30, 28, 30, 28)
        root.addStretch(1)

        card = QFrame()
        card.setObjectName("Card")
        card.setMaximumWidth(820)
        card.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Preferred)
        layout = QVBoxLayout(card)
        layout.setContentsMargins(38, 30, 38, 30)
        layout.setSpacing(12)

        title = QLabel("Тренажёр формул")
        title.setObjectName("Title")
        layout.addWidget(title)

        subtitle = QLabel(
            "Соберите формулу по названию. Дроби, корни и степени вводятся "
            "кнопками — как на настоящем математическом калькуляторе."
        )
        subtitle.setObjectName("Muted")
        subtitle.setWordWrap(True)
        layout.addWidget(subtitle)

        preview_card = QFrame()
        preview_card.setObjectName("SoftCard")
        pc = QVBoxLayout(preview_card)
        pc.setContentsMargins(18, 10, 18, 10)
        demo = MathView()
        demo.setMinimumHeight(95)
        demo.set_row(Row([
            Sym("a"), Atom("=", "op"),
            Frac(Row([Sym("x"), Atom("+", "op"), Sym("y")]), Row([Sym("z")])),
        ]))
        pc.addWidget(demo)
        layout.addWidget(preview_card)

        controls = QHBoxLayout()
        controls.setSpacing(10)
        controls.addWidget(QLabel("Раздел"))
        self.section_combo = QComboBox()
        self.section_combo.addItem("Все разделы", None)
        for section in sections(self._tasks):
            self.section_combo.addItem(section, section)
        if self._default_section:
            index = self.section_combo.findData(self._default_section)
            if index >= 0:
                self.section_combo.setCurrentIndex(index)
        controls.addWidget(self.section_combo, 1)

        controls.addWidget(QLabel("Вопросов"))
        self.count_combo = QComboBox()
        for value in (5, 10, 15, 20):
            self.count_combo.addItem(f"{value}", value)
        count_index = self.count_combo.findData(self._default_questions)
        self.count_combo.setCurrentIndex(max(0, count_index))
        controls.addWidget(self.count_combo)

        start = QPushButton("Начать тренировку →")
        start.setObjectName("Primary")
        start.setMinimumHeight(44)
        start.clicked.connect(self._start_from_welcome)
        controls.addWidget(start)
        layout.addLayout(controls)

        features = QLabel(
            "<span style='color:#2F6BFF'>●</span> Вертикальные дроби и корни&nbsp;&nbsp;"
            "<span style='color:#2F6BFF'>●</span> Процент совпадения&nbsp;&nbsp;"
            "<span style='color:#2F6BFF'>●</span> Нижние индексы не учитываются"
        )
        features.setObjectName("Muted")
        features.setWordWrap(True)
        layout.addWidget(features)

        self.welcome_error = QLabel("")
        self.welcome_error.setObjectName("Muted")
        self.welcome_error.setWordWrap(True)
        layout.addWidget(self.welcome_error)
        if not self._tasks:
            self.welcome_error.setText(
                "Не удалось загрузить формулы. Проверьте файл "
                "formula_trainer/data/formulas.json."
            )
            start.setEnabled(False)

        row = QHBoxLayout()
        row.addStretch(1)
        row.addWidget(card)
        row.addStretch(1)
        root.addLayout(row)
        root.addStretch(1)
        return page

    def _start_from_welcome(self) -> None:
        section = self.section_combo.currentData()
        count = self.count_combo.currentData() or self._default_questions
        self.start_session(section=section, count=count)

    # ------------------------------------------------------------------
    # экран тренировки
    # ------------------------------------------------------------------
    def _build_session(self) -> QWidget:
        page = QWidget()
        page.setObjectName("Root")
        page.setAttribute(Qt.WidgetAttribute.WA_StyledBackground, True)
        root = QVBoxLayout(page)
        root.setContentsMargins(26, 18, 26, 16)
        root.setSpacing(10)

        top = QHBoxLayout()
        top.setSpacing(10)
        self.back_btn = QPushButton("←  В меню")
        self.back_btn.setObjectName("Ghost")
        self.back_btn.setMinimumHeight(38)
        self.back_btn.setToolTip("Вернуться в меню")
        self.back_btn.clicked.connect(self._back_to_welcome)
        top.addWidget(self.back_btn)

        app_title = QLabel("Тренажёр формул")
        app_title.setObjectName("AppTitle")
        top.addWidget(app_title)
        top.addStretch(1)

        self.section_pill = QLabel("")
        self.section_pill.setObjectName("SectionPill")
        top.addWidget(self.section_pill)

        self.progress_label = QLabel("")
        self.progress_label.setObjectName("Muted")
        top.addWidget(self.progress_label)

        self.score_label = QLabel("Верно: 0")
        self.score_label.setObjectName("Muted")
        top.addWidget(self.score_label)
        root.addLayout(top)

        self.session_bar = QProgressBar()
        self.session_bar.setObjectName("Session")
        self.session_bar.setTextVisible(False)
        root.addWidget(self.session_bar)

        self.task_card = QFrame()
        self.task_card.setObjectName("Card")
        card = QVBoxLayout(self.task_card)
        card.setContentsMargins(22, 16, 22, 16)
        card.setSpacing(7)

        head = QHBoxLayout()
        names = QVBoxLayout()
        names.setSpacing(2)
        self.name_label = QLabel("")
        self.name_label.setObjectName("FormulaName")
        self.name_label.setWordWrap(True)
        names.addWidget(self.name_label)
        self.topic_label = QLabel("")
        self.topic_label.setObjectName("Topic")
        self.topic_label.setWordWrap(True)
        names.addWidget(self.topic_label)
        head.addLayout(names, 1)
        card.addLayout(head)

        prompt = QLabel("Соберите правую часть формулы")
        prompt.setObjectName("Muted")
        card.addWidget(prompt)

        self.editor = FormulaEditor()
        self.editor.setFixedHeight(164)
        shadow = QGraphicsDropShadowEffect(self.editor)
        shadow.setBlurRadius(26)
        shadow.setOffset(0, 7)
        shadow.setColor(QColor(47, 107, 255, 28))
        self.editor.setGraphicsEffect(shadow)
        self.editor.changed.connect(self._on_changed)
        self.editor.submit_requested.connect(self._check)
        card.addWidget(self.editor)

        percent_row = QHBoxLayout()
        percent_row.setSpacing(10)
        percent_caption = QLabel("Совпадение")
        percent_caption.setObjectName("PercentCaption")
        percent_row.addWidget(percent_caption)
        self.percent_caption = percent_caption
        self.match_bar = QProgressBar()
        self.match_bar.setObjectName("Match")
        self.match_bar.setRange(0, 100)
        self.match_bar.setTextVisible(False)
        percent_row.addWidget(self.match_bar, 1)
        self.percent_value = QLabel("0%")
        self.percent_value.setObjectName("PercentValue")
        self.percent_value.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
        self.percent_value.setFixedWidth(86)
        percent_row.addWidget(self.percent_value)
        card.addLayout(percent_row)
        # Процент совпадения не показываем до нажатия «Проверить».
        self._set_percent_visible(False)

        note = QLabel("Нижние индексы при проверке не учитываются.")
        note.setObjectName("Muted")
        note.setStyleSheet("font-size: 11px;")
        card.addWidget(note)

        self.feedback = QLabel("Введите правую часть формулы.")
        self.feedback.setObjectName("Feedback")
        self.feedback.setWordWrap(True)
        self.feedback.setMinimumHeight(24)
        card.addWidget(self.feedback)

        buttons = QHBoxLayout()
        buttons.setSpacing(8)
        self.check_btn = QPushButton("Проверить")
        self.check_btn.setObjectName("Primary")
        self.check_btn.setMinimumHeight(42)
        self.check_btn.clicked.connect(self._check)
        buttons.addWidget(self.check_btn)

        self.solution_btn = QPushButton("Показать решение")
        self.solution_btn.setObjectName("Ghost")
        self.solution_btn.setMinimumHeight(42)
        self.solution_btn.clicked.connect(self._show_solution)
        buttons.addWidget(self.solution_btn)
        buttons.addStretch(1)

        self.manual_btn = QPushButton("✓  Я вывел правильную формулу")
        self.manual_btn.setObjectName("Ghost")
        self.manual_btn.setMinimumHeight(42)
        self.manual_btn.setToolTip(
            "Нажмите, если система не распознала верную запись. "
            "Ответ будет засчитан как правильный после подтверждения."
        )
        self.manual_btn.clicked.connect(self._manual_clicked)
        buttons.addWidget(self.manual_btn)

        self.next_btn = QPushButton("Дальше →")
        self.next_btn.setObjectName("Primary")
        self.next_btn.setMinimumHeight(42)
        self.next_btn.clicked.connect(self._next)
        self.next_btn.hide()
        buttons.addWidget(self.next_btn)
        card.addLayout(buttons)
        root.addWidget(self.task_card)

        keyboard_card = QFrame()
        keyboard_card.setObjectName("KeyboardCard")
        kl = QVBoxLayout(keyboard_card)
        kl.setContentsMargins(14, 10, 14, 10)
        kl.setSpacing(4)
        self.keyboard = MathKeyboard()
        self.keyboard.text_key.connect(self._on_text_key)
        self.keyboard.action.connect(self._on_action)
        self.keyboard.symbol_clicked.connect(self._on_symbol)
        kl.addWidget(self.keyboard)
        root.addWidget(keyboard_card, 1)

        # На небольших экранах страница прокручивается, чтобы клавиатура
        # и поле формулы не обрезались.
        page.setMinimumHeight(860)
        scroll = QScrollArea()
        scroll.setObjectName("PageScroll")
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        scroll.setWidget(page)
        return scroll

    def _on_text_key(self, text: str) -> None:
        self.editor.type_text(text)

    def _on_symbol(self, node) -> None:
        self.editor.insert_node(node)

    def _on_action(self, command: str) -> None:
        if self._solved:
            return
        if command.startswith("func:"):
            self.editor.insert_func(command.split(":", 1)[1])
        elif command == "fraction":
            self.editor.insert_fraction()
        elif command == "power":
            self.editor.insert_power()
        elif command == "sub":
            self.editor.insert_sub()
        elif command == "sqrt":
            self.editor.insert_sqrt()
        elif command == "paren":
            self.editor.insert_paren()
        elif command == "abs":
            self.editor.insert_abs()
        elif command == "const":
            self.editor.insert_atom("const", "const")
        elif command == "ellipsis":
            self.editor.insert_atom("…", "ellipsis")
        elif command == "pm":
            self.editor.insert_operator("±")
        elif command == "percent":
            self.editor.insert_operator("%")
        elif command == "backspace":
            self.editor.backspace()
        elif command == "clear":
            self.editor.clear()
        elif command == "left":
            self.editor.cycle_slot(-1)
        elif command == "right":
            self.editor.cycle_slot(1)
        elif command == "undo":
            self.editor.undo()

    # ------------------------------------------------------------------
    # сессия
    # ------------------------------------------------------------------
    def start_session(self, section=_UNSET, count: int | None = None) -> None:
        if not self._tasks:
            return
        if section is _UNSET:
            section = self._default_section
        self._section = section
        self._count = count or self._default_questions
        self._session = pick_tasks(self._tasks, self._count, self._section, self._rng)
        if not self._session:
            return
        self._index = 0
        self._results = []
        self._recorded = False
        self.stack.setCurrentWidget(self.session_page)
        self._load_task()

    def _load_task(self) -> None:
        self._loading = True
        self._task = self._session[self._index]
        self._solved = False
        self._manual = False
        self._recorded = False
        self._solution_shown = False
        self._attempts = 0
        self._last_percent = 0
        self._last_color = ""
        task = self._task
        self.name_label.setText(task.name)
        self.topic_label.setText(task.topic or "Физика")
        self.section_pill.setText(task.section or "Физика")
        self.progress_label.setText(f"Вопрос {self._index + 1} из {len(self._session)}")
        self.score_label.setText(f"Верно: {sum(1 for r in self._results if r.correct)}")
        self.session_bar.setRange(0, max(1, len(self._session)))
        self.session_bar.setValue(self._index + 1)
        self.editor.setEnabled(True)
        self.editor.set_equation(task.lhs)
        self.keyboard.setEnabled(True)
        self.keyboard.set_symbols(task.symbols)
        self.next_btn.hide()
        self.feedback.setText("Введите правую часть формулы.")
        self.feedback.setStyleSheet(f"color: {theme.MUTED};")
        self.check_btn.setEnabled(False)
        self.manual_btn.setEnabled(False)
        self.solution_btn.setEnabled(False)
        self._set_percent_visible(False)
        self._set_percent(0)
        self._loading = False
        self.editor.setFocus(Qt.FocusReason.OtherFocusReason)

    def _on_changed(self) -> None:
        if self._loading or self._solved:
            return
        # Подсказок и процента во время ввода нет: только готовность к проверке.
        complete = self.editor.is_complete()
        self.check_btn.setEnabled(complete)
        self.manual_btn.setEnabled(complete)
        if not self.editor.rhs_row().items:
            self._feedback("Введите правую часть формулы.", "muted")
        elif not complete:
            self._feedback("Заполните все пустые места.", "muted")
        elif not self._solution_shown:
            self._feedback("", "muted")

    def _set_percent_visible(self, visible: bool) -> None:
        for widget in (self.percent_caption, self.match_bar, self.percent_value):
            widget.setVisible(visible)

    def _update_live(self) -> None:
        if not self._task:
            return
        comparison = compare(self.editor.rhs_row(), self._task.answers, ignore_subscripts=True)
        self._last_percent = comparison.percent
        self._set_percent(comparison.percent)
        complete = self.editor.is_complete()
        self.check_btn.setEnabled(complete)
        self.manual_btn.setEnabled(complete)

    def _set_percent(self, value: int) -> None:
        value = max(0, min(100, int(value)))
        self.percent_value.setText(f"{value}%")
        self.match_bar.setValue(value)
        color = theme.match_color(value)
        if color != self._last_color:
            self._last_color = color
            self.match_bar.setStyleSheet(
                f"QProgressBar#Match::chunk {{ background: {color}; border-radius: 6px; }}"
            )
            self.percent_value.setStyleSheet(f"color: {color};")

    def _feedback(self, text: str, kind: str) -> None:
        colors = {
            "muted": theme.MUTED,
            "success": theme.SUCCESS,
            "danger": theme.DANGER,
            "warning": theme.WARNING,
            "primary": theme.PRIMARY_DARK,
        }
        self.feedback.setText(text)
        self.feedback.setStyleSheet(f"color: {colors.get(kind, theme.MUTED)};")

    def _check(self) -> None:
        if self._solved or not self._task or not self.editor.is_complete():
            return
        self._attempts += 1
        comparison = compare(self.editor.rhs_row(), self._task.answers, ignore_subscripts=True)
        # Процент и решение открываются только после попытки ответа.
        self._set_percent_visible(True)
        self.solution_btn.setEnabled(True)
        self._set_percent(comparison.percent)
        if comparison.exact:
            self._mark_solved(manual=False)
            return
        self._feedback(
            f"Пока неверно: совпадение {comparison.percent}%. Проверьте формулу "
            "или нажмите «Я вывел правильную формулу».",
            "danger",
        )
        self.manual_btn.setEnabled(True)
        self.answer_checked.emit({
            "task": self._task.name,
            "percent": comparison.percent,
            "exact": False,
            "manual": False,
        })

    def _mark_solved(self, manual: bool) -> None:
        if self._solved or not self._task:
            return
        self._solved = True
        self._manual = manual
        self._last_percent = 100
        self._set_percent_visible(True)
        self._set_percent(100)
        self.editor.setEnabled(False)
        self.keyboard.setEnabled(False)
        self.solution_btn.setEnabled(False)
        self.check_btn.setEnabled(False)
        self.manual_btn.setEnabled(False)
        if manual:
            self._feedback(
                "Принято: вы подтвердили, что формула верна. Совпадение: 100%.",
                "success",
            )
        else:
            self._feedback("Верно! Формула совпала на 100%.", "success")
        self.next_btn.show()
        self.next_btn.setFocus(Qt.FocusReason.OtherFocusReason)
        if not self._recorded:
            self._results.append(Result(
                task=self._task,
                correct=True,
                manual=manual,
                shown_solution=self._solution_shown,
                attempts=self._attempts,
                percent=100,
            ))
            self._recorded = True
        self.score_label.setText(f"Верно: {sum(1 for r in self._results if r.correct)}")
        self.answer_checked.emit({
            "task": self._task.name,
            "percent": 100,
            "exact": True,
            "manual": manual,
        })
        if manual:
            self.manual_confirmed.emit({"task": self._task.name})

    def _manual_clicked(self) -> None:
        if self._solved or not self.editor.is_complete():
            return
        box = QMessageBox(self)
        box.setWindowTitle("Подтверждение формулы")
        box.setText("Система не распознала формулу?")
        box.setInformativeText(
            "Если вы уверены, что ввели формулу верно, подтвердите — ответ "
            "будет засчитан как правильный. Это действие нельзя отменить."
        )
        box.setStandardButtons(
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No
        )
        box.button(QMessageBox.StandardButton.Yes).setText("Да, формула верна")
        box.button(QMessageBox.StandardButton.No).setText("Отмена")
        if box.exec() == QMessageBox.StandardButton.Yes:
            self.manual_accept()

    def manual_accept(self) -> None:
        """Публичный метод: засчитать формулу без диалога (для интеграции/тестов)."""
        if self._task and self.editor.is_complete() and not self._solved:
            self._mark_solved(manual=True)

    def _show_solution(self) -> None:
        if not self._task or self._attempts <= 0:
            return
        dialog = SolutionDialog(self._task, self)
        dialog.exec()
        if self._solved:
            return
        self._solution_shown = True
        self._feedback(
            "Решение показано. Нажмите «Дальше», чтобы перейти к следующему вопросу.",
            "warning",
        )
        self.next_btn.show()

    def _next(self) -> None:
        if not self._task:
            return
        if not self._solved and not self._recorded:
            self._results.append(Result(
                task=self._task,
                correct=False,
                manual=False,
                shown_solution=self._solution_shown,
                attempts=self._attempts,
                percent=self._last_percent,
            ))
            self._recorded = True
        if self._index + 1 < len(self._session):
            self._index += 1
            self._load_task()
        else:
            self._finish_session()

    def _back_to_welcome(self) -> None:
        if self._results and self.stack.currentWidget() is self.session_page:
            box = QMessageBox(self)
            box.setWindowTitle("Выйти из тренировки?")
            box.setText("Прогресс текущей тренировки не сохранится.")
            box.setStandardButtons(
                QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No
            )
            box.button(QMessageBox.StandardButton.Yes).setText("Выйти")
            box.button(QMessageBox.StandardButton.No).setText("Остаться")
            if box.exec() != QMessageBox.StandardButton.Yes:
                return
        self.stack.setCurrentWidget(self.welcome_page)

    # ------------------------------------------------------------------
    # результаты
    # ------------------------------------------------------------------
    def _build_results(self) -> QWidget:
        page = QWidget()
        page.setObjectName("Root")
        page.setAttribute(Qt.WidgetAttribute.WA_StyledBackground, True)
        root = QVBoxLayout(page)
        root.setContentsMargins(30, 28, 30, 28)
        root.addStretch(1)

        card = QFrame()
        card.setObjectName("Card")
        card.setMaximumWidth(820)
        layout = QVBoxLayout(card)
        layout.setContentsMargins(36, 28, 36, 28)
        layout.setSpacing(10)

        title = QLabel("Тренировка завершена")
        title.setObjectName("Title")
        layout.addWidget(title)

        self.result_score = QLabel("")
        self.result_score.setStyleSheet(f"font-size: 40px; font-weight: 700; color: {theme.PRIMARY};")
        layout.addWidget(self.result_score)

        self.result_percent = QLabel("")
        self.result_percent.setObjectName("Muted")
        layout.addWidget(self.result_percent)

        self.result_stats = QLabel("")
        self.result_stats.setObjectName("Muted")
        self.result_stats.setWordWrap(True)
        layout.addWidget(self.result_stats)

        mistakes_card = QFrame()
        mistakes_card.setObjectName("SoftCard")
        mc = QVBoxLayout(mistakes_card)
        mc.setContentsMargins(16, 12, 16, 12)
        mc.setSpacing(4)
        mistakes_title = QLabel("Что стоит повторить")
        mistakes_title.setStyleSheet("font-weight: 700;")
        mc.addWidget(mistakes_title)
        self.result_mistakes = QLabel("")
        self.result_mistakes.setWordWrap(True)
        self.result_mistakes.setObjectName("Muted")
        mc.addWidget(self.result_mistakes)
        layout.addWidget(mistakes_card)

        buttons = QHBoxLayout()
        again = QPushButton("Ещё раз")
        again.setObjectName("Primary")
        again.setMinimumHeight(42)
        again.clicked.connect(self._restart)
        buttons.addWidget(again)
        menu = QPushButton("В меню")
        menu.setObjectName("Ghost")
        menu.setMinimumHeight(42)
        menu.clicked.connect(lambda: self.stack.setCurrentWidget(self.welcome_page))
        buttons.addWidget(menu)
        buttons.addStretch(1)
        layout.addLayout(buttons)

        row = QHBoxLayout()
        row.addStretch(1)
        row.addWidget(card)
        row.addStretch(1)
        root.addLayout(row)
        root.addStretch(1)
        return page

    def _finish_session(self) -> None:
        total = len(self._results)
        correct = sum(1 for r in self._results if r.correct)
        manual = sum(1 for r in self._results if r.manual)
        with_solution = sum(1 for r in self._results if r.shown_solution)
        accuracy = round(correct / total * 100) if total else 0
        self.result_score.setText(f"{correct} / {total}")
        self.result_percent.setText(f"Точность: {accuracy}%")
        self.result_stats.setText(
            f"Всего вопросов: {total}   •   Верно: {correct}   •   "
            f"Подтверждено вручную: {manual}   •   С показом решения: {with_solution}"
        )
        mistakes = [r.task.name for r in self._results if not r.correct]
        if mistakes:
            self.result_mistakes.setText("\n".join(f"•  {name}" for name in mistakes))
        else:
            self.result_mistakes.setText("Ошибок нет — отличная работа!")
        self.stack.setCurrentWidget(self.results_page)
        payload = {
            "total": total,
            "correct": correct,
            "manual": manual,
            "with_solution": with_solution,
            "accuracy": accuracy,
            "mistakes": mistakes,
            "results": self._results,
        }
        self.session_finished.emit(payload)

    def _restart(self) -> None:
        self.start_session(self._section, self._count)
