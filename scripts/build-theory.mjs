// Собирает src/theory/course.json из theory-source/raw/*.json
// Картинки скачивает в public/theory/images, видео по умолчанию оставляет ссылками Stepik.
// Флаги: --download-video  (скачать видео в public/theory/video)
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'theory-source', 'raw');
const OUT = path.join(ROOT, 'src', 'theory', 'course.json');
const LESSONS_DIR = path.join(ROOT, 'src', 'theory', 'lessons');
const IMG_DIR = path.join(ROOT, 'public', 'theory', 'images');
const VID_DIR = path.join(ROOT, 'public', 'theory', 'video');

const DOWNLOAD_VIDEO = process.argv.includes('--download-video');

const read = async (name) => JSON.parse(await fs.readFile(path.join(RAW, name), 'utf8'));

const course = await read('course.json');
const sections = await read('sections.json');
const units = await read('units.json');
const lessons = await read('lessons.json');
const steps = await read('steps.json');

const sectionById = new Map(sections.map((s) => [s.id, s]));
const unitById = new Map(units.map((u) => [u.id, u]));
const lessonById = new Map(lessons.map((l) => [l.id, l]));
const sourceById = new Map();
for (let i = 1; ; i += 1) {
  const file = path.join(RAW, `sources_${i}.json`);
  const exists = await fs.access(file).then(() => true, () => false);
  if (!exists) break;
  for (const src of JSON.parse(await fs.readFile(file, 'utf8'))) {
    if (src.id) sourceById.set(src.id, src);
  }
}

const stepsByLesson = new Map();
for (const step of steps) {
  if (!stepsByLesson.has(step.lesson)) stepsByLesson.set(step.lesson, []);
  stepsByLesson.get(step.lesson).push(step);
}
for (const list of stepsByLesson.values()) list.sort((a, b) => a.position - b.position);

const imageCache = new Map(); // abs url -> local relative path
let downloaded = 0;
let failed = 0;
let bytes = 0;

async function downloadImage(url) {
  if (imageCache.has(url)) return imageCache.get(url);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FIPI-Trainer/2.2 (offline theory)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    const extFromType = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'image/svg+xml': '.svg',
    }[type.split(';')[0]];
    const urlExt = (new URL(url).pathname.match(/\.(png|jpe?g|webp|gif|svg)$/i) || [])[0] || '';
    const ext = extFromType || urlExt.toLowerCase() || '.png';
    const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 16);
    const name = `${hash}${ext}`;
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(path.join(IMG_DIR, name), buf);
    downloaded += 1;
    bytes += buf.length;
    const rel = `theory/images/${name}`;
    imageCache.set(url, rel);
    return rel;
  } catch (e) {
    failed += 1;
    console.warn('  ! image', url, String(e));
    return url;
  }
}

const absolutize = (value) => {
  if (!value) return value;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('/')) return `https://stepik.org${value}`;
  return value;
};

