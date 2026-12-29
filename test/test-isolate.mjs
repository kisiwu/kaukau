import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'kaukau-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, 'test.cjs');
const config = join(dir, 'config.json');
const preload = join(dir, 'preload.mjs');
writeFileSync(file, "it('runs', () => console.log('PID:', process.pid, !!globalThis.preloaded));");
writeFileSync(preload, 'await Promise.resolve(); globalThis.preloaded = true;');

function run(isolate, ...flags) {
  writeFileSync(config, JSON.stringify({ isolate }));
  const args = ['lib/bin/kaukau.js', '--file', file, '--config', config, ...flags];
  const { pid, status, stdout, stderr } = spawnSync(process.execPath, args, {
    cwd: new URL('../', import.meta.url), encoding: 'utf8'
  });
  assert.equal(status, 0, stderr);
  const output = stdout.match(/PID: (\d+) (true|false)/);
  assert.ok(output, stdout);
  return { isolated: Number(output[1]) !== pid, preloaded: output[2] === 'true' };
}

test('CLI isolation flags take precedence over the config', () => {
  assert.equal(run(undefined, '--no-isolate').isolated, false);
  assert.equal(run(true, '--no-isolate').isolated, false);
  assert.equal(run(false, '--isolate').isolated, true);
});

test('an isolated test receives asynchronous --import modules', () => {
  const url = pathToFileURL(preload).href;
  assert.deepEqual(run(undefined, '--isolate', '--import', url), { isolated: true, preloaded: true });
  assert.deepEqual(run(true, '--import', url), { isolated: true, preloaded: true });
});
