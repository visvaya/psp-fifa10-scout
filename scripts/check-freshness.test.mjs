// Run with: node --test <this directory>
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkItems,
  eolResult,
  engineFloor,
  fetchJsonWith,
  formatReport,
  newestEligible,
  nodeFloorResult,
  parseList,
  parseVersion,
  readPin,
} from './check-freshness.mjs';

const NOW = Date.parse('2026-11-15T12:00:00Z');
const daysAgo = (days) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

test('a stable version is read from a version or a tag; pre-releases are not versions', () => {
  assert.deepEqual(parseVersion('v8.30.1'), [8, 30, 1]);
  assert.deepEqual(parseVersion('rust-v1.2.3'), [1, 2, 3]);
  assert.deepEqual(parseVersion('12.21.0'), [12, 21, 0]);
  assert.equal(parseVersion('2.0.0-rc.1'), undefined);
  assert.equal(parseVersion('nightly'), undefined);
  assert.equal(parseVersion(undefined), undefined);
});

test('the newest eligible release skips releases younger than the release age', () => {
  const releases = [
    { version: 'v1.9.0', publishedAt: daysAgo(30) },
    { version: 'v1.10.0', publishedAt: daysAgo(8) },
    { version: 'v1.11.0', publishedAt: daysAgo(2) },
    { version: 'v2.0.0-beta.1', publishedAt: daysAgo(20) },
  ];
  assert.deepEqual(newestEligible(releases, { nowMs: NOW, minAgeDays: 7 }), [1, 10, 0]);
  assert.deepEqual(newestEligible(releases, { nowMs: NOW, minAgeDays: 0 }), [1, 11, 0]);
  assert.equal(newestEligible(releases, { nowMs: NOW, minAgeDays: 60 }), undefined);
});

test('a pin is read through the first capture group, and a lost pattern reads as undefined', () => {
  const workflow = 'env:\n  GITLEAKS_VERSION: "8.30.1"\n  GITLEAKS_SHA256: abc\n';
  assert.deepEqual(readPin(workflow, 'GITLEAKS_VERSION:[ "]*([0-9.]+)'), [8, 30, 1]);
  assert.equal(readPin(workflow, 'ACTIONLINT_VERSION:[ "]*([0-9.]+)'), undefined);
  assert.deepEqual(readPin('{ "packageManager": "pnpm@12.14.0" }', '"packageManager": "pnpm@([0-9.]+)"'), [12, 14, 0]);
});

test('the engines floor is the first full version of the range', () => {
  assert.deepEqual(engineFloor('^26.12.1'), [26, 12, 1]);
  assert.deepEqual(engineFloor('>=26.13.1 <27'), [26, 13, 1]);
  assert.equal(engineFloor('>=26'), undefined);
});

const NODE_INDEX = [
  { version: 'v27.0.0', security: false },
  { version: 'v26.13.1', security: true },
  { version: 'v26.13.0', security: false },
  { version: 'v26.12.1', security: true },
  { version: 'v24.22.1', security: true },
];

test('a floor below the newest security release of the .nvmrc line is outdated', () => {
  const result = nodeFloorResult({ nvmrc: '26\n', engines: '^26.12.1', index: NODE_INDEX });
  assert.equal(result.status, 'outdated');
  assert.match(result.text, /set engines.node to \^26[.]13[.]1 /);
});

test('the suggested range keeps the operator the project uses', () => {
  const result = nodeFloorResult({ nvmrc: '26', engines: '>=26.12.1', index: NODE_INDEX });
  assert.match(result.text, /set engines.node to >=26[.]13[.]1 /);
});

test('a floor at the newest security release, or a line without one, is current', () => {
  assert.equal(nodeFloorResult({ nvmrc: '26', engines: '^26.13.1', index: NODE_INDEX }).status, 'ok');
  assert.equal(nodeFloorResult({ nvmrc: 'v28', engines: '^28.0.0', index: NODE_INDEX }).status, 'ok');
});

