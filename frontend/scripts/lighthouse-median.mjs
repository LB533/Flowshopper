// The median of the Lighthouse runs of one page (lighthouse.sh, #54): the run with the median
// performance score, so its metrics belong together.
import { readFileSync } from 'node:fs';

const [page, form, ...files] = process.argv.slice(2);
const runs = files
  .map((file) => JSON.parse(readFileSync(file, 'utf8')))
  .sort((a, b) => a.categories.performance.score - b.categories.performance.score);
const median = runs[Math.floor(runs.length / 2)];
const audit = (id) => median.audits[id].numericValue;

console.log(
  [
    page.padEnd(28),
    form.padEnd(8),
    String(Math.round(median.categories.performance.score * 100)).padStart(6),
    String(Math.round(median.categories.accessibility.score * 100)).padStart(6),
    String(Math.round(audit('largest-contentful-paint'))).padStart(8),
    String(Math.round(audit('total-blocking-time'))).padStart(8),
    audit('cumulative-layout-shift').toFixed(3).padStart(7),
  ].join(' '),
);
