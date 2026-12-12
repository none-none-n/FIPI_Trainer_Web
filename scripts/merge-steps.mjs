import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'theory-source', 'raw');
const files = (await fs.readdir(RAW)).filter((f) => /^steps_\d+\.json$/.test(f)).sort();
const all = [];
for (const file of files) {
  const part = JSON.parse(await fs.readFile(path.join(RAW, file), 'utf8'));
  all.push(...part);
}
await fs.writeFile(path.join(RAW, 'steps.json'), JSON.stringify(all, null, 2));

const types = {};
const iframes = [];
for (const step of all) {
  const type = step.block?.name || 'none';
  types[type] = (types[type] || 0) + 1;
  const text = step.block?.text || '';
  if (/<iframe|<video|youtube|rutube|vk\.com\/video|stepik\.org\/media/i.test(text)) {
    iframes.push({ step: step.id, match: text.match(/<(iframe|video)[^>]*>|youtube[^"']*|rutube[^"']*|vk\.com\/video[^"']*|stepik\.org\/media[^"']*/i)?.[0]?.slice(0, 160) });
  }
}
console.log('Шагов:', all.length, 'Типы:', types);
console.log('Упоминания видео/iframe:', iframes.length);
console.log(iframes.slice(0, 10));
