# whyrun

**Why didn't my workflow run?** `whyrun` tells you which GitHub Actions
workflows a change will trigger, and which filter decided it, before you push.

[![CI](https://github.com/abdullah-b-m/whyrun/actions/workflows/ci.yml/badge.svg)](https://github.com/abdullah-b-m/whyrun/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

```text
$ whyrun
pull_request into main, 2 changed files

– SKIP    .github/workflows/docs.yml
          no changed file is accepted by paths
            docs/drafts/plan.md: matched by "!docs/drafts/**"
            src/api/users.js: no pattern matched
✓ RUN     .github/workflows/lint.yml
          no path filter, so any change triggers it
– SKIP    .github/workflows/test.yml
          no changed file is accepted by paths
            docs/drafts/plan.md: no pattern matched
            src/api/users.js: no pattern matched
          hint: "*.js" only matches at the repository root. "**/*.js" would match src/api/users.js

1 will run, 2 will not
```

When a filter doesn't match, GitHub shows nothing: no run and no message. If the
workflow is a required check, the pull request waits forever. GitHub's patterns
also differ from the globs you know: `*.js` matches only the repository root, and
`?` means "the previous character is optional".

## Install

Needs Node.js 22 or newer and git.

```bash
npx github:abdullah-b-m/whyrun
```

Or install the command:

```bash
npm install --global github:abdullah-b-m/whyrun
```

It reads your local repository. It needs no token and makes no network requests.

## Usage

Run it on a branch to see what a pull request would trigger:

```bash
whyrun                              # every workflow
whyrun test.yml                     # just one
whyrun --event push --branch main   # after merging
whyrun --tag v1.2.0                 # a tag push
whyrun --file src/api/users.js      # a change you haven't made
```

Only committed changes count, because that is what GitHub sees.

| Option | Meaning |
| --- | --- |
| `-e, --event <name>` | `pull_request` (default), `push` or `pull_request_target` |
| `-b, --base <ref>` | Compare against this ref. Detected from the remote by default |
| `--head <ref>` | Commit to evaluate. Default `HEAD` |
| `--branch <name>` | Branch the filters see: the pushed branch, or the pull request's base |
| `--tag <name>` | Evaluate a tag push |
| `--type <name>` | Pull request activity type. Default `synchronize` |
| `-f, --file <path>` | Pretend this file changed instead of reading git. Repeatable |
| `--expect <file>` | Exit 1 unless this workflow runs. Repeatable |
| `--json` | Machine-readable output |

### Guard a filter in a script

This fails if someone edits `deploy.yml` so that source changes stop triggering it:

```bash
whyrun --event push --branch main --file src/index.js --expect deploy.yml
```

Exit codes: `0` evaluated, `1` an expected workflow would not run, `2` error.

### From JavaScript

```js
import { evaluate, matchPatterns, parseWorkflow } from 'whyrun';

matchPatterns(['docs/**', '!docs/drafts/**'], 'docs/drafts/plan.md');
// { included: false, pattern: '!docs/drafts/**' }

evaluate(parseWorkflow(yamlText), {
  event: 'pull_request',
  branch: 'main',
  files: ['src/index.js'],
});
// { status: 'run', reason: '...' }
```

## What it checks

- `branches`, `tags`, `paths` and their `-ignore` forms, with `!` exclusions in order
- Pull request activity `types`
- `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]` and `[actions skip]` in the head commit
- A final [`skip-checks:true` or `skip-checks: true` trailer](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs)
  in a trailer block preceded by two empty lines. For any preceding trailers,
  `whyrun` recognizes only single lines like `Refs: #42`, with the colon
  immediately after a key made of ASCII letters, digits or hyphens.
- Filters GitHub rejects, such as `paths` together with `paths-ignore`

The pattern tests use the examples from GitHub's
[filter pattern cheat sheet](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#filter-pattern-cheat-sheet).

## Limits

A "run" answer means the trigger matches. The workflow can still be held back by
things outside its `on` block. `whyrun` does not look at:

- job or step `if` conditions
- disabled workflows, approval for first-time contributors, or merge conflicts
- GitHub's limits for very large changes (3,000 files or 1,000 commits)
- other events, such as `schedule` or `workflow_run`

Renamed files count as both the old and the new path, which may differ from GitHub.
For `pull_request_target`, GitHub reads the workflow from the base branch;
`whyrun` reads your working copy.

If it disagrees with GitHub, please
[open an issue](https://github.com/abdullah-b-m/whyrun/issues/new/choose).

## Related tools

- [act](https://github.com/nektos/act) runs workflows locally
- [actionlint](https://github.com/rhysd/actionlint) finds mistakes in workflow files
- [prepush](https://github.com/4rivappa/prepush) lists workflows matching your latest commit

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [roadmap](ROADMAP.md).

## License

[MIT](LICENSE)
