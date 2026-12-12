// Подставляет картинки заданий ФИПИ из локальной папки вместо ссылок на ege.fipi.ru.
// Код задания берётся из текста вида «код ФИПИ: 474F4B», файл — <код>.png в папке.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = 'C:\\Users\\Администратор\\Desktop\\фипи';
const OUT_DIR = path.join(ROOT, 'public', 'theory', 'fipi');
const COURSE = path.join(ROOT, 'src', 'theory', 'course.json');
const LESSONS = path.join(ROOT, 'src', 'theory', 'lessons');

await fs.mkdir(OUT_DIR, { recursive: true });
const folder = new Map();
for (const name of await fs.readdir(SRC_DIR)) {
  const m = name.match(/^([0-9A-Fa-f]{6})\.png$/);
  if (m) folder.set(m[1].toUpperCase(), path.join(SRC_DIR, name));
}

const course = JSON.parse(await fs.readFile(COURSE, 'utf8'));
const copied = new Set();
let replaced = 0;
let noCode = 0;
let noFile = 0;
const missing = [];

async function attach(html, code) {
  const file = folder.get(code);
  if (!file) return null;
  const name = `${code}.png`;
  if (!copied.has(name)) {
    await fs.copyFile(file, path.join(OUT_DIR, name));
    copied.add(name);
  }
  return html.replace(
    /<img([^>]*?)src=["']https?:\/\/ege\.fipi\.ru[^"']*["']/gi,
    (_m, attrs) => `<img${attrs}src="theory/fipi/${name}"`
  );
}

for (const section of course.sections) {
  for (const lesson of section.lessons) {
    for (const task of lesson.tasks || []) {
      if (!/ege\.fipi\.ru/i.test(task.html)) continue;
      const code = (task.html.match(/код ФИПИ:\s*(?:<[^>]+>\s*)*([0-9A-Fa-f]{6})/i) || [])[1];
      if (!code) {
        noCode += 1;
        missing.push(`${lesson.title}: нет кода в задании ${task.id}`);
        continue;
      }
      const html = await attach(task.html, code.toUpperCase());
      if (!html) {
        noFile += 1;
        missing.push(`${lesson.title}: нет файла ${code}`);
        continue;
      }
      task.html = html;
      replaced += 1;
    }
  }
}

await fs.writeFile(COURSE, `${JSON.stringify(course, null, 2)}\n`);

const lessonFiles = await fs.readdir(LESSONS);
let lessonFixed = 0;
for (const file of lessonFiles) {
  const full = path.join(LESSONS, file);
  const text = await fs.readFile(full, 'utf8');
  if (!/ege\.fipi\.ru/i.test(text)) continue;
  lessonFixed += 1;
}

console.log(`Заданий с картинкой ФИПИ заменено: ${replaced}`);
console.log(`Без кода: ${noCode}, нет файла в папке: ${noFile}, файлов скопировано: ${copied.size}`);
console.log(`Файлов уроков с ссылками ege.fipi.ru: ${lessonFixed}`);
if (missing.length) console.log(missing.slice(0, 20).join('\n'));
