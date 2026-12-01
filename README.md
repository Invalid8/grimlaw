# larp

**Learned Agent Reasoning Patterns.** A skill book of how *you* judge work, which any AI agent can search, follow and add to.

Agents can follow rules, but they don't know your taste. You end up telling them the same things over and over: "too fady", "that's generic", "align it on the letters, not the box". A rules file grows into a wall of text nobody reads, project details leak into everything, and when your taste changes, the old rule is still there. larp keeps your judgement as small linked files that an agent reads *before* it starts, checks its work against *before* it shows you, and adds to *when* you react.

```sh
npm i -g @larp/cli
larp init ~/my-book --owner Ada        # start your book
larp brief "design the onboarding screens for a mobile app"
```

## What's in a book

A book is a folder of plain markdown files (**atoms**), one idea each, with a short header that tools read. Five kinds:

| Kind | What it holds |
|---|---|
| **law** | A rule: "Fluid over fady". What to do, what was rejected, what won. |
| **case** | A moment you judged something: what was on screen and what you said, word for word. Laws are drawn from cases, and a law backed by more cases ranks higher. |
| **lens** | A question you ask when you judge ("Could this be anyone's template?"). Agents check their work against these before showing it. |
| **knowledge** | Research, with sources, confidence, and a note on how it applies to you. |
| **reference** | A real product or work worth learning from. |

Every law also says **how strong** it is and **where** it applies:

- **force**: `never` · `always` · `default` (unless there's a reason) · `maybe` · `spec` (an approved design for one project)
- **scope**: `universal`, a medium you define (`mobile`, `video`…), or `project:<Name>`
- **basis**: `taste` (yours), `consensus` (industry practice), or `both`

So your portfolio's colour stays on your portfolio, a kiosk rule doesn't turn up in a dashboard brief, and an agent knows a `default` can bend while a `never` can't.

Atoms link to each other. A case is an `example_of` a law; a law is `derived_from` cases or research. A newer law `supersedes` an older one when your taste changes, `amends` part of one, or is an `exception_to` a general rule. Two atoms can `contradict` each other until you resolve it. Nothing is deleted, so the book keeps its history.

**Nerves** (`nerves.json`) map everyday words to concepts, so searching "fady" also finds crossfades and opacity. When a search misses something, you add a word to the nerves, and an exam (`evals/queries.json`) makes sure search only gets better.

## Commands

```sh
larp brief "<task>"        # the briefing an agent reads first: laws, lenses, close cases, research
larp find <words>          # search; --kind law|case|lens|knowledge|reference
larp show <id>

larp capture --said "feels too fady" --shown "crossfade between steps" --verdict reject --law motion.fluid-over-fady "Onboarding buttons"
larp new law --domain motion --force always --scope universal --basis taste "Fluid over fady"

larp review                # drafts waiting for you, unlinked cases, contradictions
larp approve <id>          # also: larp retire <id> --reason "…", larp set <id> force always
larp link <id> related <id> # also: unlink, supersede <old> <new>; pairs are mirrored for you
larp distill [--write]     # group cases that say the same thing; find their law or draft one
larp distill --all         # find laws that say the same thing

larp index                 # tag atoms, link cases to laws, rebuild views/ (INDEX.md, laws.md, graph.json)
larp check                 # broken links, duplicates, contradictions, project facts leaking into universal laws
larp eval                  # search recall against your exam
```

## Hooking up your agents

`larp init` writes an `AGENTS.md` into the book that explains the whole loop to any agent: brief before work, check lenses before showing, capture cases when you react, draft laws for you to approve. Point your agent at it from your project or global instructions, for example in `CLAUDE.md`, `AGENTS.md` or Cursor rules:

```md
My design taste lives in my larp book at ~/my-book. Read its AGENTS.md once. Before design work, run
`larp brief "<task>"` and follow it; when I praise or reject something, capture it in the book.
```

It works with any agent that can run a shell command: Claude Code, Codex, Cursor, Gemini CLI and others. `views/laws.md` is the whole book as one file, for tools that only read a single file.

## Stacking books

You can read from several books at once:

```sh
larp books add ~/team-book --as team
larp books add ~/packs/motion --as pack
```

Your personal book outranks your team's, and your team's outranks packs. Briefs label anything that comes from a team book or pack. Writes always go to the book you're standing in (or `--book <path>`).

## Example

`examples/demo-book` is a small fictional book (Ada, and her app Orbit). Try:

```sh
larp brief --book examples/demo-book "onboarding transitions for a mobile app"
```

## Design choices

- **Plain files, no lock-in.** Markdown with a small header, versioned in git, readable in any editor or Obsidian. No database or server.
- **No dependencies.** Node 18 or later.
- **Search you can measure.** BM25 ranking widened through your nerves and boosted along links, with an exam to measure it. Small personal corpora don't need embeddings to work well. They can be added later without changing the files.
- **Your words are the source.** Cases keep exact quotes, and laws carry the reasoning behind them, so an agent learns *why*, not just *what*.

## Roadmap

- An MCP server, for agents without a shell
- A browsable HTML view of a book
- Shareable packs

MIT licensed.
