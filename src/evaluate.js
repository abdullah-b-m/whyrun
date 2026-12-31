import { compilePatterns, matchPatterns } from './pattern.js';

export const SUPPORTED_EVENTS = ['push', 'pull_request', 'pull_request_target'];

const DEFAULT_PR_TYPES = ['opened', 'synchronize', 'reopened'];
const SKIP_TOKENS = ['[skip ci]', '[ci skip]', '[no ci]', '[skip actions]', '[actions skip]'];

const run = (reason, extra) => ({ status: 'run', reason, ...extra });
const skip = (reason, extra) => ({ status: 'skip', reason, ...extra });
const invalid = (reason) => ({ status: 'invalid', reason });

/** Return the skip instruction in a commit message, if there is one. */
export function findSkipToken(message = '') {
  const token = SKIP_TOKENS.find((token) => message.includes(token));
  if (token) return token;

  // Two empty lines separate the trailer block from the body. Only the last trailer can skip checks.
  const trailers = /(?:\r?\n){3}(?:[A-Za-z0-9-]+:[^\r\n]*\r?\n)*(skip-checks: ?true)$/;
  return trailers.exec(message.trimEnd())?.[1] ?? null;
}

/**
 * Decide whether a workflow runs.
 * @param {{ events: Record<string, object> }} workflow
 * @param {{ event: string, branch?: string, tag?: string, type?: string,
 *           files?: string[], message?: string }} context
 *   `branch` is the pushed branch for push, and the base branch for pull requests.
 */
export function evaluate(workflow, context) {
  const { event, branch, tag, type = 'synchronize', files = [], message } = context;
  if (!SUPPORTED_EVENTS.includes(event)) throw new Error(`unsupported event "${event}"`);

  if (!Object.hasOwn(workflow.events, event)) {
    const listed = Object.keys(workflow.events).join(', ') || 'nothing';
    return skip(`not triggered by ${event} (listens to: ${listed})`);
  }
  const filters = workflow.events[event];

  const problem = findProblem(filters);
  if (problem) return invalid(problem);

  const token = event !== 'pull_request_target' && findSkipToken(message);
  if (token) return skip(`the head commit message contains ${token}`);

  if (event !== 'push') {
    const types = filters.types ?? DEFAULT_PR_TYPES;
    if (!types.includes(type)) {
      return skip(`activity type "${type}" is not one of: ${types.join(', ')}`);
    }
  }

  const refSkip = event === 'push' && tag ? checkTag(filters, tag) : checkBranch(filters, event, branch);
  if (refSkip) return refSkip;
  if (event === 'push' && tag) return run(`tag "${tag}" is accepted (path filters do not apply to tags)`);

  return checkPaths(filters, files);
}

function findProblem(filters) {
  for (const key of ['branches', 'tags', 'paths']) {
    const list = filters[key];
    if (list && filters[`${key}-ignore`]) {
      return `"${key}" and "${key}-ignore" cannot be used together for one event`;
    }
    if (list?.length && list.every((pattern) => pattern.startsWith('!'))) {
      return `"${key}" has only "!" patterns; at least one positive pattern is required`;
    }
    try {
      compilePatterns([...(list ?? []), ...(filters[`${key}-ignore`] ?? [])]);
    } catch (error) {
      return error.message;
    }
  }
  return null;
}

function checkRef(filters, key, label, value) {
  if (filters[key]) {
    const { included, pattern } = matchPatterns(filters[key], value);
    if (included) return null;
    return skip(pattern
      ? `${label} "${value}" is excluded by "${pattern}" in ${key}`
      : `${label} "${value}" matches nothing in ${key}: ${filters[key].join(', ')}`);
  }
  const ignore = filters[`${key}-ignore`];
  if (ignore) {
    const { included, pattern } = matchPatterns(ignore, value);
    if (included) return skip(`${label} "${value}" is ignored by "${pattern}" in ${key}-ignore`);
  }
  return null;
}

const has = (filters, key) => Boolean(filters[key] || filters[`${key}-ignore`]);

function checkBranch(filters, event, branch) {
  if (event === 'push' && has(filters, 'tags') && !has(filters, 'branches')) {
    return skip('push has only tag filters, so branch pushes do not trigger it');
  }
  return checkRef(filters, 'branches', event === 'push' ? 'branch' : 'base branch', branch);
}

function checkTag(filters, tag) {
  if (has(filters, 'branches') && !has(filters, 'tags')) {
    return skip('push has only branch filters, so tag pushes do not trigger it');
  }
  return checkRef(filters, 'tags', 'tag', tag);
}

function checkPaths(filters, files) {
  const key = filters.paths ? 'paths' : filters['paths-ignore'] ? 'paths-ignore' : null;
  if (!key) return run('no path filter, so any change triggers it');

  const patterns = filters[key];
  const decisions = files.map((file) => ({ file, ...matchPatterns(patterns, file) }));

  if (key === 'paths') {
    const hit = decisions.find((decision) => decision.included);
    if (hit) return run(`${hit.file} matches "${hit.pattern}" in paths`, { files: decisions });
    const reason = files.length ? 'no changed file is accepted by paths' : 'no files changed';
    return skip(reason, { files: decisions, hints: findHints(patterns, files) });
  }

  const kept = decisions.find((decision) => !decision.included);
  if (kept) return run(`${kept.file} is not covered by paths-ignore`, { files: decisions });
  return skip(files.length ? 'every changed file is covered by paths-ignore' : 'no files changed', { files: decisions });
}

/** Suggest a fix when a changed file would match a small correction of a pattern. */
export function findHints(patterns, files) {
  const hints = [];
  for (const pattern of patterns) {
    if (pattern.startsWith('!')) continue;
    // A pattern that already matches something was overruled, not mistyped.
    if (files.some((file) => matchPatterns([pattern], file).included)) continue;
    for (const [fixed, why] of corrections(pattern)) {
      const file = files.find((candidate) => matchPatterns([fixed], candidate).included);
      if (!file) continue;
      hints.push(`"${pattern}" ${why}. "${fixed}" would match ${file}`);
      break;
    }
  }
  return hints;
}

function* corrections(pattern) {
  const bare = pattern.replace(/^\.?\/+/, '');
  if (bare !== pattern && bare) {
    yield [bare, 'starts with "/" or "./", but changed paths do not'];
  } else if (pattern.endsWith('/')) {
    yield [`${pattern}**`, 'ends with a slash, so it matches no file'];
  } else if (!pattern.includes('/')) {
    yield [`**/${pattern}`, 'only matches at the repository root'];
    yield [`${pattern}/**`, 'matches only that exact path, not what is inside it'];
  } else if (pattern.endsWith('/*')) {
    yield [`${pattern}*`, 'does not match files in subdirectories'];
  } else if (!pattern.endsWith('**')) {
    yield [`${pattern}/**`, 'matches only that exact path, not what is inside it'];
  }
}
