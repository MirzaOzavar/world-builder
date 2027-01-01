# AGENTS.md — GitHub workflow for coding agents

How an agent (Claude Code or any other) takes work from an issue to a merged change in this repository.
It works on any computer and any GitHub account: nothing here names a person, a path or an account.

## Project settings

| Setting | Value | Default if left empty |
|---|---|---|
| Check command (must pass before any merge) | In `core`, and in `prototype/core` when it changes: `cargo fmt --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked`. The `core` and `check` workflows run the tests on Windows, macOS and Linux. For changes in `app`: `npm run build` there, the same three cargo commands in `app/src-tauri`, and the `window` workflow, which runs the window's self-test on all three systems. For changes in `prototype/app`, also: `npm run build` there, and the `app` workflow, which runs the window's self-test on all three. | ask the owner once, then write it here |
| Who merges into the default branch | `agent` | `owner` — the agent opens the PR and stops |
| Max issues in progress at once | `1` | `1` |
| Worktree folder | `../<repo>-worktrees` | sibling folder of the checkout |

The default branch is never hard-coded: read it with
`gh repo view --json defaultBranchRef -q .defaultBranchRef.name` (called `<base>` below).

A change of `app` or `core` that the user should receive raises the version in `app/package.json`,
`app/src-tauri/Cargo.toml` and `app/src-tauri/tauri.conf.json`, and adds the note of that version at the top of
`app/src/patch-notes.ts`: a few short lines that tell the user what is new, in plain English. Without it the build
stops. If the number changes before the merge, the note's changes too. When it is merged, the `release` workflow publishes the
installers that were built and tested for the pull request, and installed applications [update themselves](docs/updates.md).
For that the pull request must have been brought up to date with the base before its last check.

Changes to documents only are checked by reading the diff. Say so in the pull request; do not report an automated
check as passed when none ran.

Some cloud sessions allow only `gh api`. There, use the matching REST call in place of `gh repo`, `gh issue` and
`gh pr`; the steps stay the same.

## Project rules

These two rules apply to every issue and every pull request.

1. **Older worlds must open without loss.** Any change to the data structure (database schema, sync files, backup or
   export format) needs a migration and an automated test. The test opens data saved in the earlier formats and
   checks that every record, section, link, event, category, campaign difference, map and image is still there and
   unchanged, apart from what the migration is meant to change. Keep a small sample of each earlier format in the
   repository for this test, and never edit a sample to make a test pass. Without this test the pull request is not
   ready to merge.
2. **No personal world content in the repository.** Nothing from the owner's own world and campaign notebooks
   goes in: no PDF, text, name, map, image, export, backup or database, in any file, test, issue, commit message or
   pull request. Use invented examples and test data. If a task seems to need real content, stop and ask the owner.
   Check `git diff --cached` for it before every commit: deleting a file later does not remove it from the history.

## 0. Before any work (every session, every computer)

1. `gh auth status` — signed in to GitHub. If not, ask the owner to run `gh auth login`; never type tokens or
   passwords yourself.
2. `git config user.name` and `git config user.email` are set. If not, ask the owner which identity to use and set
   it **for this repository only** (`git config user.name "..."`, no `--global`).
3. `git status` — uncommitted changes you did not make belong to someone else. Do not stash, reset, overwrite or
   commit them. Work in a worktree (step 3) instead.
4. `git fetch origin --prune` and `git worktree list` — see what is already in flight.

## 1. Every piece of work starts as an issue

Open one before writing code, unless the owner says the change is trivial (a typo, one line).

```
gh issue create --title "<what changes, in a few words>" --label "<type>" --body-file <file>
```

The body always has these four sections, short:

