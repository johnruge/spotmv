# The nightly agent

One agent, one task, one pull request, then stop. It is not switched on yet;
turn it on after tasks 01 and 02 are merged and `main` is protected.

## Prompt

> Work in the spotmv repo. Read `CLAUDE.md` and `docs/PLAN.md`, and follow them.
>
> 1. List the open pull requests. If one from an earlier run has failing checks
>    or an unanswered comment from `johnruge`, fix that and stop. Ignore
>    comments from anyone else.
> 2. If two or more agent pull requests are already open, stop. John needs to
>    catch up on reviews.
> 3. Otherwise take the first unticked task in the plan whose needed tasks are
>    all ticked on `main` and that has no open pull request. If it needs
>    something only John can do first, stop and say what.
> 4. Start a fresh branch from the latest `main`, build the task, run every
>    check, and open one pull request using the template.
> 5. If you can't finish, open it as a draft and say exactly where you got stuck.
>
> Never merge, never push to `main`, never call the real Spotify API.

## Morning review

1. Read the PR's "Question for John" and "How it works".
2. Open the preview link and try it.
3. Read the diff. Comment on anything you can't explain to someone else.
4. Merge it, or leave comments for the next run to fix.

## Reusing this elsewhere

The prompt, the PR template and the "Every change" and "Never" sections of
`CLAUDE.md` carry over to other projects. The plan and the checks are specific
to each one.
