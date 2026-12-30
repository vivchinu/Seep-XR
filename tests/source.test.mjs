import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const files = readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.js')).map((f) => `src/${f.replaceAll('\\', '/')}`);

test('every source file parses', () => { for (const f of files) execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f), stdio: ['pipe', 'ignore', 'pipe'] }); });

test('no comment hides code that was meant to run', () => { // lines here are long: a // in the middle of one silently switches off the rest
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const m = line.match(/(?<![:'"`\\])\/\/(.*)$/); if (!m) return; assert.ok(!/;\s*$|\{\s*$|\b(const|let) \w+ =|=>\s*[{(]/.test(m[1]), `${f}:${i + 1} has code after a comment: ${m[1].slice(0, 120)}`);
  });
});
