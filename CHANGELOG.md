# Changelog

This project follows [Semantic Versioning](https://semver.org) and the
[Keep a Changelog](https://keepachangelog.com) format.

## [Unreleased]

### Fixed

- Recognize a final `skip-checks: true` or `skip-checks:true` trailer for
  `push` and `pull_request` workflows.

## [0.1.0] - 2026-12-29

### Added

- `whyrun` command that explains whether each workflow runs for `push`,
  `pull_request` and `pull_request_target`.
- Branch, tag, path and activity type filters, following GitHub's pattern rules.
- Hints for patterns that nearly match a changed file.
- Detection of `[skip ci]` and its variants in the head commit.
- `--file` to test a hypothetical change, `--expect` for scripts, `--json` output.
- JavaScript API with type definitions.
