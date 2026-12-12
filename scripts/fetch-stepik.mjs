// Скачивает структуру и содержимое курса Stepik 229521 в theory-source/raw/*.json
// Запуск: node scripts/fetch-stepik.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COURSE_ID = 229521;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'theory-source', 'raw');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'FIPI-Trainer/2.2 (educational offline viewer)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(800 * (i + 1));
    }
  }
}

async function byIds(resource, ids, chunk = 10) {
  const out = [];
  for (let i = 0; i < ids.length; i += chunk) {
    const part = ids.slice(i, i + chunk);
    const q = part.map((id) => `ids[]=${id}`).join('&');
    const j = await getJSON(`https://stepik.org/api/${resource}?${q}`);
    out.push(...(j[resource] || []));
    process.stdout.write(`\r${resource}: ${Math.min(i + chunk, ids.length)}/${ids.length}`);
  }
  process.stdout.write('\n');
  return out;
}

const paginated = async (resource, params) => {
  const out = [];
  for (let page = 1; ; page++) {
    const j = await getJSON(`https://stepik.org/api/${resource}?${params}&page=${page}`);
    out.push(...(j[resource] || []));
    if (!j.meta?.has_next) break;
  }
  return out;
};

await fs.mkdir(RAW, { recursive: true });

const course = (await getJSON(`https://stepik.org/api/courses/${COURSE_ID}`)).courses[0];
console.log('Курс:', course.title);

const sections = await byIds('sections', course.sections, 10);
const units = await byIds('units', sections.flatMap((s) => s.units), 10);
const lessonIds = [...new Set(units.map((u) => u.lesson))];
const lessons = await byIds('lessons', lessonIds, 10);

const steps = [];
for (let i = 0; i < lessons.length; i++) {
  const lesson = lessons[i];
  const list = await paginated('steps', `lesson=${lesson.id}`);
  steps.push(...list);
  lessons[i] = { ...lesson, steps: list.map((s) => s.id) };
  process.stdout.write(`\rsteps: урок ${i + 1}/${lessons.length} (${steps.length} шагов)`);
}
process.stdout.write('\n');

await fs.writeFile(path.join(RAW, 'course.json'), JSON.stringify(course, null, 2));
await fs.writeFile(path.join(RAW, 'sections.json'), JSON.stringify(sections, null, 2));
await fs.writeFile(path.join(RAW, 'units.json'), JSON.stringify(units, null, 2));
await fs.writeFile(path.join(RAW, 'lessons.json'), JSON.stringify(lessons, null, 2));
await fs.writeFile(path.join(RAW, 'steps.json'), JSON.stringify(steps, null, 2));

const types = {};
for (const s of steps) types[s.block?.name] = (types[s.block?.name] || 0) + 1;
console.log('Готово. Типы шагов:', types);
