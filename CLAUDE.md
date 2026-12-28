# CLAUDE.md

Context for AI assistants working in this repository. Read this before writing code.

This is the web app of a school management system for Kenyan schools, Grade 1 to Grade 9. The API, the database and every rule about marks, fees and who may see what live in [`school-saas-api`](https://github.com/mwakunin/school-saas-api). Its `CLAUDE.md` says what the product is and why it works as it does, so read that first. This one covers the screens.

@AGENTS.md

## What the screens hold to

- **No answer is not a no.** The API undoes what it was doing before it answers 500, so that is a refusal and nothing was saved. A dropped connection or a proxy's 502 says nothing either way (`NoAnswer` in `src/lib/api/answer.ts`). A form that gets one says it may have been done.
- **A payment and a batch of texts go through `useOneAct`** (`src/lib/one-act.ts`). After no answer it can only send exactly the same thing again, under the same `Idempotency-Key`. A corrected body would be a second payment. Closing the form or leaving the page does not end the doubt: what was sent is kept until it is settled, and the form opens with it. Only an answer that says for certain it was never done ends the doubt, such as the question about a payment that looks like one recorded already (`notDone`).
- **Nobody replaces what somebody else saved without seeing it.** A sheet that several people fill in keeps its drafts with `useWatchedDraft` (`src/lib/use-draft.ts`), which knows what each box said when the typing began. If that has changed, both are shown and a person chooses. The save sends what the page showed as `was`, so the API refuses a change the page had not seen yet.
- **What one person saw or began never passes to the next.** Every tab shares one session, so signing in or out tells the other tabs, and they empty themselves and ask again who this is (`src/lib/session.ts`).
- **The screens work nothing out.** Balances, counts and who may do what come from the API. The gate decides what to draw, never what is allowed.
- **A parent's pages have their own endpoints.** They read `/portal/*` and never the office's, so nothing the office sees can reach a parent by a page being reused.
- **The API's types are generated** from its own description: `pnpm codegen` writes `src/lib/api/schema.d.ts`, which is committed and never edited by hand. Nothing checks the two repositories against each other, so run it whenever the API's routes change.
- **Say what happened to the person's work**, in the words they use at the counter: pupil, term, class, paid. No status codes, no field names, and nothing that says only "error".
- **Every screen works at 360 px and with a keyboard.** `pnpm screens` checks both widths against the demo school.
