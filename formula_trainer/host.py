"""Окно тренажёра формул для запуска из ФИПИ-тренажёра."""

from __future__ import annotations

import sys


def _icon():
    from PyQt6.QtGui import QIcon, QPainter, QPixmap, QColor, QFont
    from PyQt6.QtCore import QRectF, Qt

    try:
        from fipi.config import resource_path

        path = resource_path("app.png")
        if path.exists():
            icon = QIcon(str(path))
            if not icon.isNull():
                return icon
    except Exception:
        pass

    pix = QPixmap(64, 64)
    pix.fill(Qt.GlobalColor.transparent)
    painter = QPainter(pix)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setPen(Qt.PenStyle.NoPen)
    painter.setBrush(QColor("#7C3AED"))
    painter.drawRoundedRect(QRectF(2, 2, 60, 60), 15, 15)
    painter.setPen(QColor("white"))
    font = QFont("Segoe UI", 22)
    font.setBold(True)
    painter.setFont(font)
    painter.drawText(QRectF(4, 4, 56, 56), Qt.AlignmentFlag.AlignCenter, "ƒ")
    painter.end()
    return QIcon(pix)


def main() -> int:
    from PyQt6.QtGui import QFont
    from PyQt6.QtWidgets import QApplication

    from . import theme
    from .trainer import FormulaTrainerWidget

    app = QApplication.instance() or QApplication(sys.argv)
    app.setApplicationName("FIPI FormulaTrainer")
    app.setApplicationVersion("2.2.0")
    app.setOrganizationName("FIPI Trainer")
    app.setStyle("Fusion")
    app.setFont(QFont("Segoe UI", 10))
    app.setStyleSheet(theme.QSS)
    icon = _icon()
    app.setWindowIcon(icon)

    window = FormulaTrainerWidget(show_welcome=False, questions=10)
    window.setWindowTitle("Тренажёр формул — ФИПИ · ЕГЭ 2027")
    window.setWindowIcon(icon)
    window.setMinimumSize(900, 640)

    screen = app.primaryScreen()
    if screen is not None:
        area = screen.availableGeometry()
        width = min(1240, max(900, area.width() - 80))
        height = min(920, max(640, area.height() - 80))
        window.resize(width, height)
        window.move(
            area.x() + (area.width() - width) // 2,
            area.y() + (area.height() - height) // 2,
        )
    else:
        window.resize(1200, 880)

    window.show()
    return app.exec()
