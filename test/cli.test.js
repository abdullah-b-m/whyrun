import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { main } from '../src/cli.js';

function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'whyrun-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', [
    '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args,
  ], { cwd, stdio: 'pipe' });
  const commit = (files, message = 'change') => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, path)), { recursive: true });
      writeFileSync(join(cwd, path), text);
    }
    git('add', '-A');
    git('commit', '-m', message);
  };
  const run = (...args) => {
    const out = [];
    const err = [];
    const code = main(args, { cwd, out: (line) => out.push(line), err: (line) => err.push(line) });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };
  git('init', '-b', 'main');
  commit({
    '.github/workflows/ci.yml': 'name: CI\non:\n  pull_request:\n    paths: ["*.js"]\n',
    '.github/workflows/docs.yml': 'name: Docs\non:\n  pull_request:\n    paths: ["docs/**"]\n  push:\n    branches: [main]\n',
  });
  git('switch', '-c', 'feature');
  return { git, commit, run };
}

test('explains a pull request from the merge base', (t) => {
  const { git, commit, run } = repo(t);
  commit({ 'src/app.js': '1' });
  git('switch', 'main');
  commit({ 'docs/later.md': 'landed on main after the branch was cut' });
  git('switch', 'feature');

  const { code, out } = run();
  assert.equal(code, 0);
  assert.match(out, /pull_request into main, 1 changed file\n/);
  assert.match(out, /SKIP\s+\.github\/workflows\/ci\.yml/);
  assert.match(out, /hint: "\*\.js" only matches at the repository root/);
  assert.match(out, /0 will run, 2 will not/);
});

test('non-ASCII paths are read correctly', (t) => {
  const { commit, run } = repo(t);
  commit({ 'docs/café.md': '1' });
  assert.match(run('docs.yml').out, /docs\/café\.md matches "docs\/\*\*"/);
});

test('push uses the pushed branch', (t) => {
  const { commit, run } = repo(t);
  commit({ 'docs/a.md': '1' });
  assert.match(run('-e', 'push', 'docs.yml').out, /branch "feature" matches nothing in branches: main/);
  assert.match(run('-e', 'push', '--branch', 'main', 'docs.yml').out, /1 will run/);
});

test('--file, --json and --expect', (t) => {
  const { run } = repo(t);
  const { context, results } = JSON.parse(run('--json', '-f', 'docs/a.md').out);
  assert.deepEqual(context.files, ['docs/a.md']);
  assert.deepEqual(results.map((result) => result.status), ['skip', 'run']);
  assert.equal(run('-f', 'docs/a.md', '--expect', 'docs.yml').code, 0);
  const missed = run('-f', 'docs/a.md', '--expect', 'ci.yml');
  assert.equal(missed.code, 1);
  assert.match(missed.err, /expected to run but will not: ci\.yml/);
});

test('[skip ci] in the head commit is reported', (t) => {
  const { commit, run } = repo(t);
  commit({ 'docs/a.md': '1' }, 'docs [skip ci]');
  assert.match(run('docs.yml').out, /contains \[skip ci\]/);
});

test('one broken workflow does not hide the others', (t) => {
  const { commit, run } = repo(t);
  commit({ '.github/workflows/bad.yml': 'on: [push', 'docs/a.md': '1' });
  const { code, out } = run();
  assert.equal(code, 0);
  assert.match(out, /INVALID \.github\/workflows\/bad\.yml/);
  assert.match(out, /1 will run/);
});

test('mistakes exit 2 with a message', (t) => {
  const { run } = repo(t);
  for (const args of [['--nope'], ['-e', 'schedule'], ['missing.yml'], ['--base', 'nope'], ['--base=--output=x']]) {
    const { code, err } = run(...args);
    assert.equal(code, 2, args.join(' '));
    assert.match(err, /^whyrun: /);
  }
});

test('--help and --version', (t) => {
  const { run } = repo(t);
  assert.match(run('--help').out, /Usage/);
  assert.match(run('--version').out, /^\d+\.\d+\.\d+$/);
});
