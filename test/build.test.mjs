import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../scripts/build.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'rx-build-'));
const cfg = (o) => { const f = join(tmp, 'c.json'); writeFileSync(f, JSON.stringify(o)); return f; };

test('the build writes the name and address into the page and person.js', () => {
  const r = build(cfg({ name: "Ada O'Neil & Co", short: 'Ada', siteUrl: 'https://ada.example', resumeUrl: 'https://ada.example/cv' }), true);
  const html = readFileSync(join(r.out, 'index.html'), 'utf8'), person = readFileSync(join(r.out, 'person.js'), 'utf8');
  assert.ok(html.includes('https://ada.example/preview.jpg') && html.includes('canonical" href="https://ada.example/"'));
  assert.ok(html.includes("Ada O'Neil &amp; Co"));
  assert.ok(person.includes('"resumeUrl":"https://ada.example/cv"'));
});
test('quotes in a name are refused', () => { assert.throws(() => build(cfg({ name: 'A "B"', siteUrl: 'https://x.example' }), true), /not allowed/); });

test('the build refuses a bad settings file', () => {
  assert.throws(() => build(cfg({ name: '' , siteUrl: 'https://x.example'}), true), /name/);
  assert.throws(() => build(cfg({ name: 'A', siteUrl: 'http://x.example' }), true), /https/);
  assert.throws(() => build(cfg({ name: 'A — B', siteUrl: 'https://x.example' }), true), /dash/);
  assert.throws(() => build(cfg({ name: 'A', siteUrl: 'https://x.example', contentFile: 'nope.js' }), true), /not there/);
});

test('the built page has no placeholder name left', () => {
  const r = build(cfg({ name: 'Grace Hopper', short: 'Grace', siteUrl: 'https://g.example/' }), true);
  const html = readFileSync(join(r.out, 'index.html'), 'utf8');
  assert.ok(!html.includes('Your Name') && !html.includes('your-site.example'));
  assert.ok(readFileSync(join(r.out, 'person.js'), 'utf8').includes('"name":"Grace Hopper"'));
  rmSync(tmp, { recursive: true, force: true });
});