test('a floor that cannot be read is reported, not passed', () => {
  assert.equal(nodeFloorResult({ nvmrc: 'lts/*', engines: '^26.13.1', index: NODE_INDEX }).status, 'unreadable');
  assert.equal(nodeFloorResult({ nvmrc: '26', engines: '>=26', index: NODE_INDEX }).status, 'unreadable');
});

const LIST = {
  minimumReleaseAgeDays: 7,
  items: [
    { name: 'npm dependencies', mechanism: 'dependabot', where: 'npm, /' },
    { name: 'Node patch', mechanism: 'check-latest', where: '.nvmrc line, setup-node check-latest' },
    { name: 'Node floor', mechanism: 'job', check: { nodeFloor: true } },
    {
      name: 'pnpm',
      mechanism: 'job',
      check: { file: 'package.json', pattern: '"packageManager": "pnpm@([0-9.]+)"', npm: 'pnpm' },
      howToBump: 'set packageManager to the new version and run pnpm install',
    },
    {
      name: 'gitleaks',
      mechanism: 'job',
      check: { file: '.github/workflows/security.yml', pattern: 'GITLEAKS_VERSION:[ "]*([0-9.]+)', github: 'gitleaks/gitleaks' },
      howToBump: 'update GITLEAKS_VERSION and GITLEAKS_SHA256',
    },
    {
      name: 'zizmor',
      mechanism: 'job',
      check: { file: '.github/zizmor-requirements.txt', pattern: 'zizmor==([0-9.]+)', pypi: 'zizmor' },
      howToBump: 'update the version and the hashes in the requirements line',
    },
  ],
};

test('a valid list parses; every item needs a mechanism and every non-job item says where', () => {
  assert.equal(parseList(LIST).ok, true);
  const broken = parseList({
    items: [
      { name: 'a', mechanism: 'renovate' },
      { name: 'b', mechanism: 'dependabot' },
      { name: 'c', mechanism: 'job', check: { file: 'x', pattern: '(1)' } },
      { name: 'd', mechanism: 'job', check: { file: 'x', pattern: '(1)', npm: 'd' } },
    ],
  });
  assert.equal(broken.ok, false);
  assert.deepEqual(broken.error, [
    'a: mechanism must be one of dependabot, check-latest, job, manual',
    'a: where must say which configuration keeps it current',
    'b: where must say which configuration keeps it current',
    'c: a job check needs nodeFloor: true, or file, pattern and one of github, npm, pypi or eol',
    'c: howToBump is missing',
    'd: howToBump is missing',
  ]);
  assert.equal(parseList({ items: [] }).ok, false);
});

const FILES = {
  'package.json': JSON.stringify({ engines: { node: '^26.13.1' }, packageManager: 'pnpm@12.14.0' }, null, 2),
  '.nvmrc': '26\n',
  '.github/workflows/security.yml': 'env:\n  GITLEAKS_VERSION: 8.30.1\n',
  '.github/zizmor-requirements.txt': 'zizmor==1.30.0 --hash=sha256:abc\n',
};
const RESPONSES = {
  'https://nodejs.org/dist/index.json': NODE_INDEX,
  'https://registry.npmjs.org/pnpm': {
    // 12.22.0 is old enough but deprecated, so 12.21.0 stays the version to move to.
    versions: { '12.14.0': {}, '12.21.0': {}, '12.22.0': { deprecated: 'broken install' }, '13.0.0': {} },
    time: { '12.14.0': daysAgo(40), '12.21.0': daysAgo(10), '12.22.0': daysAgo(9), '13.0.0': daysAgo(1) },
  },
  'https://api.github.com/repos/gitleaks/gitleaks/releases?per_page=100': [
    { tag_name: 'v8.30.1', published_at: daysAgo(50), draft: false, prerelease: false },
    { tag_name: 'v8.31.0', published_at: daysAgo(3), draft: false, prerelease: false },
  ],
  'https://pypi.org/pypi/zizmor/json': {
    releases: {
      '1.30.0': [{ upload_time_iso_8601: daysAgo(60) }],
      '1.31.0': [{ upload_time_iso_8601: daysAgo(20) }],
      '1.32.0': [{ upload_time_iso_8601: daysAgo(15), yanked: true }],
      '1.33.0': [],
    },
  },
};