async function localizeHtml(html) {
  let out = String(html || '');
  out = out.replace(/<script[\s\S]*?<\/script>/gi, '');
  out = out.replace(/<style[\s\S]*?<\/style>/gi, '');
  out = out.replace(/\son\w+="[^"]*"/gi, '');
  out = out.replace(/\son\w+='[^']*'/gi, '');

  const images = [...out.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
  const unique = [...new Set(images.map(absolutize))];
  const replacements = new Map();
  await Promise.all(
    unique.map(async (url) => {
      if (!/^https?:/i.test(url)) return;
      replacements.set(url, await downloadImage(url));
    })
  );
  out = out.replace(/(<img[^>]+src=["'])([^"']+)(["'])/gi, (full, a, src, b) => {
    const url = absolutize(src);
    return `${a}${replacements.get(url) || url}${b}`;
  });

  // Ссылки внутри текста оставляем абсолютными.
  out = out.replace(/(<a[^>]+href=["'])([^"']+)(["'])/gi, (full, a, href, b) => {
    if (/^(https?:|mailto:|#)/i.test(href)) return full;
    return `${a}${absolutize(href)}${b}`;
  });
  return out;
}

async function downloadVideo(step, urls) {
  const best = urls
    .slice()
    .sort((a, b) => Number(b.quality) - Number(a.quality))
    .find((u) => Number(u.quality) <= 720) || urls[0];
  if (!best) return null;
  const hash = crypto.createHash('sha1').update(best.url).digest('hex').slice(0, 16);
  const name = `${hash}.mp4`;
  const file = path.join(VID_DIR, name);
  try {
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) {
      const res = await fetch(best.url, {
        headers: { 'User-Agent': 'FIPI-Trainer/2.2 (offline theory)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.writeFile(file, buf);
      bytes += buf.length;
      downloaded += 1;
    }
    return `theory/video/${name}`;
  } catch (e) {
    console.warn('  ! video', step.id, String(e));
    failed += 1;
    return null;
  }
}

await fs.mkdir(IMG_DIR, { recursive: true });
if (DOWNLOAD_VIDEO) await fs.mkdir(VID_DIR, { recursive: true });
await fs.mkdir(LESSONS_DIR, { recursive: true });
for (const stale of await fs.readdir(LESSONS_DIR)) {
  if (stale.endsWith('.html')) await fs.rm(path.join(LESSONS_DIR, stale));
}

const sectionOrder = new Map(course.sections.map((id, index) => [id, index]));

const outSections = [];
let textCount = 0;
let videoCount = 0;
let taskCount = 0;
let skipped = 0;

for (const sid of [...course.sections].sort(
  (a, b) => (sectionOrder.get(a) ?? 0) - (sectionOrder.get(b) ?? 0)
)) {
  const section = sectionById.get(sid);
  if (!section) continue;
  const sectionUnits = (section.units || [])
    .map((uid) => unitById.get(uid))
    .filter(Boolean)
    .sort((a, b) => a.position - b.position);

  const outLessons = [];
  for (const unit of sectionUnits) {
    const lesson = lessonById.get(unit.lesson);
    if (!lesson) continue;
    const lessonSteps = stepsByLesson.get(lesson.id) || [];
    const outSteps = [];
    for (const step of lessonSteps) {
      const block = step.block || {};
      if (block.name === 'text' || block.name === 'html') {
        const html = await localizeHtml(block.text);
        if (!html.trim()) {
          skipped += 1;
          continue;
        }
        outSteps.push({ kind: 'text', html });
        textCount += 1;
      } else if (block.name === 'video') {
        const video = block.video || {};
        let urls = (video.urls || []).filter((u) => u && u.url);
        if (DOWNLOAD_VIDEO) {
          const local = await downloadVideo(step, urls);
          if (local) urls = [{ quality: '720', url: local }];
        }
        outSteps.push({
          kind: 'video',
          title: block.caption || video.title || '',
          poster: video.thumbnail ? absolutize(video.thumbnail) : '',
          duration: video.duration || 0,
          sources: urls.map((u) => ({ quality: String(u.quality || ''), url: absolutize(u.url) })),
        });
        videoCount += 1;
      } else if (block.name === 'number' || block.name === 'string') {
        const source = sourceById.get(step.id)?.block?.source || {};
        const html = await localizeHtml(block.text);
        if (block.name === 'number') {
          const answer = String(source.options?.[0]?.answer ?? '');
          if (!answer) {
            skipped += 1;
            continue;
          }
          outSteps.push({ kind: 'task', id: step.id, type: 'number', answer, html, position: step.position });
        } else {
          if (!source.pattern) {
            skipped += 1;
            continue;
          }
          outSteps.push({
            kind: 'task',
            id: step.id,
            type: 'string',
            answer: String(source.pattern),
            regex: Boolean(source.use_re),
            html,
            position: step.position,
          });
        }
        taskCount += 1;
      } else {
        skipped += 1;
      }
    }

    if (outSteps.length === 0) continue;
    const tasks = outSteps
      .filter((step) => step.kind === 'task')
      .map(({ kind, ...task }) => ({
        ...task,
        url: `https://stepik.org/lesson/${lesson.id}/step/${task.position}`,
      }))
      .map(({ position, ...task }) => task);
    const html = outSteps
      .map((step) => {
        if (step.kind === 'text') return step.html;
        if (step.kind === 'task') return `<!--task:${step.id}-->`;
        const best = step.sources[0]?.url || '';
        const poster = step.poster ? ` poster="${step.poster}"` : '';
        return `<figure class="theory-video"><video controls preload="metadata" src="${best}"${poster}></video>${
          step.title ? `<figcaption>${step.title}</figcaption>` : ''
        }</figure>`;
      })
      .join('\n\n<hr class="theory-sep" />\n\n');
    const file = `${lesson.id}.html`;
    await fs.writeFile(path.join(LESSONS_DIR, file), `${html}\n`);
    outLessons.push({
      id: lesson.id,
      title: lesson.title,
      url: `https://stepik.org/lesson/${lesson.id}/`,
      file,
      tasks,
    });
  }

  if (outLessons.length === 0) continue;
  outSections.push({ id: section.id, title: section.title, lessons: outLessons });
}

const result = {
  title: course.title,
  url: `https://stepik.org/course/${course.id}/syllabus`,
  updated: new Date().toISOString().slice(0, 10),
  sections: outSections,
};

await fs.writeFile(OUT, `${JSON.stringify(result, null, 2)}\n`);

const totalLessons = outSections.reduce((n, s) => n + s.lessons.length, 0);
console.log(
  `Готово: ${outSections.length} разделов, ${totalLessons} уроков, ${textCount} текстов, ${videoCount} видео, ${taskCount} заданий, пропущено шагов: ${skipped}`
);
console.log(
  `Картинок скачано: ${downloaded} (${(bytes / 1024 / 1024).toFixed(1)} МБ), ошибок: ${failed}`
);
