import assert from 'node:assert/strict';
import test from 'node:test';
import { compilePattern, matchPatterns, PatternError } from '../src/index.js';

// Examples from GitHub's "Filter pattern cheat sheet".
const CASES = [
  ['feature/*', ['feature/my-branch'], ['feature/a/b', 'feature']],
  ['feature/**', ['feature/beta-a/my-branch', 'feature/your-branch'], ['features/x']],
  ['*', ['main', 'README.md'], ['a/b']],
  ['**', ['all/the/branches', 'x'], []],
  ['*feature', ['mona-feature', 'feature', 'ver-10-feature'], ['feature-x']],
  ['v2*', ['v2', 'v2.0', 'v2.9'], ['v3']],
  ['v[12].[0-9]+.[0-9]+', ['v1.10.1', 'v2.0.0'], ['v3.0.0', 'v1.0', 'v1x0x0']],
  ['*.jsx?', ['page.js', 'page.jsx'], ['page.jsxx', 'src/page.js']],
  ['*.js', ['app.js'], ['src/app.js']],
  ['**.js', ['index.js', 'js/index.js', 'src/js/app.js'], ['index.ts']],
  ['docs/*', ['docs/README.md'], ['docs/a/b.md']],
  ['docs/**', ['docs/README.md', 'docs/mona/octocat.txt'], ['src/docs/a']],
  ['docs/**/*.md', ['docs/README.md', 'docs/mona/hello-world.md', 'docs/a/markdown/file.md'], ['docs/a.txt']],
  ['**/docs/**', ['docs/hello.md', 'dir/docs/my-file.txt', 'space/docs/plan/space.doc'], ['mydocs/a']],
  ['**/README.md', ['README.md', 'js/README.md'], ['js/xREADME.md']],
  ['**/*src/**', ['a/src/app.js', 'my-src/code/js/app.js'], ['a/srcs/app.js']],
  ['**/*-post.md', ['my-post.md', 'path/their-post.md'], ['post.md']],
  ['**/migrate-*.sql', ['migrate-10909.sql', 'db/migrate-v1.0.sql', 'db/sept/migrate-v1.sql'], ['db/m.sql']],
];

for (const [pattern, yes, no] of CASES) {
  test(`pattern ${pattern}`, () => {
    const regex = compilePattern(pattern);
    for (const value of yes) assert.ok(regex.test(value), `should match ${value}`);
    for (const value of no) assert.ok(!regex.test(value), `should not match ${value}`);
  });
}

test('the last matching pattern wins', () => {
  assert.deepEqual(matchPatterns(['*.md', '!README.md'], 'README.md'), { included: false, pattern: '!README.md' });
  assert.deepEqual(matchPatterns(['*.md', '!README.md', 'README*'], 'README.md'), { included: true, pattern: 'README*' });
  assert.deepEqual(matchPatterns(['*.md'], 'a.txt'), { included: false, pattern: null });
});

test('escapes and regex characters are literal', () => {
  assert.ok(compilePattern('a\\*b').test('a*b'));
  assert.ok(!compilePattern('a\\*b').test('axb'));
  assert.ok(compilePattern('app/(group)/{x}.ts').test('app/(group)/{x}.ts'));
});

test('malformed patterns are rejected', () => {
  for (const bad of ['?x', '+x', 'a++', '[abc', '[]', '[z-a]']) {
    assert.throws(() => compilePattern(bad), PatternError, bad);
  }
});

test('repeated wildcards stay fast', () => {
  const started = performance.now();
  compilePattern('*+*+*+*+*+x').test('a'.repeat(60));
  assert.ok(performance.now() - started < 1000);
});