test('only job items are checked, with the release age applied to pins', async () => {
  const results = await checkItems({
    list: parseList(LIST).value,
    readText: (file) => FILES[file],
    fetchJson: (url) => Promise.resolve(RESPONSES[url]),
    nowMs: NOW,
  });
  assert.deepEqual(
    results.map(({ name, status }) => [name, status]),
    [
      ['Node floor', 'ok'],
      ['pnpm', 'outdated'],
      ['gitleaks', 'ok'],
      ['zizmor', 'outdated'],
    ],
  );
  assert.match(results[3].text, /pinned 1[.]30[.]0, latest 1[.]31[.]0/);
  assert.match(results[1].text, /pinned 12[.]14[.]0, latest 12[.]21[.]0: set packageManager/);
});

test('a source without a readable stable release is reported, not passed as current', async () => {
  // The last one is stable but has no publication date.
  for (const versions of [{}, { '2.0.0-rc.1': {} }, { '2.0.0': {} }]) {
    const [result] = await checkItems({
      list: { minimumReleaseAgeDays: 7, items: [LIST.items.find((item) => item.name === 'pnpm')] },
      readText: (file) => FILES[file],
      fetchJson: () => Promise.resolve({ versions, time: { '2.0.0-rc.1': daysAgo(20) } }),
      nowMs: NOW,
    });
    assert.equal(result.status, 'unreadable');
  }
});

test('the Node floor reads .node-version when the repository has no .nvmrc', async () => {
  const { '.nvmrc': nvmrc, ...rest } = FILES;
  const files = { ...rest, '.node-version': nvmrc };
  const results = await checkItems({
    list: parseList(LIST).value,
    readText: (file) => {
      if (!(file in files)) throw Object.assign(new Error(`ENOENT: ${file}`), { code: 'ENOENT' });
      return files[file];
    },
    fetchJson: (url) => Promise.resolve(RESPONSES[url]),
    nowMs: NOW,
  });
  assert.equal(results[0].status, 'ok');
});

test('the report fails on any item that is not current and names it', () => {
  const report = formatReport([
    { name: 'gitleaks', status: 'ok', text: 'pinned 8.30.1, latest 8.30.1' },
    { name: 'pnpm', status: 'outdated', text: 'pinned 12.14.0, latest 12.21.0: bump' },
  ]);
  assert.equal(report.exitCode, 1);
  assert.equal(report.text, 'gitleaks: pinned 8.30.1, latest 8.30.1\npnpm: OUTDATED, pinned 12.14.0, latest 12.21.0: bump\n');
  assert.equal(formatReport([{ name: 'x', status: 'ok', text: 'fine' }]).exitCode, 0);
});

test('a network failure propagates so the caller exits with 2', async () => {
  await assert.rejects(
    checkItems({
      list: parseList(LIST).value,
      readText: (file) => FILES[file],
      fetchJson: () => Promise.reject(new Error('503 from api')),
      nowMs: NOW,
    }),
    /503/,
  );
});

test('pre-releases without a hyphen (PyPI rc, alpha, beta) are not stable', () => {
  assert.equal(parseVersion('1.33.0rc1'), undefined);
  assert.equal(parseVersion('2.0.0b2'), undefined);
  assert.equal(parseVersion('1.32.0')?.join('.'), '1.32.0');
});

test('the floor of a range is its lowest lower bound, whatever the order', () => {
  assert.equal(engineFloor('<27.0.0 >=26.12.1')?.join('.'), '26.12.1');
  assert.equal(engineFloor('>= 26.12.1 < 27')?.join('.'), '26.12.1');
  assert.equal(engineFloor('>=26.13.1 >=26.12.1')?.join('.'), '26.13.1');
  assert.equal(engineFloor('26.12.1 - 26.14.0')?.join('.'), '26.12.1');
  assert.equal(engineFloor('^24.12.0 || ^26.12.1')?.join('.'), '24.12.0');
  assert.equal(engineFloor('26'), undefined);
  // An alternative without a full version leaves the floor unknown instead of being skipped.
  assert.equal(engineFloor('^26.13.1 || 24'), undefined);
});

