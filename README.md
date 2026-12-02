# larp

**Your judgement, written down once and followed by every agent.**

larp (Learned Agent Reasoning Patterns) turns the way you review work into a book your agents can use: the rules you hold, the moments behind them, and the questions you ask before you approve anything. Agents read it before they start and check their work against it before they show you.

## Why

Agents start every project knowing nothing about you. The usual fix is a rules file, and it works for a while. Then it grows. Firm rules sit beside passing preferences and decisions made for a single client, all in the same voice, until an agent can't tell which is which or find the one that matters.

larp gives every rule a weight and a reach. A rule is a firm *never* or *always*, a sensible *default*, or a *maybe*, and it holds everywhere, in one medium, or for one project. When an agent asks for guidance, it gets the few rules that fit the task, weights attached, instead of everything you have ever said.

Rules also keep their history. Each one links to the moments that produced it, in your own words, so an agent knows why it exists. When your taste moves on, the new rule replaces the old one instead of piling on top of it.

## A grimoire, not a skill

In Black Clover, every mage carries a grimoire whose spells are earned rather than handed out, and each new spell grows from the ones before it. Installed skills are someone else's spells: useful at first, then something you outgrow. larp is yours. You can still `larp absorb` a skill as a starting point, and from there it changes with you.

The name has a second meaning: live-action role-play. With your book, an agent can play you convincingly, because it understands how you think.

larp is plain markdown files and a small engine with no dependencies. It works with any agent that can run a command or speak MCP.

## Quick start

```sh
npm i -g @larp/cli
larp init ~/grimoire --owner Ada                     # open your grimoire
larp import ~/.claude/CLAUDE.md --write              # or start from the rules file you already have
larp brief "design the onboarding screens for a mobile app"
```

## What's in a book

A book (your grimoire) is a folder of plain markdown files (**atoms**), one idea each, with a short header that tools read. Five kinds:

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

larp import CLAUDE.md --write   # start from an existing rules file
larp absorb ~/.claude/skills/x --write   # take a skill into your book as drafts; shows overlaps and clashes
larp review                # drafts waiting for you, unlinked cases, contradictions
larp approve <id>          # also: larp retire <id> --reason "…", larp set <id> force always
larp link <id> related <id> # also: unlink, supersede <old> <new>; pairs are mirrored for you
larp distill [--write]     # group cases that say the same thing; find their law or draft one
larp distill --all         # find laws that say the same thing

larp view                  # open your grimoire in the browser: browse it, see how laws connect, approve drafts, settle contradictions
larp index                 # tag atoms, link cases to laws, rebuild views/ (INDEX.md, laws.md, graph.json)
larp check                 # broken links, duplicates, contradictions, project facts leaking into universal laws
larp eval                  # search recall against your exam
```

## Hooking up your agents

Agents without a shell can use `larp mcp --book <path>`, an MCP server that can read, capture and draft. Approving, retiring and replacing laws stay with you.

```json
{ "mcpServers": { "larp": { "command": "npx", "args": ["-y", "@larp/cli", "mcp", "--book", "/path/to/grimoire"] } } }
```

Agents with a shell need nothing extra.

Agents forget to capture. If you use Claude Code, `larp hooks install` adds a hook that reads each message you send: when it talks about the interface or judges the work, your agent gets a short note to capture it in your words. It never blocks a message and stays quiet otherwise. `larp hooks remove` takes it out.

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

## One book on every machine

If your agents work on more than one machine (your laptop and a VPS, say), keep the book in a private git repo and let larp sync it:

```sh
cd ~/my-book
git remote add origin git@github.com:you/my-book.git   # private
larp sync                                              # commit, pull, push
```

Set `"sync": { "auto": true }` in `larp.json` and larp syncs for you: it pulls before reading (at most once a minute), and commits and pushes after every capture, approval or link. Each machine keeps a full copy, so the book still works offline. Clashes are rare, because every idea is its own file. When one does happen, larp names the file and keeps your work. `views/` is not committed, because each machine builds its own.

Every capture records which machine it came from: the hostname, or `--machine vps` if you want a name of your own.

For agents and devices that can't run commands, such as a chat app or your phone, run one server on the VPS:

```sh
LARP_TOKEN=$(openssl rand -hex 24) larp serve --book ~/my-book --port 7337
```

It speaks MCP over HTTP at `/mcp`, with the token as a Bearer header, and shows the book at `/?token=…`. Agents with the token can read, capture and draft, but only you approve: add `--owner-token` (or `LARP_OWNER_TOKEN`) and open `/?owner=…` once on your phone to decide from there. It listens on 127.0.0.1 unless you pass `--host` and a token, so put it behind a proxy that adds HTTPS, such as Caddy:

```
larp.example.com {
  reverse_proxy 127.0.0.1:7337
}
```

## Example

`examples/demo-book` is a small fictional book (Ada, and her app Orbit). Try:

```sh
larp brief --book examples/demo-book "onboarding transitions for a mobile app"
```

## Design choices

- **Plain files, no lock-in.** Markdown with a small header, versioned in git, readable in any editor or Obsidian. No database. A server only if you want one.
- **No dependencies.** Node 18 or later.
- **Search you can measure.** BM25 ranking widened through your nerves and boosted along links, with an exam to measure it. Small personal corpora don't need embeddings to work well. They can be added later without changing the files.
- **Your words are the source.** Cases keep exact quotes, and laws carry the reasoning behind them, so an agent learns *why*, not just *what*.

## Roadmap

- Shareable packs

MIT licensed.
