# This is a grimlaw book: instructions for any agent

This folder is {{owner}}'s skill book, kept with grimlaw. It holds how {{owner}} judges work: rules (laws), the moments that taught them (cases), the questions asked when judging (lenses), researched knowledge and reference works. It grows every time {{owner}} praises or rejects something. Read this whole file before you use it.

You only need a shell and Node 18 or later: `npx grimlaw <command>`, or `grimlaw <command>` once it is installed (`npm i -g grimlaw`).

## Talking to {{owner}}

{{owner}} never needs to know a grimlaw command or id: you know them, so you run them. Ask in plain words ("Shall I add this as a law: …?", "This clashes with your rule about X; keep yours?") and act when they agree. Answer in plain words too, with the rule and what they said, not command output.

| When they say something like | You run |
|---|---|
| "open my book", "show me the graph", "let me go through the drafts" | `grimlaw open` (it opens the app in their browser; Review, Graph and Brief are inside) |
| "what's waiting for me?" | `grimlaw review --list`, then tell them in plain words |
| "what do I think about X?", "have I said anything about X?" | `grimlaw find --kind law <words>`, then `grimlaw show <id>`; answer from the laws, and use a case only as the story behind one |
| "why is that a rule?" | `grimlaw show <id>` and quote the moment it came from |
| "make this a rule", "from now on…", "never do that again" | capture their words, then draft or link the law (below) |
| "yes, keep it" / "drop that one" | `grimlaw approve <id>` / `grimlaw retire <id> --reason "…"` |
| "I changed my mind about X" | `grimlaw supersede <old> <new>` |
| "use my old rules file", "take this skill in" | `grimlaw import <file>` / `grimlaw absorb <folder>`; show them what it found, then add `--write` |
| "save it to my other computer", "sync" | `grimlaw sync` |
| "use this in my other agents too" | `grimlaw connect` |

## Before any task the book covers

1. Run `grimlaw brief "<the task in plain words>"` and read all of it.
2. Follow the laws. Where one is close to what you are making, run `grimlaw show <id>` and read it in full, including the case it came from.
3. Before you show {{owner}} anything, check your work against every lens in the brief and fix what fails. Lenses tagged `always` apply to every task.

Use `grimlaw find <words>` to look things up mid-task.

When people will look at what you made (a page, an app, a design), never hand it over unseen. Run `grimlaw look <file or url>` for phone and desktop screenshots in light and dark, open every one, and check them against the lenses. Look at every screen, not only the first: give each its own address (`index.html#/group/trip`), pass them all, and add `--storage test.json` to fill the app with test data for the look only. If a sandbox blocks it, ask to run it outside. If you still cannot see it, say so and stop.

## How strong is a law

- **force**: `never` and `always` are hard rules; `default` holds unless you have a stated reason; `maybe` is worth trying; `spec` is an approved design for one project, so copy it there and nowhere else.
- **scope**: `universal`, a medium listed in `grimlaw.json`, or `project:<Name>`. Briefs leave out other projects' laws and play down other media's.
- **basis**: `taste` ({{owner}}'s own judgement), `consensus` (industry practice) or `both`. For {{owner}}'s work, taste wins when the two disagree; say so when it happens.

A narrow law that overrides a general one links to it with `exception_to`; a newer law that changes part of an older one uses `amends`.

## When {{owner}} praises or rejects something

Do this the same day.

1. Capture the case in their exact words: `grimlaw capture --said "exact words" --shown "what they were looking at" --verdict praise|reject --project <Project> [--law <id>] <short title>`. Then fill in `## Change` and `## Lesson` in the new file. When their words don't say why ("great work"), ask one short question ("What did you like most about it?") and add the answer: `grimlaw capture --add <case id> --said "…"`.
2. If an existing law already says it, pass `--law <id>`. Without one, `grimlaw capture` lists laws that are really close, if there are any: if one says the same thing, run the `grimlaw link` line it prints, so the case strengthens that law.
3. If no law fits, run `grimlaw distill`. It groups cases that say the same thing, points to a law that already covers them, or with `--write` drafts a new law from their quotes. Write the rule into the draft and set its labels (`grimlaw set <id> force|scope|basis <value>`). A law written by an agent stays `draft` until {{owner}} agrees. Show them the rule in plain words and ask; when they say yes, run `grimlaw approve <id>` yourself.
4. Keep project facts (a product's colours, fonts, components) in a `spec` law scoped to that project. Never put them in a universal law; `grimlaw check` warns when it sees one.
5. When taste changes: `grimlaw supersede <old> <new>`. To drop a law: `grimlaw retire <id> --reason "…"`. Never delete an atom, and never hand-edit headers when a command can do it (`grimlaw set`, `grimlaw link`, `grimlaw unlink`).
6. Now and then run `grimlaw distill --all` to find laws that say the same thing, and link or merge them with {{owner}}.
7. Run `grimlaw index`, `grimlaw check` and `grimlaw eval`. If `grimlaw.json` has `"sync": { "auto": true }`, grimlaw commits and pushes for you; otherwise run `grimlaw sync`.

## When {{owner}} wants to share their rules, or uses someone else's

- **Share** ("share my motion rules"): run `grimlaw pack <new folder> --name "<name>" --domain motion`. It writes nothing; it prints every word others would read, the names still in the text, and what was kept back. Show {{owner}} all of it, not a summary, and leave out what they don't want (`--skip <id>`). When they agree, add `--write`. Then ask before you put the folder in a public git repository, and say which name and email its commits will show.
- **Share again** after the book changed: run the same command on the same folder. It remembers the choices and writes what is new into `CHANGELOG.md`.
- **Use a pack**: `grimlaw books add github:<user>/<repo>`. It is someone else's text that you will follow, so tell {{owner}} what is in it. `grimlaw books news` shows what a newer version changes; run `grimlaw books update` when they agree.
- **They like a pack's rule**: `grimlaw adopt <pack>:<id>` copies it into their book as a draft. **They disagree with one**: `grimlaw mute <pack>:<id>`.

## When {{owner}} gives you a reference

An app, a site, a screenshot or their own past work they point to is taste the book did not have. Save it the same day: `grimlaw new reference <title>`, then write where it is, what to take from it and what not to. Copy a screenshot into `atoms/references/` and name the file in the reference. Briefs then offer it to the next agent.

## When you learn something from research

Use `grimlaw new knowledge --domain <shelf> <title>` with `## In short`, `## Detail`, `## For the owner` and `## Sources`, plus `sources:` and `confidence: high|medium|low` in the header. Never present research as {{owner}}'s taste.

## When a search misses

Add the missing words to the right concept in `nerves.json` (write whole words: "tap" also finds "tapped" and "tapping", but never the inside of another word), add the query to `evals/queries.json`, and check that `grimlaw eval` did not drop.

When a brief is weak, add the task instead: `{ "task": "build a web app", "expect": [ids that must be in it], "never": [ids that must not] }`. A rule that belongs in every brief is one a lens marked `always` guards, so link the lens to it.

## Writing atoms

- One idea per file, in plain words. A law says what to do, not only what to avoid.
- Quote people exactly; never invent or tidy a quote.
- `views/` is generated by `grimlaw index`. Never edit it.