// An organisation with an IP allow list answers 403 to the Actions token even for public releases
// (aquasecurity/trivy, 2026-11-20); the same request without the token is allowed.
const fakeFetch = (answer) => {
  const calls = [];
  const fetchImpl = (url, init) => {
    calls.push({ url, authorization: init.headers.authorization });
    return Promise.resolve(answer(calls.length));
  };
  return { calls, fetchImpl };
};
const reply = (status, body) => ({
  ok: status < 400,
  status,
  json: () => Promise.resolve(body),
  text: () => Promise.resolve(JSON.stringify(body)),
});

test('a GitHub 403 with a token is retried once without it', async () => {
  const { calls, fetchImpl } = fakeFetch((n) => (n === 1 ? reply(403, { message: 'IP allow list' }) : reply(200, [])));
  assert.deepEqual(await fetchJsonWith('token', fetchImpl)('https://api.github.com/repos/a/b/releases'), []);
  assert.deepEqual(
    calls.map((call) => call.authorization),
    ['Bearer token', undefined],
  );
});

test('a failure names the status and the message of the response', async () => {
  const { calls, fetchImpl } = fakeFetch(() => reply(403, { message: 'IP allow list enabled' }));
  await assert.rejects(fetchJsonWith(undefined, fetchImpl)('https://api.github.com/repos/a/b/releases'), /403 .*IP allow list enabled/);
  assert.equal(calls.length, 1);
});

const EOL_RELEASES = [
  { name: '26', codename: null, eolFrom: '2029-04-30', isEol: false },
  { name: '25', codename: null, eolFrom: '2026-06-01', isEol: true },
  { name: '24', codename: null, eolFrom: '2027-04-30', isEol: false },
  { name: '12', codename: 'Bookworm', eolFrom: '2028-06-30', isEol: false },
  { name: '1.5', codename: null, eolFrom: null, isEol: false },
];

const judge = (cycle, releases = EOL_RELEASES) => eolResult({ cycle, releases, nowMs: NOW, leadDays: 365, newerAfterDays: 90 });

test('a release line is found by name, codename or version prefix and judged by its end date', () => {
  assert.deepEqual(judge('26'), { status: 'ok', text: 'line 26 supported until 2029-04-30' });
  assert.equal(judge('25').status, 'outdated');
  assert.match(judge('25').text, /line 25 out of support since 2026-06-01, newest supported 26/);
  // Inside the lead time with a newer supported line: move now.
  assert.match(judge('24').text, /line 24 support ends 2027-04-30, newest supported 26/);
  assert.equal(judge('24').status, 'outdated');
  // Inside the lead time but nothing newer exists: nothing to move to yet.
  const alone = [{ name: '24', codename: null, eolFrom: '2027-04-30', isEol: false }];
  assert.deepEqual(judge('24', alone), { status: 'ok', text: 'line 24 support ends 2027-04-30, no newer supported line yet' });
  assert.deepEqual(judge('bookworm'), { status: 'ok', text: 'line 12 supported until 2028-06-30' });
  assert.deepEqual(judge('1.5.2'), { status: 'ok', text: 'line 1.5 has no announced end date' });
  const undatedEnd = [{ name: '3', codename: null, eolFrom: null, isEol: true }];
  assert.deepEqual(judge('3', undatedEnd), { status: 'outdated', text: 'line 3 out of support (no end date given)' });
  // An LTS line moves only to a newer LTS line (ClamAV 1.4 LTS, 1.5 regular, 2026-12-06).
  const clamav = [
    { name: '1.5', codename: null, isLts: false, eolFrom: null, isEol: false },
    { name: '1.4', codename: null, isLts: true, eolFrom: '2027-08-15', isEol: false },
  ];
  assert.deepEqual(judge('1.4.6', clamav), { status: 'ok', text: 'line 1.4 support ends 2027-08-15, no newer supported LTS line yet' });
  assert.equal(judge('9').status, 'unreadable');
  assert.equal(judge(undefined).status, 'unreadable');
});