- **Goal** — what is true when this is done, from the user's point of view.
- **Acceptance** — checks someone can run or see (a test, a command's output, a screen).
- **Scope** — the files or folders this will touch. Best guess is fine; it is used to avoid collisions.
- **Out of scope** — what this deliberately does not do.

Labels (create them once with `gh label create <name> --force`): `bug`, `feature`, `chore`, `in-progress`,
`blocked`. When you start an issue: `gh issue edit <n> --add-label in-progress --add-assignee @me`.

One issue = one goal. If the goal turns out to be two, open a second issue and link it (`Follow-up of #<n>`).

## 2. Pick the next issue — and avoid collisions

- Respect the "max issues in progress" setting.
- Before starting, compare the issue's **Scope** with every issue labelled `in-progress`. If they share files, do
  not start it: comment `Waiting on #<other>: both touch <files>` and pick a different issue. Two branches editing
  the same files at the same time is the main source of merge conflicts.
- An issue that depends on another one waits until that one is merged.

## 3. One branch per issue, in its own worktree

```
git fetch origin
git worktree add ../<repo>-worktrees/issue-<n> -b issue-<n>-<short-slug> origin/<base>
```

Then install dependencies in the worktree (`npm ci`, `dotnet restore`, …). Never work directly on `<base>`.
Push early so the work is not lost if the computer dies: `git push -u origin issue-<n>-<short-slug>`.

### Optional: split a big issue into parallel parts

Only when an issue is large and splits into parts that touch **different files**:

- Each part gets its own branch and worktree cut from the issue branch: `issue-<n>-a`, `issue-<n>-b`
  (use a dash, not `issue-<n>/a` — git cannot have both a branch and a folder of the same name).
- A part may edit only the files in its scope. If it needs another part's files, it waits for that part.
- When a part's checks pass, merge it into the issue branch: in the issue worktree,
  `git merge --no-ff issue-<n>-a`. If another part landed first, merge the issue branch into the part, re-run
  checks, then merge.
- Parts that would edit the same test file are one part, not two.
- If a split looks risky, don't split. One part is always allowed.

## 4. How to do the work

- Fix the root cause, not the symptom. For a bug, write a test that fails first, then make it pass.
- One hypothesis at a time. After two wrong guesses, stop and write down what you know in the issue.
- Stay inside the issue's scope. Unrelated problems you notice become new issues, not extra changes.
- Small commits with clear messages: `<area>: <what changed> (#<n>)`.
- Stage only your own files (`git add <paths>`), never `git add -A` in a shared checkout.
- Run the check command before every push. Report only what you actually ran and saw pass.

## 5. Pull request

```
gh pr create --base <base> --head issue-<n>-<short-slug> --title "<same as issue>" --body-file <file>
```

The body: what changed, how it was tested (the commands you ran and their result), and the line
`Closes #<n>` — GitHub then closes the issue when the PR merges.

Self-review the diff before asking anyone: `gh pr diff`. Look for debug leftovers, files outside scope, secrets
and personal world content.

## 6. Merge — one at a time, always onto the latest base

Merges into `<base>` are **serialized**: never merge two PRs at once without updating the second one first.

1. `git fetch origin` and, in the issue worktree, `git merge origin/<base>` — bring in whatever landed since you
   branched. Resolve conflicts here, on your branch, never on `<base>`.
2. Run the check command on the result. Push.
3. Wait for CI if the repository has it: `gh pr checks <pr> --watch`.
4. If "who merges" is `owner`: stop here and tell the owner the PR is ready, with its link.
   If it is `agent` and everything is green:
   `gh pr merge <pr> --squash --delete-branch` — the whole issue lands as **one commit** on `<base>`, easy to read
   and easy to revert.
5. Confirm: `gh issue view <n>` shows closed. If not, `gh issue close <n> --comment "Merged in #<pr>"`.

## 7. Clean up in the same session

- `git worktree remove ../<repo>-worktrees/issue-<n>` (and any part worktrees), then
  `git branch -D issue-<n>-<short-slug>` locally.
- Remove the `in-progress` label if it is still there.
- Nothing is left half-done: a branch you stop working on is either merged or its issue says, in a comment, why it
  stopped and whose decision that was.

## 8. When it does not work

- Checks fail and you cannot fix them within the issue's scope: push your work-in-progress branch, label the issue
  `blocked`, and comment what you tried, what failed (with the error), and one or two other approaches.
- Then either open a follow-up issue with a different approach (`Follow-up of #<n>`), or ask the owner. Do not
  retry the same approach a third time.
- A merged change that breaks `<base>`: `git revert <squash-commit>` in a new branch and PR. Never rewrite
  `<base>`'s history.

## Never

- Never force-push `<base>`, and never `git reset --hard` or `git push --force` on a branch someone else uses.
- Never commit secrets: `.env`, keys, tokens, credential files. Check `git diff --cached` before committing.
- Never merge with failing checks, and never skip hooks (`--no-verify`).
- Never type passwords or tokens for the owner; sign-in (`gh auth login`) is theirs.
- Never delete an issue or someone else's branch.
- Never merge a data structure change without the test in project rule 1.
- Never commit content from the owner's notebooks (project rule 2).

## Quick reference

| Step | Command |
|---|---|
| Who am I | `gh auth status`, `git config user.email` |
| Base branch | `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` |
| Open issue | `gh issue create --title ... --label ... --body-file ...` |
| In flight | `gh issue list --label in-progress`, `gh pr list` |
| Start | `git worktree add ../<repo>-worktrees/issue-<n> -b issue-<n>-<slug> origin/<base>` |
| Catch up | `git fetch origin && git merge origin/<base>` |
| PR | `gh pr create --base <base> --body-file ...` (body has `Closes #<n>`) |
| Merge | `gh pr checks <pr> --watch`, then `gh pr merge <pr> --squash --delete-branch` |
| Clean | `git worktree remove ...`, `git branch -D ...` |
