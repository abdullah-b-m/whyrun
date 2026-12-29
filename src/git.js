import { execFileSync } from 'node:child_process';

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function tryGit(cwd, ...args) {
  try {
    return git(cwd, ...args).trim() || null;
  } catch {
    return null;
  }
}

export function repoRoot(cwd) {
  const root = tryGit(cwd, 'rev-parse', '--show-toplevel');
  if (!root) throw new Error('not inside a git repository');
  return root;
}

const exists = (cwd, ref) => tryGit(cwd, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`) !== null;

export const currentBranch = (cwd) => tryGit(cwd, 'symbolic-ref', '--quiet', '--short', 'HEAD');

/** The remote's default branch as a ref, falling back to common local names. */
export function defaultBase(cwd) {
  const remoteHead = tryGit(cwd, 'symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD');
  return [remoteHead, 'origin/main', 'origin/master', 'main', 'master'].find((ref) => ref && exists(cwd, ref)) ?? null;
}

/** What the remote already has: the upstream branch, or the fork point for a new branch. */
export function pushBase(cwd, head) {
  const upstream = tryGit(cwd, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}');
  if (upstream && exists(cwd, upstream)) return upstream;
  const base = defaultBase(cwd);
  return base && tryGit(cwd, 'merge-base', base, head);
}

/** Pull requests compare from the merge base (three dots); pushes compare directly (two dots). */
export function changedFiles(cwd, base, head, { mergeBase }) {
  for (const ref of [base, head]) {
    if (!exists(cwd, ref)) throw new Error(`"${ref}" is not a commit in this repository`);
  }
  const range = `${base}${mergeBase ? '...' : '..'}${head}`;
  return git(cwd, 'diff', '--name-only', '--no-renames', '-z', range, '--').split('\0').filter(Boolean);
}

export const commitMessage = (cwd, ref) => tryGit(cwd, 'log', '-1', '--format=%B', '--end-of-options', ref) ?? '';
