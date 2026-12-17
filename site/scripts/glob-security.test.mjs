import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { minify } from '@node-minify/core';

test('the minifier no longer depends on the standalone glob CLI', async () => {
  const lock = JSON.parse(await readFile(new URL('../package-lock.json', import.meta.url), 'utf8'));
  for (const name of ['@node-minify/core', '@node-minify/utils']) {
    const entry = lock.packages['node_modules/' + name];
    assert.ok(entry, name + ' must be present in the locked minifier graph');
    assert.equal(entry.dependencies?.glob, undefined, name + ' must not depend on the standalone glob CLI');
  }
});

for (const inputKind of ['string', 'array']) {
  test('the minifier expands ' + inputKind + ' wildcard input through its public API', async t => {
    const scratch = await mkdtemp(path.join(os.tmpdir(), 'near-minifier-input-'));
    t.after(() => rm(scratch, { recursive: true, force: true }));
    const first = 'const first = 1;';
    const second = 'const second = 2;';
    await writeFile(path.join(scratch, 'first.js'), first);
    await writeFile(path.join(scratch, 'with space.js'), second);
    await writeFile(path.join(scratch, 'excluded.txt'), 'excluded');
    const pattern = path.join(scratch, '*.js');
    const output = path.join(scratch, 'bundle.txt');
    const included = [];
    await minify({
      input: inputKind === 'array' ? [pattern] : pattern,
      output,
      compressor: async ({ content }) => {
        included.push(String(content));
        return { code: 'synthetic bundle' };
      },
    });
    const content = included.join('\n');
    assert.ok(content.includes(first));
    assert.ok(content.includes(second));
    assert.ok(!content.includes('excluded'));
    assert.equal(await readFile(output, 'utf8'), 'synthetic bundle');
  });
}
