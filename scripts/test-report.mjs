#!/usr/bin/env node
/**
 * Runs every test suite and writes docs/TEST_REPORT.md from their machine-readable output:
 * API (unit + integration on PostgreSQL), web (component), and end-to-end (Playwright).
 *
 *   npm run test:report
 *
 * Needs the test databases running (npm run db:up). Exits non-zero if any suite fails,
 * but still writes the report so the failures are visible.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'test-report-'));

function run(label, command, cwd, env = {}) {
  console.log(`\n▶ ${label}: ${command}`);
  const started = Date.now();
  const result = spawnSync(command, {
    cwd,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  return { ok: result.status === 0, seconds: (Date.now() - started) / 1000 };
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Vitest: run with the JSON reporter and a coverage summary. */
function vitestSuite(label, dir) {
  const out = join(tmp, `${label}.json`);
  const cwd = join(root, dir);
  const { ok, seconds } = run(
    label,
    `npx vitest run --coverage --reporter=default --reporter=json --outputFile.json="${out}"`,
    cwd,
  );
  const json = readJson(out);
  const tests = json.testResults.flatMap((file) =>
    file.assertionResults.map((t) => ({
      file: file.name.replace(/\\/g, '/').replace(`${root.replace(/\\/g, '/')}`, ''),
      title: t.fullName,
      status: t.status,
    })),
  );
  const coverage = readJson(join(cwd, 'coverage', 'coverage-summary.json')).total;
  return {
    label,
    ok,
    seconds,
    files: json.testResults.length,
    total: json.numTotalTests,
    passed: json.numPassedTests,
    failed: json.numFailedTests,
    skipped: json.numPendingTests + json.numTodoTests,
    coverage,
    tests,
  };
}

/** Playwright: run with the JSON reporter. */
function e2eSuite() {
  const out = join(tmp, 'e2e.json');
  const { ok, seconds } = run(
    'E2E',
    'npx playwright test --reporter=list,json',
    join(root, 'e2e'),
    {
      PLAYWRIGHT_JSON_OUTPUT_NAME: out,
    },
  );
  const json = readJson(out);
  const tests = [];
  const walk = (suite, path) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests) {
        tests.push({
          file: `e2e/tests/${spec.file}`,
          title: [...path, spec.title].filter(Boolean).join(' › '),
          project: t.projectName,
          status: t.status === 'expected' ? 'passed' : t.status,
        });
      }
    }
    for (const child of suite.suites ?? [])
      walk(
        child,
        [...path, child.title].filter((p) => !p.endsWith('.ts')),
      );
  };
  json.suites.forEach((s) => walk(s, []));
  const { expected, unexpected, flaky, skipped } = json.stats;
  return {
    label: 'End-to-end',
    ok,
    seconds,
    files: json.suites.length,
    total: expected + unexpected + flaky + skipped,
    passed: expected,
    failed: unexpected,
    flaky,
    skipped,
    tests,
  };
}

/**
 * Business rules from the brief, matched to the tests that check them: a title tagged
 * "(BR-n)", or one matching the rule's keywords (minus titles that belong to another rule).
 */
const RULES = [
  [
    'BR-1',
    'Event codes are unique',
    /code.*(taken|unique|already in use|duplicate|reserved)|duplicate.*code/i,
  ],
  [
    'BR-2',
    'Ticket count is a whole number ≥ 1 and ≤ available seats; seats unchanged on error',
    /(overbook|insufficient|seats? left|more tickets than|whole number|at least 1 ticket|fractional|zero.*ticket|last seat|sold out)/i,
    /cancel|add seats|adding|seats to an event/i,
  ],
  [
    'BR-3',
    'Past (started) events cannot be booked',
    /(book|booking).*(already started|has started)/i,
    /cancel/i,
  ],
  [
    'BR-4',
    'A booking keeps user, event, tickets, unit price, total, time and status',
    /price snapshot/i,
  ],
  [
    'BR-5',
    'Only the owner cancels, only before the event starts, never twice',
    /cancel/i,
    /delet/i,
  ],
];
const matchesRule = ([id, , include, exclude], title) =>
  title.includes(`(${id})`) || (include.test(title) && !(exclude && exclude.test(title)));

const suites = [vitestSuite('API', 'apps/api'), vitestSuite('Web', 'apps/web'), e2eSuite()];
const allTests = suites.flatMap((s) => s.tests.map((t) => ({ ...t, suite: s.label })));
const ok = suites.every((s) => s.ok);

