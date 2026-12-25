# Contributing

[English](CONTRIBUTING.md) | [日本語](CONTRIBUTING.ja.md)

This project follows a unified development workflow shared across the
maintainer's repositories.

## Development workflow

1. **Open an issue first.** Every change starts with an issue (use the
   issue templates). Describe the purpose, the planned work, and the
   definition of done.
2. **Create a branch from `main`** named `<type>/<issue-number>-<slug>`,
   e.g. `feat/12-test-command`, `fix/9-summary-resend`, `docs/3-readme`.
3. **Implement and test.** Run the project's build and test commands
   locally; both must pass.
4. **Open a pull request.** Fill in the PR template and link the issue
   with `Closes #<number>`.
5. **Merge with "Rebase and merge"** to keep the history of `main`
   linear, then delete the branch.

## Commit messages

Commit messages use **Conventional Commits with English subjects**:

```
feat: add master data counts display
fix: persist the posted date to stop re-sending after restarts
docs: update documentation for v1.1.1
```

Types in use: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`.

## Releases

Releases are cut from `main`: bump the version, tag `vX.Y.Z`, and publish
a GitHub Release with notes only (no binaries are attached), unless the
project documents otherwise.

## Project notes

- Build and test: `./build.sh` runs install, typecheck, build, and the
  test suite in one command. Tests run against `dist/`, so always build
  before running `npm test` alone.
- Slash commands are registered only by `npm run sync:commands`
  (overwrite sync). The bot never syncs commands on startup.
- Never commit secrets. Configuration goes in `.env` (see
  `.env.example`); `.env` is git-ignored.

## Issues and pull requests

- Create one issue per small topic. Split large work into small topics,
  open an issue for each, and link the child issues from the parent issue,
  which keeps only the overall picture.
- As work progresses, add memo comments to the issue at each milestone:
  progress, decisions and their reasons, verification results, and
  remaining work. Before closing an issue, comment the outcome (commits,
  tests/CI, anything unverified) so the issue alone tells the story.
- Use the issue templates (bug report / feature request / task).
  Labels: type `bug` / `enhancement` / `task` / `documentation`,
  priority `priority: high` / `priority: low`,
  state `blocked` / `needs decision`.
- Keep pull requests small and scoped to one issue; link it with
  `Closes #<number>`. Write verification results in the pull request
  and merge only with CI green.
- Commit messages are in English
  [Conventional Commits](https://www.conventionalcommits.org/) format
  and commits are GPG-signed.
- Never write secrets or personal information in issues or pull
  requests; mask them first.

## Dependency updates

- Direct dependencies are declared in `package.json` and transitive ones are
  pinned in `package-lock.json`. Install with `npm ci` (lockfile-exact);
  do not proceed after rewriting the lockfile with `npm install`.
- Updates arrive as Dependabot PRs (weekly; minor/patch grouped, major
  separate, GitHub Actions included). Merge only when CI (build and
  `npm audit`) is green. Review major updates for impact before merging.
- To update manually, change `package.json` and `package-lock.json` in the
  same change and pass `npm ci` and `npm audit`.
- Audit exclusions are allowed one at a time, only when no fixed version
  exists, with the reason and confirmation date recorded. Remove the
  exclusion and upgrade once a fix is released.
- To roll back, revert the update commit so the declaration and lockfile
  return together. Never revert only one of them.