/** Python 3.15, released on `released`, ahead of 3.14. */
const python = (released) => [
  { name: '3.15', codename: null, releaseDate: released, eolFrom: '2031-10-31', isEol: false },
  { name: '3.14', codename: null, releaseDate: '2025-10-07', eolFrom: '2030-10-31', isEol: false },
];
/** Node 26 LTS from `ltsFrom`, ahead of Node 24 LTS. */
const node = (ltsFrom) => [
  { name: '26', codename: null, isLts: true, releaseDate: '2026-04-21', ltsFrom, eolFrom: '2029-04-30', isEol: false },
  { name: '24', codename: null, isLts: true, releaseDate: '2025-05-06', ltsFrom: '2025-10-28', eolFrom: '2028-04-30', isEol: false },
];

test('a supported line is outdated once a newer line has been out for the wait', () => {
  // 3.15 out 37 days before NOW: libraries get time to publish builds.
  assert.deepEqual(judge('3.14', python('2026-10-09')), { status: 'ok', text: 'line 3.14 supported until 2030-10-31' });
  assert.deepEqual(judge('3.14', python('2026-07-01')), {
    status: 'outdated',
    text: 'line 3.14 still supported, but 3.15 is out since 2026-07-01, newest supported 3.15',
  });
  // A fresh newest line does not hide an older newer line that has long been out (3.13 behind 3.14).
  const three = [
    { name: '3.15', codename: null, releaseDate: '2026-10-09', eolFrom: '2031-10-31', isEol: false },
    { name: '3.14', codename: null, releaseDate: '2025-10-07', eolFrom: '2030-10-31', isEol: false },
    { name: '3.13', codename: null, releaseDate: '2024-10-07', eolFrom: '2029-10-31', isEol: false },
  ];
  assert.deepEqual(judge('3.13', three), {
    status: 'outdated',
    text: 'line 3.13 still supported, but 3.14 is out since 2025-10-07, newest supported 3.15',
  });
  // A line without an announced end is judged by its newer lines as well.
  const undated = [
    { name: '1.6', codename: null, releaseDate: '2026-01-10', eolFrom: null, isEol: false },
    { name: '1.5', codename: null, releaseDate: '2025-06-01', eolFrom: null, isEol: false },
  ];
  assert.equal(judge('1.5', undated).status, 'outdated');
  // An LTS line counts the newer LTS line from the day it became LTS, not from its first release.
  assert.equal(judge('24', node('2026-10-28')).status, 'ok');
  assert.match(judge('24', node('2026-07-28')).text, /but 26 is LTS since 2026-07-28/);
  // A regular line between two LTS lines is no move for an LTS line, however long it has been out.
  const odd = [
    { name: '25', codename: null, isLts: false, releaseDate: '2025-10-15', ltsFrom: null, eolFrom: '2027-06-01', isEol: false },
    { name: '24', codename: null, isLts: true, releaseDate: '2025-05-06', ltsFrom: '2025-10-28', eolFrom: '2028-04-30', isEol: false },
  ];
  assert.equal(judge('24', odd).status, 'ok');
});

test('an eol job reads the pinned line and asks endoflife.date', async () => {
  const list = parseList({
    items: [
      { name: 'Base image line', mechanism: 'job', check: { file: 'Dockerfile', pattern: 'FROM node:([0-9]+)', eol: 'nodejs' }, howToBump: 'move FROM to the newest LTS' },
    ],
  });
  assert.equal(list.ok, true);
  const results = await checkItems({
    list: list.value,
    readText: () => 'FROM node:25-trixie-slim',
    fetchJson: (url) =>
      Promise.resolve(url === 'https://endoflife.date/api/v1/products/nodejs' ? { result: { releases: EOL_RELEASES } } : undefined),
    nowMs: NOW,
  });
  assert.deepEqual(results.map(({ status }) => status), ['outdated']);
  assert.match(results[0].text, /out of support since 2026-06-01, newest supported 26: move FROM to the newest LTS/);
});
