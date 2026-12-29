# Contributing

Bug reports, documentation fixes and code are all welcome. For anything larger
than a small fix, open an issue first so we can agree on the approach.

## Setup

You need Node.js 22 or newer and git.

```bash
git clone https://github.com/abdullah-b-m/whyrun.git
cd whyrun
npm install
npm test
```

Run your local copy inside any repository with
`node /path/to/whyrun/bin/whyrun.js`.

## Where things are

| File | Responsibility |
| --- | --- |
| `src/pattern.js` | Turns a GitHub filter pattern into a regular expression |
| `src/workflow.js` | Reads the `on` block of a workflow file |
| `src/evaluate.js` | Decides run or skip, and produces the reason and hints |
| `src/git.js` | Finds the base, changed files and commit message |
| `src/report.js` | Formats results for people |
| `src/cli.js` | Parses options and connects the pieces |

`pattern.js` and `evaluate.js` do no I/O. Please keep it that way: it makes
rules easy to test and lets other tools use them.

## Changing a rule

The tool is only useful if it agrees with GitHub. A change to how something is
evaluated needs evidence: a link to the GitHub documentation, or to a public
workflow run that shows the behavior. If the two disagree, the run wins.

## Pull requests

1. Create a branch from `main`.
2. Add a test that fails without your change.
3. Run `npm test`.
4. Add a line to `CHANGELOG.md` under an `Unreleased` heading if users will notice.
5. Open the pull request and explain why the change is needed.

Keep each pull request to one topic. New runtime dependencies need a strong
reason; there is currently one, a YAML parser.

Using AI tools is fine, but you must understand and have tested what you submit.

New here? Look for issues labeled `good first issue`.

## Releasing (maintainers)

Update the version with `npm version <patch|minor|major>`, finish the changelog,
push with `--follow-tags`, run `npm publish`, then create the GitHub release.
