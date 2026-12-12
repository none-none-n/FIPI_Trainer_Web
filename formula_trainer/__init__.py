"""Тренажёр формул — модуль для встраивания в другое приложение.

PyQt6 импортируется лениво: пакет можно импортировать в селфтесте и для
чтения формул без загрузки тяжёлых библиотек интерфейса.
"""

from .compare import compare, is_correct, percent

__all__ = [
    "FormulaTrainerWidget",
    "Result",
    "compare",
    "is_correct",
    "percent",
]

__version__ = "0.1.0"


def __getattr__(name: str):
    if name in {"FormulaTrainerWidget", "Result"}:
        from .trainer import FormulaTrainerWidget, Result

        return {"FormulaTrainerWidget": FormulaTrainerWidget, "Result": Result}[name]
    raise AttributeError(name)
