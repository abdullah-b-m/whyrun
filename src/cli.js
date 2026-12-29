import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { evaluate, SUPPORTED_EVENTS } from './evaluate.js';
import * as git from './git.js';
import { formatReport } from './report.js';
import { parseWorkflow } from './workflow.js';

const HELP = `whyrun: explain which GitHub Actions workflows a change will trigger

Usage
  whyrun [options] [workflow...]

Options
  -e, --event <name>    pull_request (default), push or pull_request_target
  -b, --base <ref>      compare against this ref (default: detected from the remote)
      --head <ref>      commit to evaluate (default: HEAD)
      --branch <name>   branch the filters see: the pushed branch, or the PR base
      --tag <name>      evaluate a tag push
      --type <name>     pull request activity type (default: synchronize)
  -f, --file <path>     pretend this file changed instead of reading git (repeatable)
      --expect <file>   exit 1 unless this workflow runs (repeatable)
      --json            print machine-readable output
  -v, --version
  -h, --help

Exit codes
  0  evaluated     1  an --expect workflow would not run     2  error`;

const OPTIONS = {
  event: { type: 'string', short: 'e' },
  base: { type: 'string', short: 'b' },
  head: { type: 'string', default: 'HEAD' },
  branch: { type: 'string' },
  tag: { type: 'string' },
  type: { type: 'string' },
  file: { type: 'string', short: 'f', multiple: true },
  expect: { type: 'string', multiple: true, default: [] },
  json: { type: 'boolean', default: false },
  version: { type: 'boolean', short: 'v' },
  help: { type: 'boolean', short: 'h' },
};

/** Run the CLI. Returns the exit code instead of exiting, so it can be tested. */
export function main(argv, { cwd = process.cwd(), out = console.log, err = console.error, color = false } = {}) {
  try {
    const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
    if (values.help) return out(HELP), 0;
    if (values.version) {
      const manifest = new URL('../package.json', import.meta.url);
      return out(JSON.parse(readFileSync(manifest, 'utf8')).version), 0;
    }

    const root = git.repoRoot(cwd);
    const context = buildContext(root, values);
    const names = selectWorkflows(root, positionals, values.expect);
    const results = names.map((name) => evaluateFile(root, name, context));

    out(values.json
      ? JSON.stringify({ context, results }, null, 2)
      : formatReport({ context, results }, { color }));

    const missed = values.expect.filter(
      (name) => results.find((result) => basename(result.file) === basename(name)).status !== 'run',
    );
    if (missed.length) err(`whyrun: expected to run but will not: ${missed.join(', ')}`);
    return missed.length ? 1 : 0;
  } catch (error) {
    err(`whyrun: ${error.message}`);
    return 2;
  }
}

function buildContext(root, options) {
  const event = options.event ?? (options.tag ? 'push' : 'pull_request');
  if (!SUPPORTED_EVENTS.includes(event)) {
    throw new Error(`unsupported event "${event}" (use ${SUPPORTED_EVENTS.join(', ')})`);
  }
  if (options.tag && event !== 'push') throw new Error('--tag only applies to push');

  const isPush = event === 'push';
  const context = { event, message: git.commitMessage(root, options.head) };
  if (options.tag) return { ...context, tag: options.tag, files: [] };

  const base = options.base ?? (isPush && !options.file ? git.pushBase(root, options.head) : git.defaultBase(root));
  if (!base && !options.file) throw new Error('could not detect a base to compare with; pass --base <ref>');

  context.branch = options.branch ?? (isPush ? git.currentBranch(root) : base?.replace(/^origin\//, ''));
  if (!context.branch) throw new Error('could not detect the branch; pass --branch <name>');
  if (!isPush) context.type = options.type ?? 'synchronize';
  context.files = options.file ?? git.changedFiles(root, base, options.head, { mergeBase: !isPush });
  return context;
}

function selectWorkflows(root, wanted, expected) {
  const dir = join(root, '.github', 'workflows');
  const all = existsSync(dir) ? readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort() : [];
  if (!all.length) throw new Error('no workflow files in .github/workflows');
  const selected = [...wanted, ...expected].map((path) => basename(path));
  for (const name of selected) {
    if (!all.includes(name)) throw new Error(`no workflow named "${name}" (found: ${all.join(', ')})`);
  }
  return wanted.length ? all.filter((name) => selected.includes(name)) : all;
}

function evaluateFile(root, name, context) {
  const file = `.github/workflows/${name}`;
  try {
    const workflow = parseWorkflow(readFileSync(join(root, file), 'utf8'));
    return { file, name: workflow.name, ...evaluate(workflow, context) };
  } catch (error) {
    return { file, name: null, status: 'invalid', reason: error.message };
  }
}
