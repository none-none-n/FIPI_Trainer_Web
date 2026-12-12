"""Загрузка формул и подготовка заданий."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
from pathlib import Path
import random
import re
from typing import Iterable

from .expr import Atom, Node, ParseError, Row, Sym, iter_constants, iter_symbols, parse_side, row_text


DATA_DIR = Path(__file__).resolve().parent / "data"
DEFAULT_JSON = DATA_DIR / "formulas.json"

UNSUPPORTED = set("≤≥→∠∑∫")
UNITS = ("Дж/(К·моль)", "Дж/К", "Дж", "эВ", "м/с", "Н", "Вт", "Па")
_TRIVIAL_RE = re.compile(r"^[−+\-]?\d+(?:[.,]\d+)?$|^const$|^…$")


@dataclass
class Task:
    uid: str
    section: str
    topic: str
    name: str
    lhs_source: str
    lhs: Row
    answers: list[Row]
    answer_sources: list[str]
    symbols: list[Node] = field(default_factory=list)

    @property
    def solution_source(self) -> str:
        if not self.answer_sources:
            return self.lhs_source
        return f"{self.lhs_source} = {self.answer_sources[0]}"

    def clone_symbols(self) -> list[Node]:
        import copy
        return [copy.deepcopy(s) for s in self.symbols]


def _clean_number(value: object) -> str:
    return str(value).strip().replace("\u00a0", " ")


def load_records(path: str | Path | None = None) -> list[dict]:
    path = Path(path) if path else DEFAULT_JSON
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    rows = data.get("formulas", data if isinstance(data, list) else [])
    records = []
    for row in rows:
        if not row.get("name") or not row.get("formula"):
            continue
        records.append({
            "section": _clean_number(row.get("section", "")),
            "topic": _clean_number(row.get("topic", "")),
            "name": _clean_number(row.get("name", "")),
            "formula": _clean_number(row.get("formula", "")),
        })
    return records


def load_records_xlsx(path: str | Path) -> list[dict]:
    """Читает исходный Excel (для tools/import_xlsx.py)."""
    import openpyxl

    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    records = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row or len(row) < 4:
            continue
        section, topic, name, formula = row[0], row[1], row[2], row[3]
        if name and formula:
            records.append({
                "section": _clean_number(section or ""),
                "topic": _clean_number(topic or ""),
                "name": _clean_number(name),
                "formula": _clean_number(formula),
            })
    return records


def _strip_units(text: str) -> str:
    text = text.strip()
    changed = True
    while changed:
        changed = False
        for unit in UNITS:
            if text.endswith(unit):
                text = text[: -len(unit)].rstrip()
                changed = True
    return text


def _split_variants(formula: str) -> list[str]:
    parts: list[str] = []
    for piece in re.split(r"[;↔]", formula):
        piece = piece.strip()
        if piece:
            parts.append(piece)
    return parts


def _is_trivial(rhs: str) -> bool:
    text = rhs.strip().replace(" ", "")
    return bool(_TRIVIAL_RE.match(text))


def build_tasks(records: Iterable[dict], collect_errors: bool = False):
    tasks: list[Task] = []
    errors: list[tuple[str, str, str]] = []
    seen: set[tuple[str, str, str]] = set()

    for rec in records:
        formula = rec["formula"].strip()
        if not formula:
            continue
        if any(ch in formula for ch in UNSUPPORTED):
            if collect_errors:
                errors.append((rec["name"], formula, "формула содержит неподдерживаемый знак"))
            continue

        # одна формула может содержать несколько разных левых частей
        groups: dict[str, dict] = {}
        for variant in _split_variants(formula):
            pieces = [p.strip() for p in variant.split("=")]
            if len(pieces) < 2:
                if collect_errors:
                    errors.append((rec["name"], variant, "нет знака ="))
                continue
            lhs_source = pieces[0]
            if not lhs_source or any(ch in lhs_source for ch in UNSUPPORTED):
                continue
            try:
                lhs_row = parse_side(lhs_source)
            except Exception as exc:
                if collect_errors:
                    errors.append((rec["name"], lhs_source, f"левая часть: {exc}"))
                continue

            raw_answers = []
            for rhs in pieces[1:]:
                rhs = _strip_units(rhs)
                if not rhs or any(ch in rhs for ch in UNSUPPORTED):
                    continue
                if rhs in {x for x in raw_answers}:
                    continue
                raw_answers.append(rhs)
            # В цепочке «K = P/F = 1» число 1 — не основная формула.
            non_trivial = [x for x in raw_answers if not _is_trivial(x)]
            if non_trivial:
                raw_answers = non_trivial
            if not raw_answers:
                continue

            answer_rows: list[Row] = []
            answer_sources: list[str] = []
            for rhs in raw_answers:
                try:
                    row = parse_side(rhs)
                except Exception as exc:
                    if collect_errors:
                        errors.append((rec["name"], rhs, f"правая часть: {exc}"))
                    continue
                if not row.items:
                    continue
                answer_rows.append(row)
                answer_sources.append(rhs)
            if not answer_rows:
                continue

            key = row_text(lhs_row)
            if key not in groups:
                groups[key] = {
                    "lhs_source": lhs_source,
                    "lhs": lhs_row,
                    "answers": [],
                    "sources": [],
                }
            g = groups[key]
            for row, src in zip(answer_rows, answer_sources):
                if row_text(row) not in {row_text(x) for x in g["answers"]}:
                    g["answers"].append(row)
                    g["sources"].append(src)

        for key, group in groups.items():
            uid_key = (rec["name"], rec["section"], key)
            if uid_key in seen:
                continue
            seen.add(uid_key)
            task = Task(
                uid="|".join(uid_key),
                section=rec["section"],
                topic=rec["topic"],
                name=rec["name"],
                lhs_source=group["lhs_source"],
                lhs=group["lhs"],
                answers=group["answers"],
                answer_sources=group["sources"],
            )
            task.symbols = _collect_symbols(task)
            tasks.append(task)

    if collect_errors:
        return tasks, errors
    return tasks


def _collect_symbols(task: Task) -> list[Node]:
    symbols: list[Node] = []
    seen: set[tuple] = set()

    def add(node: Node) -> None:
        if isinstance(node, Sym):
            key = ("sym", node.name, node.sub, node.vector, node.bar, node.prime, node.star)
        elif isinstance(node, Atom) and node.kind in {"const", "ellipsis"}:
            key = ("atom", node.kind, node.text)
        else:
            return
        if key in seen:
            return
        seen.add(key)
        symbols.append(node)

    for sym in iter_symbols(task.lhs):
        add(sym)
    for atom in iter_constants(task.lhs):
        add(atom)
    for answer in task.answers:
        for sym in iter_symbols(answer):
            add(sym)
        for atom in iter_constants(answer):
            add(atom)
    return symbols


def load_tasks(path: str | Path | None = None, collect_errors: bool = False):
    records = load_records(path)
    return build_tasks(records, collect_errors=collect_errors)


def sections(tasks: Iterable[Task]) -> list[str]:
    """Разделы в порядке появления в базе (первый — раздел по умолчанию)."""
    seen: list[str] = []
    for task in tasks:
        if task.section and task.section not in seen:
            seen.append(task.section)
    return seen


def pick_tasks(
    tasks: list[Task],
    count: int = 10,
    section: str | None = None,
    rng: random.Random | None = None,
) -> list[Task]:
    rng = rng or random.Random()
    pool = [t for t in tasks if not section or t.section == section]
    if len(pool) <= count:
        result = list(pool)
        rng.shuffle(result)
        return result
    return rng.sample(pool, count)
