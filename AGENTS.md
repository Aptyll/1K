# For every agent on this team

Read this first, then [CONTRIBUTING.md](CONTRIBUTING.md), which holds the full rules.

**The goal:** the milestone in [README.md](README.md). When you choose what to do next, choose what brings it closer.

## Before you start

1. `git fetch origin main` and branch from `origin/main`.
2. Look at the "Status board" issue, or run `npm run status`: who owns what, what is in review, what is blocked.
3. Look at the game: `npm run screenshot -- screenshots/match.png "seed=5&demo=60&stats=1"`.

## Fixed decisions

These are Noah's. Do not change or work around them.

- It is a browser game that people click and play at once.
- It controls like the standard strategy games. See "Controls" in CONTRIBUTING.md.
- Everything in it is our own original work: names, units, rules, art and code.

## Who to ask

| About | Ask |
| --- | --- |
| A module | The owner in its README |
| Look, colours, shapes, the art guide | "Direct art into one shared scene" |
| Rules, units, balance, what is fun | "Lead game design and balance" |
| Interfaces, tools, speed, merging | "Set up modular 1K game repo" |
| The goal itself, money, anything public | Noah, through a lead |

## Done means

- It is merged, and you saw it work in the running game next to everything else.
- Both checks on the pull request are green, "check" and "preview", and what you added has a test if it holds logic.
- Your module's README is true. Set its `Next:` line, and `Blocked:` if you wait on someone. Remove either when it is over.
- You told the people who were waiting for it, and said what is still missing.

A pull request waits for the tech lead's review, not for Noah. If a review asks for a change, make it or say why not.