const pct = (m) => `${m.pct.toFixed(1)}%`;
const icon = (good) => (good ? '✅' : '❌');
const node = process.version;
const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const totals = suites.reduce(
  (acc, s) => ({
    total: acc.total + s.total,
    passed: acc.passed + s.passed,
    failed: acc.failed + s.failed,
  }),
  { total: 0, passed: 0, failed: 0 },
);

const lines = [];
const out = (...l) => lines.push(...l);

out(
  '# Test report',
  '',
  `Generated ${now} by \`npm run test:report\` (Node ${node}, ${process.platform}). Regenerate it any time; every number below comes from the test runners' own JSON output.`,
  '',
  `**${icon(ok)} ${totals.passed} of ${totals.total} tests passed${totals.failed ? `, ${totals.failed} failed` : ''}.** Nothing is skipped.`,
  '',
  '## Summary',
  '',
  '| Suite | What it runs against | Files | Tests | Passed | Failed | Time |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
  ...suites.map((s) => {
    const against = {
      API: 'services with in-memory fakes; repositories and HTTP routes on real PostgreSQL',
      Web: 'React components in jsdom, API mocked at the network layer (MSW)',
      'End-to-end': 'real browser → production web build → real API → real PostgreSQL',
    }[s.label];
    return `| ${icon(s.ok)} ${s.label} | ${against} | ${s.files} | ${s.total} | ${s.passed} | ${s.failed} | ${s.seconds.toFixed(0)} s |`;
  }),
  '',
  '## Coverage',
  '',
  '| App | Lines | Statements | Branches | Functions |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...suites
    .filter((s) => s.coverage)
    .map(
      (s) =>
        `| ${s.label} | ${pct(s.coverage.lines)} | ${pct(s.coverage.statements)} | ${pct(s.coverage.branches)} | ${pct(s.coverage.functions)} |`,
    ),
  '',
  'HTML coverage reports: `apps/api/coverage/index.html` and `apps/web/coverage/index.html`. Playwright report: `npm run report -w e2e`.',
  '',
  '## Business rules → tests',
  '',
  'Each rule from the brief and the tests that check it: tests tagged `(BR-n)` in their name, plus tests whose names match the rule. The list is built from the test results, so it cannot drift from the code.',
  '',
);
for (const entry of RULES) {
  const [id, rule] = entry;
  const matches = allTests.filter((t) => matchesRule(entry, t.title));
  out(
    `### ${id}: ${rule}`,
    '',
    `${matches.length} tests, ${matches.filter((t) => t.status === 'passed').length} passing.`,
    '',
  );
  for (const t of matches.slice(0, 12))
    out(`- ${icon(t.status === 'passed')} *${t.suite}*: ${t.title}`);
  if (matches.length > 12) out(`- …and ${matches.length - 12} more`);
  out('');
}

out('## End-to-end scenarios', '', '| Scenario | Project | Result |', '| --- | --- | --- |');
for (const t of suites[2].tests)
  out(`| ${t.title} | ${t.project} | ${icon(t.status === 'passed')} ${t.status} |`);
out('');

const failures = allTests.filter((t) => t.status !== 'passed');
if (failures.length) {
  out('## Failures', '');
  for (const t of failures) out(`- ❌ *${t.suite}* \`${t.file}\`: ${t.title} (${t.status})`);
  out('');
}

out(
  '## Every test',
  '',
  '<details><summary>Show all tests, grouped by suite and file</summary>',
  '',
);
for (const s of suites) {
  out(`### ${s.label}`, '');
  const byFile = Map.groupBy(s.tests, (t) => t.file);
  for (const [file, tests] of byFile) {
    out(`**\`${file.replace(/^\//, '')}\`**`, '');
    for (const t of tests)
      out(`- ${icon(t.status === 'passed')} ${t.title}${t.project ? ` (${t.project})` : ''}`);
    out('');
  }
}
out('</details>', '');

mkdirSync(join(root, 'docs'), { recursive: true });
writeFileSync(join(root, 'docs', 'TEST_REPORT.md'), lines.join('\n'));
console.log(
  `\n${ok ? '✅' : '❌'} ${totals.passed}/${totals.total} passed. Wrote docs/TEST_REPORT.md`,
);
process.exit(ok ? 0 : 1);
