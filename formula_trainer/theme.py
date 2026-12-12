"""Цветовая гамма и общие стили: синий/белый."""

from __future__ import annotations

from PyQt6.QtGui import QColor


BG = "#F3F7FF"
SURFACE = "#FFFFFF"
SURFACE_SOFT = "#EAF2FF"
BORDER = "#D7E3F8"
PRIMARY = "#2F6BFF"
PRIMARY_DARK = "#1F4FD1"
PRIMARY_SOFT = "#E8F0FF"
TEXT = "#10203B"
MUTED = "#6B7C99"
SUCCESS = "#12A150"
SUCCESS_BG = "#E8F8EF"
WARNING = "#D97706"
WARNING_BG = "#FFF7E6"
DANGER = "#E5484D"
DANGER_BG = "#FFF1F1"


def match_color(percent: int) -> str:
    if percent >= 100:
        return SUCCESS
    if percent >= 80:
        return PRIMARY
    if percent >= 45:
        return "#E8A317"
    return DANGER


QSS = f"""
QWidget {{
    font-family: "Segoe UI";
    font-size: 13px;
    color: {TEXT};
}}
QMainWindow, QWidget#Root {{
    background: {BG};
}}
QFrame#Card {{
    background: {SURFACE};
    border: 1px solid {BORDER};
    border-radius: 18px;
}}
QFrame#SoftCard {{
    background: {SURFACE_SOFT};
    border: 1px solid {BORDER};
    border-radius: 14px;
}}
QFrame#KeyboardCard {{
    background: #F8FBFF;
    border: 1px solid {BORDER};
    border-radius: 16px;
}}
QLabel#Title {{
    font-size: 26px;
    font-weight: 700;
    color: {TEXT};
}}
QLabel#AppTitle {{
    font-size: 18px;
    font-weight: 700;
    color: {TEXT};
}}
QLabel#FormulaName {{
    font-size: 21px;
    font-weight: 700;
    color: {TEXT};
}}
QLabel#Topic {{
    font-size: 12px;
    color: {MUTED};
}}
QLabel#Muted {{
    color: {MUTED};
}}
QLabel#PercentValue {{
    font-size: 26px;
    font-weight: 700;
}}
QLabel#PercentCaption {{
    font-size: 12px;
    color: {MUTED};
}}
QLabel#Feedback {{
    font-size: 14px;
    font-weight: 600;
    padding: 4px 0;
}}
QLabel#SectionPill {{
    background: {PRIMARY_SOFT};
    color: {PRIMARY_DARK};
    border-radius: 10px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 600;
}}
QPushButton {{
    background: {SURFACE};
    border: 1px solid {BORDER};
    border-radius: 10px;
    padding: 9px 16px;
    font-weight: 600;
}}
QPushButton:hover {{
    background: {PRIMARY_SOFT};
    border-color: #BFD4FF;
}}
QPushButton:pressed {{
    background: #DCE8FF;
}}
QPushButton:disabled {{
    color: #A4B1C8;
    background: #F7F9FD;
    border-color: #E7EDF8;
}}
QPushButton#Primary {{
    background: {PRIMARY};
    color: white;
    border: none;
    border-radius: 11px;
    padding: 11px 22px;
    font-size: 14px;
}}
QPushButton#Primary:hover {{
    background: {PRIMARY_DARK};
}}
QPushButton#Primary:disabled {{
    background: #C7D8FF;
    color: white;
}}
QPushButton#Ghost {{
    background: transparent;
    border: 1px solid {BORDER};
    color: {TEXT};
}}
QPushButton#Ghost:hover {{
    background: {PRIMARY_SOFT};
    border-color: #BFD4FF;
}}
QPushButton#Ghost:disabled {{
    color: #A4B1C8;
    background: #F7F9FD;
    border-color: #E7EDF8;
}}
QPushButton#Link {{
    background: transparent;
    border: none;
    color: {PRIMARY};
    font-weight: 600;
    padding: 4px 2px;
    text-align: left;
}}
QPushButton#Link:hover {{
    color: {PRIMARY_DARK};
    background: transparent;
}}
QPushButton#Link:disabled {{
    color: #A4B1C8;
    background: transparent;
}}
QPushButton#Key {{
    min-height: 44px;
    padding: 2px 4px;
    font-size: 16px;
    font-weight: 500;
    border-radius: 9px;
    background: {SURFACE};
    border: 1px solid {BORDER};
}}
QPushButton#Key:hover {{
    background: {PRIMARY_SOFT};
    border-color: #BFD4FF;
}}
QPushButton#Key:pressed {{
    background: #DCE8FF;
}}
QPushButton#KeyAccent {{
    min-height: 44px;
    padding: 2px 4px;
    font-size: 15px;
    font-weight: 600;
    border-radius: 9px;
    background: {PRIMARY_SOFT};
    border: 1px solid #C9D9FA;
    color: {PRIMARY_DARK};
}}
QPushButton#KeyAccent:hover {{
    background: #DCE8FF;
}}
QPushButton#KeyPrimary {{
    min-height: 44px;
    padding: 2px 4px;
    font-size: 15px;
    font-weight: 700;
    border-radius: 9px;
    background: {PRIMARY};
    border: none;
    color: white;
}}
QPushButton#KeyPrimary:hover {{
    background: {PRIMARY_DARK};
}}
QPushButton#KeyMuted {{
    min-height: 44px;
    padding: 2px 4px;
    font-size: 13px;
    font-weight: 600;
    border-radius: 9px;
    background: #F4F7FD;
    border: 1px solid {BORDER};
    color: {MUTED};
}}
QPushButton#KeyMuted:hover {{
    background: #E9EFFA;
}}
QProgressBar#Session {{
    border: none;
    background: #E8F0FF;
    border-radius: 4px;
    max-height: 8px;
    min-height: 8px;
}}
QProgressBar#Session::chunk {{
    background: {PRIMARY};
    border-radius: 4px;
}}
QProgressBar#Match {{
    border: none;
    background: #E8F0FF;
    border-radius: 6px;
    max-height: 12px;
    min-height: 12px;
    text-align: center;
}}
QProgressBar#Match::chunk {{
    background: {PRIMARY};
    border-radius: 6px;
}}
QComboBox {{
    background: {SURFACE};
    border: 1px solid {BORDER};
    border-radius: 9px;
    padding: 7px 12px;
    min-width: 170px;
}}
QComboBox:hover {{
    border-color: #BFD4FF;
}}
QComboBox QAbstractItemView {{
    background: {SURFACE};
    border: 1px solid {BORDER};
    selection-background-color: {PRIMARY_SOFT};
    selection-color: {TEXT};
    padding: 4px;
}}
QToolTip {{
    background: {TEXT};
    color: white;
    border: none;
    padding: 6px 8px;
}}
QScrollArea {{
    border: none;
    background: transparent;
}}
QScrollBar:vertical {{
    background: transparent;
    width: 8px;
    margin: 0;
}}
QScrollBar::handle:vertical {{
    background: #C6D6F2;
    min-height: 24px;
    border-radius: 4px;
}}
QScrollBar::handle:vertical:hover {{
    background: #A9C0E8;
}}
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {{
    height: 0;
}}
QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical {{
    background: transparent;
}}
QScrollBar:horizontal {{
    background: transparent;
    height: 8px;
    margin: 0;
}}
QScrollBar::handle:horizontal {{
    background: #C6D6F2;
    min-width: 24px;
    border-radius: 4px;
}}
QScrollBar::handle:horizontal:hover {{
    background: #A9C0E8;
}}
QScrollBar::add-line:horizontal, QScrollBar::sub-line:horizontal {{
    width: 0;
}}
QScrollBar::add-page:horizontal, QScrollBar::sub-page:horizontal {{
    background: transparent;
}}
QScrollArea#PageScroll {{
    background: {BG};
    border: none;
}}
QScrollArea#PageScroll > QWidget > QWidget {{
    background: {BG};
}}
QMessageBox {{
    background: {SURFACE};
}}
"""
