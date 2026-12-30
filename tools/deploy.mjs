// Puts the built game online: commits dist/ to the gh-pages branch and pushes it. `npm run deploy` builds first.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!existsSync('dist/index.html')) throw new Error('dist/ is missing. Run npm run deploy, which builds it first.');
const env = { ...process.env, GIT_INDEX_FILE: join(tmpdir(), `seep-pages-${process.pid}`) }; // a separate index, so your own staged files are left alone
const git = (...a) => execFileSync('git', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const parent = git('ls-remote', 'origin', 'refs/heads/gh-pages').split('\t')[0];
if (parent) git('fetch', '-q', 'origin', 'gh-pages');
git('--work-tree=dist', 'add', '-A', '-f', '.');
const commit = git('commit-tree', git('write-tree'), '-m', 'Publish the game', ...(parent ? ['-p', parent] : []));
git('push', '-q', 'origin', `${commit}:refs/heads/gh-pages`);
console.log('Pushed. GitHub Pages usually updates within a minute or two.');
