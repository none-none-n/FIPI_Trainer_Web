export const REASONS = [
  'Забыл формулу',
  'Ошибся в математических расчётах',
  'Не понял задачу',
  'Дал ответ в неправильных единицах измерения',
  'Невнимательность',
  'Другое',
]

export const THEMES = [
  { key: 'light', name: 'Светлая', hint: 'чистая и нейтральная' },
  { key: 'dark', name: 'Тёмная', hint: 'контрастная, для вечера' },
  { key: 'blue', name: 'Синяя', hint: 'спокойный синий акцент' },
  { key: 'warm', name: 'Тёплая', hint: 'мягкие песочные тона' },
  { key: 'purple', name: 'Фиолетовая', hint: 'глубокий фиолетовый' },
  { key: 'graphite', name: 'Графитовая', hint: 'тёмный графит и бирюза' },
]

export const NAV = [
  { section: 'Обучение' },
  { key: 'dashboard', label: 'Главная', icon: 'Home' },
  { key: 'tasks', label: 'Банк заданий', icon: 'ListChecks' },
  { key: 'themes', label: 'Темы КЭС', icon: 'Layers' },
  { key: 'marathon', label: 'Марафон', icon: 'Flame' },
  { key: 'formulas', label: 'Формулы', icon: 'FunctionSquare' },
  { key: 'theory', label: 'Теория', icon: 'BookOpen' },
  { section: 'Мои задания' },
  { key: 'favorites', label: 'Избранное', icon: 'Star' },
  { key: 'errors', label: 'Ошибки', icon: 'TriangleAlert' },
  { key: 'daily', label: 'Ежедневные', icon: 'CalendarClock' },
  { section: 'Инструменты' },
  { key: 'generator', label: 'Генератор', icon: 'Wand2' },
  { key: 'stats', label: 'Статистика', icon: 'ChartColumn' },
  { key: 'plan', label: 'План 2027', icon: 'Table2' },
  { key: 'extra', label: 'Вне структуры', icon: 'Shapes' },
]

export const VIEW_TITLES = {
  dashboard: 'Главная',
  tasks: 'Банк заданий',
  themes: 'Темы КЭС',
  marathon: 'Марафон',
  formulas: 'Тренажёр формул',
  theory: 'Теория',
  favorites: 'Избранное',
  errors: 'Ошибки',
  daily: 'Ежедневные задания',
  generator: 'Генератор варианта',
  stats: 'Статистика',
  plan: 'План ЕГЭ 2027',
  extra: 'Вне структуры',
  settings: 'Настройки',
}
