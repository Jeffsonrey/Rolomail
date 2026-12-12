// Turns the accessibility audit results (a11y-results/*.json) into a Markdown table for the CI run summary.
// Score per page: the share of applicable axe rules that pass (100 = no violation). The total is the average.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const dir = 'a11y-results';
const pages = existsSync(dir)
  ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))
  : [];

if (pages.length === 0) {
  console.log('### Accessibility (axe): no results (the audit did not run)');
  process.exit(0);
}

const impacts = ['critical', 'serious', 'moderate', 'minor'];
const score = (p) => Math.round((100 * p.passes) / (p.passes + p.violations.length));
pages.sort((a, b) => score(a) - score(b) || a.path.localeCompare(b.path));

const average = (pages.reduce((sum, p) => sum + score(p), 0) / pages.length).toFixed(1);
const count = (p, impact) => p.violations.filter((v) => v.impact === impact).length;
const total = pages.reduce((sum, p) => sum + p.violations.length, 0);

const lines = [
  `### Accessibility (axe, WCAG 2.1 AA): ${average}/100 on ${pages.length} pages, ${total} rule violation${total === 1 ? '' : 's'}`,
  '',
  '| Page | Score | Critical | Serious | Moderate | Minor | Rules broken |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...pages.map((p) =>
    `| ${p.name} \`${p.path}\` | ${score(p)} | ${impacts.map((i) => count(p, i)).join(' | ')} | ${
      p.violations.map((v) => `[${v.id}](${v.helpUrl})`).join(', ') || '-'} |`),
];
console.log(lines.join('\n'));
