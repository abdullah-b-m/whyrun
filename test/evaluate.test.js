import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluate, findSkipToken, parseWorkflow } from '../src/index.js';

const decide = (yaml, context) => evaluate(parseWorkflow(yaml), {
  event: 'pull_request', branch: 'main', files: ['src/app.js'], ...context,
});
const on = (event, body) => `on:\n  ${event}:\n${body.map((line) => `    ${line}`).join('\n')}\n`;

test('all forms of "on" are understood', () => {
  for (const yaml of ['on: push', 'on: [push, pull_request]', 'on:\n  push:', '"on": push']) {
    assert.equal(decide(yaml, { event: 'push' }).status, 'run', yaml);
  }
  assert.throws(() => parseWorkflow('jobs: {}'), /no "on" key/);
  assert.throws(() => parseWorkflow('on: [push'), /invalid YAML/);
});

test('an event that is not listed is skipped', () => {
  const result = decide('on: push');
  assert.equal(result.status, 'skip');
  assert.match(result.reason, /listens to: push/);
});

test('paths needs one accepted file and names the deciding pattern', () => {
  const yaml = on('pull_request', ['paths: ["src/**", "!src/docs/**"]']);
  assert.match(decide(yaml, { files: ['x.md', 'src/a.js'] }).reason, /src\/a\.js matches "src\/\*\*"/);
  const skipped = decide(yaml, { files: ['src/docs/a.md', 'x.md'] });
  assert.equal(skipped.status, 'skip');
  assert.deepEqual(skipped.files.map((file) => file.pattern), ['!src/docs/**', null]);
});

test('paths-ignore skips only when every file is ignored', () => {
  const yaml = on('pull_request', ['paths-ignore: ["docs/**"]']);
  assert.equal(decide(yaml, { files: ['docs/a.md'] }).status, 'skip');
  assert.equal(decide(yaml, { files: ['docs/a.md', 'src/a.js'] }).status, 'run');
});

test('branch filters accept lists, strings and exclusions', () => {
  assert.equal(decide(on('push', ['branches: main']), { event: 'push' }).status, 'run');
  const yaml = on('push', ['branches: ["releases/**", "!releases/**-alpha"]']);
  assert.equal(decide(yaml, { event: 'push', branch: 'releases/10' }).status, 'run');
  assert.match(decide(yaml, { event: 'push', branch: 'releases/10-alpha' }).reason, /excluded by/);
  assert.match(decide(on('pull_request', ['branches-ignore: [main]'])).reason, /base branch "main" is ignored/);
});

test('tag and branch filters do not leak into each other', () => {
  const tags = on('push', ['tags: ["v*"]']);
  const branches = on('push', ['branches: [main]']);
  assert.equal(decide(tags, { event: 'push' }).status, 'skip');
  assert.equal(decide(tags, { event: 'push', tag: 'v1' }).status, 'run');
  assert.equal(decide(branches, { event: 'push', tag: 'v1' }).status, 'skip');
});

test('path filters are not evaluated for tags', () => {
  const yaml = on('push', ['paths: ["docs/**"]']);
  assert.equal(decide(yaml, { event: 'push', tag: 'v1', files: [] }).status, 'run');
});

test('pull request activity types', () => {
  assert.equal(decide('on: pull_request', { type: 'labeled' }).status, 'skip');
  const yaml = on('pull_request', ['types: [labeled]']);
  assert.equal(decide(yaml, { type: 'labeled' }).status, 'run');
  assert.match(decide(yaml).reason, /activity type "synchronize"/);
});

test('skip instructions apply to push and pull_request, not pull_request_target', () => {
  const message = 'docs: typo [skip ci]';
  assert.equal(decide('on: push', { event: 'push', message }).status, 'skip');
  assert.equal(decide('on: pull_request', { message }).status, 'skip');
  assert.equal(decide('on: pull_request_target', { event: 'pull_request_target', message }).status, 'run');
});

test('skip-checks is the final trailer for push and pull_request', () => {
  for (const token of ['skip-checks:true', 'skip-checks: true']) {
    const message = `docs: update examples\n\n\n${token}\n`;
    assert.equal(findSkipToken(message), token);
    assert.equal(decide('on: push', { event: 'push', message }).status, 'skip');
    assert.equal(decide('on: pull_request', { message }).status, 'skip');
    assert.equal(decide('on: pull_request_target', { event: 'pull_request_target', message }).status, 'run');
  }
  assert.equal(findSkipToken('docs\r\n\r\n\r\nRefs: #42\r\nskip-checks: true\r\n'), 'skip-checks: true');
});

test('a mention outside the final trailer position does not skip a workflow', () => {
  for (const message of [
    'Explain skip-checks: true',
    'docs\n\nskip-checks: true',
    'docs\n\n\nBody text\nskip-checks: true',
    'docs\n\n\nskip-checks: true\nRefs: #42',
    'docs\n\n\nskip-checks: false',
  ]) assert.equal(findSkipToken(message), null, message);
});

test('contradictory or broken filters are invalid', () => {
  assert.equal(decide(on('pull_request', ['paths: [a]', 'paths-ignore: [b]'])).status, 'invalid');
  assert.equal(decide(on('pull_request', ['paths: ["!a"]'])).status, 'invalid');
  assert.equal(decide(on('pull_request', ['paths: ["[a"]'])).status, 'invalid');
});

test('hints explain common pattern mistakes', () => {
  const hint = (pattern, file) =>
    decide(on('pull_request', [`paths: ["${pattern}"]`]), { files: [file] }).hints[0];
  assert.match(hint('*.js', 'src/app.js'), /"\*\*\/\*\.js" would match/);
  assert.match(hint('src/', 'src/app.js'), /"src\/\*\*" would match/);
  assert.match(hint('./src/**', 'src/app.js'), /starts with "\/" or .*"src\/\*\*" would match/);
  assert.match(hint('src', 'src/app.js'), /"src\/\*\*" would match/);
  assert.match(hint('src/*', 'src/a/b.js'), /"src\/\*\*" would match/);
  assert.equal(hint('docs/**', 'src/app.js'), undefined);
});

test('no hint for a pattern that works but was overruled by an exclusion', () => {
  const yaml = on('pull_request', ['paths: ["docs/**", "!docs/drafts/**"]']);
  assert.deepEqual(decide(yaml, { files: ['docs/drafts/plan.md'] }).hints, []);
});
