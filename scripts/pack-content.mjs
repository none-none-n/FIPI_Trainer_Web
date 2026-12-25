// Собирает public/content/content.json из src/theory (курс, уроки, задания).
// Этот файл попадает в сборку и публикуется на GitHub: программа берёт его оттуда при запуске.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src', 'theory');
const OUT_DIR = path.join(ROOT, 'public', 'content');
const OUT = path.join(OUT_DIR, 'content.json');

const course = JSON.parse(await fs.readFile(path.join(SRC, 'course.json'), 'utf8'));

const sections = [];
for (const section of course.sections) {
  const lessons = [];
  for (const lesson of section.lessons) {
    const html = await fs.readFile(path.join(SRC, 'lessons', lesson.file), 'utf8');
    if (!html.trim() && !(lesson.tasks || []).length) continue;
    lessons.push({
      id: lesson.id,
      title: lesson.title,
      url: lesson.url,
      html,
      tasks: lesson.tasks || [],
    });
  }
  if (lessons.length) sections.push({ id: section.id, title: section.title, lessons });
}

const content = {
  version: new Date().toISOString(),
  title: course.title,
  url: course.url,
  sections,
};

await fs.mkdir(OUT_DIR, { recursive: true });
await fs.writeFile(OUT, `${JSON.stringify(content)}\n`);

const lessonCount = sections.reduce((n, s) => n + s.lessons.length, 0);
const taskCount = sections.reduce((n, s) => n + s.lessons.reduce((m, l) => m + l.tasks.length, 0), 0);
console.log(`content.json: ${sections.length} разделов, ${lessonCount} уроков, ${taskCount} заданий, версия ${content.version}`);
