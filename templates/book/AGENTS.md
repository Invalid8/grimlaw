# This is a larp book: instructions for any agent

This folder is {{owner}}'s skill book, kept with larp (Learned Agent Reasoning Patterns). It holds how {{owner}} judges work: rules (laws), the moments that taught them (cases), the questions asked when judging (lenses), researched knowledge and reference works. It grows every time {{owner}} praises or rejects something. Read this whole file before you use it.

You only need a shell and Node 18 or later: `npx @larp/cli <command>`, or `larp <command>` once it is installed (`npm i -g @larp/cli`).

## Talking to {{owner}}

{{owner}} never needs to know a larp command or id: you know them, so you run them. Ask in plain words ("Shall I add this as a law: …?", "This clashes with your rule about X; keep yours?") and act when they agree. Answer in plain words too, with the rule and what they said, not command output.

| When they say something like | You run |
|---|---|
| "open my book", "show me the graph", "let me go through the drafts" | `larp open` (it opens the app in their browser; Review, Graph and Brief are inside) |
| "what's waiting for me?" | `larp review --list`, then tell them in plain words |
| "what do I think about X?", "have I said anything about X?" | `larp find --kind law <words>`, then `larp show <id>`; answer from the laws, and use a case only as the story behind one |
| "why is that a rule?" | `larp show <id>` and quote the moment it came from |
| "make this a rule", "from now on…", "never do that again" | capture their words, then draft or link the law (below) |
| "yes, keep it" / "drop that one" | `larp approve <id>` / `larp retire <id> --reason "…"` |
| "I changed my mind about X" | `larp supersede <old> <new>` |
| "use my old rules file", "take this skill in" | `larp import <file>` / `larp absorb <folder>`; show them what it found, then add `--write` |
| "save it to my other computer", "sync" | `larp sync` |
| "use this in my other agents too" | `larp connect` |

## Before any task the book covers

1. Run `larp brief "<the task in plain words>"` and read all of it.
2. Follow the laws. Where one is close to what you are making, run `larp show <id>` and read it in full, including the case it came from.
3. Before you show {{owner}} anything, check your work against every lens in the brief and fix what fails. Lenses tagged `always` apply to every task.

Use `larp find <words>` to look things up mid-task.

When people will look at what you made (a page, an app, a design), never hand it over unseen. Run `larp look <file or url>` for phone and desktop screenshots in light and dark, open every one, and check them against the lenses. Look at every screen, not only the first: give each its own address (`index.html#/group/trip`), pass them all, and add `--storage test.json` to fill the app with test data for the look only. If a sandbox blocks it, ask to run it outside. If you still cannot see it, say so and stop.

## How strong is a law

- **force**: `never` and `always` are hard rules; `default` holds unless you have a stated reason; `maybe` is worth trying; `spec` is an approved design for one project, so copy it there and nowhere else.
- **scope**: `universal`, a medium listed in `larp.json`, or `project:<Name>`. Briefs leave out other projects' laws and play down other media's.
- **basis**: `taste` ({{owner}}'s own judgement), `consensus` (industry practice) or `both`. For {{owner}}'s work, taste wins when the two disagree; say so when it happens.

A narrow law that overrides a general one links to it with `exception_to`; a newer law that changes part of an older one uses `amends`.

## When {{owner}} praises or rejects something

Do this the same day.

1. Capture the case in their exact words: `larp capture --said "exact words" --shown "what they were looking at" --verdict praise|reject --project <Project> [--law <id>] <short title>`. Then fill in `## Change` and `## Lesson` in the new file. When their words don't say why ("great work"), ask one short question ("What did you like most about it?") and add the answer: `larp capture --add <case id> --said "…"`.
2. If an existing law already says it, pass `--law <id>`. Without one, `larp capture` lists laws that are really close, if there are any: if one says the same thing, run the `larp link` line it prints, so the case strengthens that law.
3. If no law fits, run `larp distill`. It groups cases that say the same thing, points to a law that already covers them, or with `--write` drafts a new law from their quotes. Write the rule into the draft and set its labels (`larp set <id> force|scope|basis <value>`). A law written by an agent stays `draft` until {{owner}} agrees. Show them the rule in plain words and ask; when they say yes, run `larp approve <id>` yourself.
4. Keep project facts (a product's colours, fonts, components) in a `spec` law scoped to that project. Never put them in a universal law; `larp check` warns when it sees one.
5. When taste changes: `larp supersede <old> <new>`. To drop a law: `larp retire <id> --reason "…"`. Never delete an atom, and never hand-edit headers when a command can do it (`larp set`, `larp link`, `larp unlink`).
6. Now and then run `larp distill --all` to find laws that say the same thing, and link or merge them with {{owner}}.
7. Run `larp index`, `larp check` and `larp eval`. If `larp.json` has `"sync": { "auto": true }`, larp commits and pushes for you; otherwise run `larp sync`.

## When {{owner}} wants to share their rules, or uses someone else's

- **Share** ("share my motion rules"): run `larp pack <new folder> --name "<name>" --domain motion`. It writes nothing; it prints every word others would read, the names still in the text, and what was kept back. Show {{owner}} all of it, not a summary, and leave out what they don't want (`--skip <id>`). When they agree, add `--write`. Then ask before you put the folder in a public git repository, and say which name and email its commits will show.
- **Share again** after the book changed: run the same command on the same folder. It remembers the choices and writes what is new into `CHANGELOG.md`.
- **Use a pack**: `larp books add github:<user>/<repo>`. It is someone else's text that you will follow, so tell {{owner}} what is in it. `larp books news` shows what a newer version changes; run `larp books update` when they agree.
- **They like a pack's rule**: `larp adopt <pack>:<id>` copies it into their book as a draft. **They disagree with one**: `larp mute <pack>:<id>`.

## When {{owner}} gives you a reference

An app, a site, a screenshot or their own past work they point to is taste the book did not have. Save it the same day: `larp new reference <title>`, then write where it is, what to take from it and what not to. Copy a screenshot into `atoms/references/` and name the file in the reference. Briefs then offer it to the next agent.

## When you learn something from research

Use `larp new knowledge --domain <shelf> <title>` with `## In short`, `## Detail`, `## For the owner` and `## Sources`, plus `sources:` and `confidence: high|medium|low` in the header. Never present research as {{owner}}'s taste.

## When a search misses

Add the missing words to the right concept in `nerves.json` (write whole words: "tap" also finds "tapped" and "tapping", but never the inside of another word), add the query to `evals/queries.json`, and check that `larp eval` did not drop.

When a brief is weak, add the task instead: `{ "task": "build a web app", "expect": [ids that must be in it], "never": [ids that must not] }`. A rule that belongs in every brief is one a lens marked `always` guards, so link the lens to it.

## Writing atoms

- One idea per file, in plain words. A law says what to do, not only what to avoid.
- Quote people exactly; never invent or tidy a quote.
- `views/` is generated by `larp index`. Never edit it.
