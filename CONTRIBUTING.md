# Contributing to RoloMail

These rules keep our work simple and predictable. They apply to all five team members. Questions or changes go to the Scrum Master, and the team agrees on any change.

## 1. The basic flow

1. Pick a ticket from the sprint in Jira (project `ROL`) and move it to **In Progress**.
2. Create a branch from an up-to-date `main`.
3. Commit small, clear changes.
4. Open a pull request (a draft until it is ready).
5. A teammate reviews it, and you fix the comments.
6. Squash and merge after approval and green CI.
7. Move the ticket to **Done**.

| Jira column | Meaning |
| --- | --- |
| To Do | In the sprint, not started |
| In Progress | A branch exists and you are working on it |
| Code Review | The pull request is ready for review |
| Done | Merged into `main` with green CI |

## 2. Naming

**Branch:** `<type>/<SERVICE>/<ROL-key>_Title`

```
feat/ACC/ROL-12_Log_in
chore/OPS/ROL-23_Project_setup
```

**Commit:** `<Type>(<ROL-key>): <what you did> #<PR number>`

```
Feat(ROL-12): Added login page #55
```

**Pull request title:** `<Type>(RM-<SERVICE>-<nn>): <ticket title>`

```
Feat(RM-ACC-01): Log in
```

Types: `feat`, `fix`, `chore`, `docs`, `test`, `refactor`.

Service prefixes: `ACC` accounts, `CLI` clients, `PRD` products, `STO` stores, `ORD` orders, `BIL` billing, `EMB` embroidery, `TRF` transfers, `REV` reviews, `COM` communication, `STA` statistics, `OPS` operations.

## 3. Pull request rules

1. One ticket, one branch, one pull request. If a ticket is too big, split it in Jira first.
2. Open the pull request early as a **draft**. Mark it **Ready for review** only when it runs locally and CI is green.
3. Keep it small enough to review in about 15 minutes. Above roughly 400 changed lines, split it.
4. Fill in the pull request template. The Jira ticket link is mandatory.
5. When it is ready for review, move the Jira ticket to **Code Review**, tag the reviewer, and post the pull request link in the Teams channel and the Discord channel.

## 4. Review rules

1. Every pull request needs **1 approval** from a teammate. Nobody approves or merges their own pull request.
2. Default reviewer rotation:

   | Author | Reviewer |
   | --- | --- |
   | Elias | Dennis |
   | Dennis | Maxime |
   | Maxime | Etienne |
   | Etienne | Jack |
   | Jack | Elias |

   If the reviewer is away or busy, any other teammate can step in.
3. **First response within one working day.** If you are blocked, say so in the team chat.
4. The reviewer checks that the acceptance criteria are met, that it runs, that the tests make sense and that the code is readable. Mark comments as **must fix** (blocks the merge) or **suggestion** (optional).
5. The author answers every comment, pushes the fixes and asks for another review. The reviewer resolves their own comments.

### Owned use cases and second review

Each of us owns one use case and answers questions about it individually. So the owner must know every change made to it.

| Owner | Owned use case |
| --- | --- |
| Etienne | UC-01 Manage Client Information |
| Maxime | UC-02 Manage Billing |
| Dennis | UC-03 Manage Products |
| Elias | UC-17 Place Order, with UC-04 Set Needs |
| Jack | UC-07 Manage Embroidery, with UC-25 Create Embroidery Job |

- If a pull request changes code that belongs to **someone else's owned use case**, the author also requests the owner as a **second reviewer**.
- If the change alters behaviour (rules, data, screens), the owner's approval is **required** before the merge. For a typo, a rename or a formatting change, a heads-up to the owner is enough.
- If you are not sure whether your change touches a use case, ask the owner in the pull request.
- The owner reviews within the same one working day as any other review.
- Pull requests that touch shared foundations (project setup, login and Auth0, database migrations, CI) also get **two reviewers**, even if no use case owner is involved.

## 5. Merge rules

1. **Squash and merge** only, and keep the title in the pull request format (`Feat(RM-ACC-01): Log in`).
2. Merge only with an approval and green CI.
3. The author merges, deletes the branch and moves the ticket to **Done**.
4. No direct pushes to `main` once the protection rule is on.
5. Update your branch from `main` before merging. The author resolves conflicts and tests again.

## 6. Definition of Done

A ticket is Done only when all of this is true:

- The acceptance criteria are met and can be demonstrated.
- Screen, API and database work together (for full-stack tickets).
- It is merged into `main` through an approved pull request with green CI.
- The Jira ticket is in Done and the time is logged.

## 7. Sprint rules

- Finish ticket work 2 to 3 days before the sprint ends, to prepare the Sprint Review.
- Each member needs a merged full-stack pull request for their own story before the review.
- Merge nothing new in the last day before a review, so the demo stays stable.
- Never commit secrets (passwords, keys, tokens). Use environment variables or an untracked local config file.

## 8. Setting up the pull request template (Scrum Master)

GitHub shows the template automatically when a pull request is opened.

1. Put the file at `.github/pull_request_template.md` (the folder name starts with a dot, and the file name is exactly that).
2. Merge it into the default branch, `main`. GitHub reads the template from the branch the pull request targets, so it appears on every new pull request only after it is in `main`. The pull request that adds the template does not get it.
3. Open a new test pull request and check that the description is pre-filled.

## 9. GitHub settings (Scrum Master)

Settings → Branches (or Rules) → add a rule for `main`:

- Require a pull request before merging, with **1 approval**.
- Require status checks to pass (add the CI workflow once it exists).
- Block force pushes.
- Dismiss stale approvals when new commits are pushed.

**Code owners (later).** Once the project setup (ROL-23) has created the folder or package layout, add a `.github/CODEOWNERS` file that maps each area to its owner, so GitHub requests the owner's review automatically. Example, with the real paths filled in after ROL-23:

```
/backend/src/main/java/**/client/       @<Jeffsonrey>
/backend/src/main/java/**/billing/      @<Maxime-Bergeron>
/backend/src/main/java/**/product/      @<thedangerfox>
/backend/src/main/java/**/order/        @<ELS20680>
/backend/src/main/java/**/embroidery/   @<JackSchool935>
```

Do not turn on "Require review from Code Owners" for now. It would make the owner's approval mandatory on every change in their area, which is stricter than our rule. The team can switch it on later if it works well.

Settings → General → Pull Requests:

- Allow **squash merging** only (turn off merge commits and rebase merging).
- Turn on **Automatically delete head branches**.

Turn the branch rule on after the project setup (ROL-23) is merged. Until then the first commits go straight to `main`.
