# grimlaw

**Say it once. It's law.**

grimlaw turns the way you review work into a book your agents can use: the rules you hold, the moments behind them, and the questions you ask before you approve anything. Agents read it before they start and check their work against it before they show you.

## Why

Agents start every project knowing nothing about you. The usual fix is a rules file, and it works for a while. Then it grows. Firm rules sit beside passing preferences and decisions made for a single client, all in the same voice, until an agent can't tell which is which or find the one that matters.

grimlaw gives every rule a weight and a reach. A rule is a firm *never* or *always*, a sensible *default*, or a *maybe*, and it holds everywhere, in one medium, or for one project. When an agent asks for guidance, it gets the few rules that fit the task, weights attached, instead of everything you have ever said.

Rules also keep their history. Each one links to the moments that produced it, in your own words, so an agent knows why it exists. When your taste moves on, the new rule replaces the old one instead of piling on top of it.

## A grimoire, not a skill

In Black Clover, every mage carries a grimoire whose spells are earned rather than handed out, and each new spell grows from the ones before it. Installed skills are someone else's spells: useful at first, then something you outgrow. Yours grows with you. You can still `grimlaw absorb` a skill as a starting point, and from there it changes with you.

That is the name: a **grim**oire of your **law**.

grimlaw is plain markdown files and a small engine with no dependencies. It works with any agent that can run a command or speak MCP.

## Quick start

Tell your agent:

> Set up grimlaw for me. Install it with `npm i -g grimlaw`, then run `grimlaw guide` and follow it.

That is the only thing to copy. Your agent makes the book, offers to bring in a rules file you already have, and teaches the other agents on your machine about it. From then on you just talk:

- *"This feels too fady."* Your words are saved, and become a rule once you agree.
- *"What do I think about empty states?"*
- *"Open my book."* It opens in the browser: read it, see how your rules connect, approve drafts.
- *"I changed my mind about that one."*

Prefer to do it yourself? Run `grimlaw init ~/grimoire --owner Ada`, then `grimlaw connect`.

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

## What an agent gets

Before it starts, an agent runs `grimlaw brief "<the task>"` and gets:

- **Laws for this task**: the closest rules, and the rules of the medium it names. A web app gets web rules, not phone ones.
- **Hard rules, whatever you make**: your strongest rules that hold everywhere, so the important ones are never left out.
- **What the book does not know**: when your book has little for this task, it says so, and tells the agent to ask you for a reference before it designs instead of guessing a style.
- **Continue, or something new?** When the task names a product with a design you already approved, the agent asks which you want. For a new direction, the old design is left out, so it can't be copied.
- **Questions to check** before it shows you anything, and **your closest moments** in your own words, including something you praised, so it sees what won and not only what was rejected.

Before it shows you the work, it runs `grimlaw look`: screenshots of every screen at phone and desktop sizes, in light and dark, taken with the Chrome or Edge already on your computer. Screens behind clicks get their own address, and test data fills them for the look only. An agent that can't see its work says so instead of handing it over.

When you react, it saves your words. When they don't say why ("great work"), it asks you one short question and adds your answer. When you point it to an app or a screenshot you like, it saves that as a reference, so the next agent starts from it. That is how a book learns what a whole piece should look like, not only its details.

## Commands

Your agents know these, so you don't have to.

```sh
grimlaw brief "<task>"        # the briefing an agent reads first: laws, lenses, close cases, research
grimlaw find <words>          # search; --kind law|case|lens|knowledge|reference
grimlaw show <id>

grimlaw capture --said "feels too fady" --shown "crossfade between steps" --verdict reject --law motion.fluid-over-fady "Onboarding buttons"
grimlaw capture --add <case> --said "…"   # add the answer to "what did you like?" to the same case
grimlaw look index.html index.html#/group/trip --storage test.json   # every screen, phone and desktop, light and dark, filled with test data for the look only
grimlaw new law --domain motion --force always --scope universal --basis taste "Fluid over fady"

grimlaw import CLAUDE.md --write   # start from an existing rules file
grimlaw absorb ~/.claude/skills/x --write   # take a skill into your book as drafts; shows overlaps and clashes
grimlaw review                # drafts waiting for you, unlinked cases, contradictions
grimlaw approve <id>          # also: grimlaw retire <id> --reason "…", grimlaw set <id> force always
grimlaw link <id> related <id> # also: unlink, supersede <old> <new>; pairs are mirrored for you
grimlaw distill [--write]     # group cases that say the same thing; find their law or draft one
grimlaw distill --all         # find laws that say the same thing

grimlaw open                  # open your grimoire in the browser and keep it running (grimlaw close stops it). With no book yet, it makes one with you
grimlaw view                  # the same, in the foreground
grimlaw index                 # tag atoms, link cases to laws, rebuild views/ (INDEX.md, laws.md, graph.json)
grimlaw check                 # broken links, duplicates, contradictions, project facts leaking into universal laws. The app shows these under Review, Check, with fixes
grimlaw eval                  # your exam: which searches find their law, and which laws a task brings up
```

## Works with your agents

`grimlaw connect` finds the agents on your machine and teaches each one in the place it already reads. Your agent runs it for you during setup, and you can ask for it again when you install a new one.

| Agent | Learns about your book from | Reminded to save your reactions |
|---|---|---|
| Claude Code | `CLAUDE.md` | yes |
| Codex | `AGENTS.md` | yes, after you trust the hook once |
| Antigravity | `GEMINI.md` | yes |
| Gemini CLI | `GEMINI.md` | yes |
| OpenCode | `AGENTS.md`, or Claude Code's file if it has none | from its instructions |
| Copilot CLI | `copilot-instructions.md` | from its instructions |
| Cursor | MCP, and the instructions that come with it | from its instructions |

**Antigravity** runs commands in a sandbox that hides your book. `grimlaw connect` adds `read_file` rules for your books and grimlaw's list of them to `~/.gemini/antigravity-cli/settings.json`, so briefs work inside it. They only allow reading: saving a reaction still runs outside the sandbox, where Antigravity's own settings decide whether to ask you first.

**Gemini CLI** no longer lets personal Google accounts sign in, so use Antigravity with one. Gemini CLI still works with an API key or a company account.

**Cursor** asks before it uses a grimlaw tool. In `-p` mode nobody can answer, so it refuses instead: allow the brief first with `"Mcp(grimlaw:grimlaw_brief)"` under `permissions.allow` in the project's `.cursor/cli.json`. Cursor's newer Grok-based CLI reads the same `~/.cursor/mcp.json`, so it needs no setup of its own; for `-p` there, add `--allow "MCPTool(grimlaw__*)"`, which allows every grimlaw tool. Approving rules still stays with you.

Each gets one short marked section; everything else in the file stays as it was, and `grimlaw disconnect` takes it out. When grimlaw improves, that section updates itself the next time you send an agent a message, so you never run `grimlaw connect` again for it. The reminder reads each message you send, and adds a note only when it sounds like a reaction to work. It never blocks a message.

Some agents, like Codex, may write your book's files but not use git there. What they save waits, and the next grimlaw that can use git pushes it.

Any other agent that can run a command works too: tell it to run `grimlaw guide`. Agents that can't run commands use the MCP server, which can read, capture and draft, while approving stays with you:

```json
{ "mcpServers": { "grimlaw": { "command": "npx", "args": ["-y", "grimlaw", "mcp", "--book", "/path/to/grimoire"] } } }
```

For a plain chat, open Brief in the app and press **Copy for an agent**. `views/laws.md` is the whole book as one file.

## Stacking books

You can read from several books at once:

```sh
grimlaw books add ~/team-book --as team
grimlaw books add ~/packs/motion --as pack
```

Or click the book's name at the top of the app: switch between your books, choose which ones agents also read, open a folder, or add a book from git. `grimlaw books off motion` does the same from a terminal.

Your personal book outranks your team's, and your team's outranks packs. Briefs label anything that comes from a team book or pack. Writes always go to the book you're standing in (or `--book <path>`). A book added from git is read only.

## Sharing your rules

A pack is a clean copy of your general rules for other people. Tell your agent "share my motion rules", or:

```sh
grimlaw pack ~/motion-school --name "Motion school" --domain motion          # prints exactly what others would read
grimlaw pack ~/motion-school --name "Motion school" --domain motion --write  # writes it to a folder; putting it online is up to you
```

Your cases, your words, your projects and your name stay behind. Rules tied to a project are kept back, and grimlaw lists every name still in the text for you to check. Add names it can't know to `"private": ["…"]` in `grimlaw.json`. Run the same command again later and the pack gets a new version with a `CHANGELOG.md`.

Using one:

```sh
grimlaw books add github:someone/motion-school
grimlaw books news                              # what a newer version adds, changes and drops
grimlaw books update                            # take it
grimlaw adopt "Motion school:motion.ease-out"   # copy a rule into your book as a draft
grimlaw mute "Motion school:motion.ease-out"    # stop following one rule (unmute brings it back)
```

The app does all of the second part by clicking. A pack is someone else's text that your agents will follow, so read it first: it opens in the app like any book.

## One book on every machine

If your agents work on more than one machine (your laptop and a VPS, say), keep the book in a private git repo and let grimlaw sync it:

```sh
cd ~/my-book
git remote add origin git@github.com:you/my-book.git   # private
grimlaw sync                                              # commit, pull, push
```

Set `"sync": { "auto": true }` in `grimlaw.json` and grimlaw syncs for you: it pulls before reading (at most once a minute), and commits and pushes after every capture, approval or link. Each machine keeps a full copy, so the book still works offline. Clashes are rare, because every idea is its own file. When one does happen, grimlaw names the file and keeps your work. `views/` is not committed, because each machine builds its own.

Every capture records which machine it came from: the hostname, or `--machine vps` if you want a name of your own.

For agents and devices that can't run commands, such as a chat app or your phone, run one server on the VPS:

```sh
GRIMLAW_TOKEN=$(openssl rand -hex 24) grimlaw serve --book ~/my-book --port 7337
```

It speaks MCP over HTTP at `/mcp`, with the token as a Bearer header, and shows the book at `/?token=…`. Agents with the token can read, capture and draft, but only you approve: add `--owner-token` (or `GRIMLAW_OWNER_TOKEN`) and open `/?owner=…` once on your phone to decide from there. It listens on 127.0.0.1 unless you pass `--host` and a token, so put it behind a proxy that adds HTTPS, such as Caddy:

```
grimlaw.example.com {
  reverse_proxy 127.0.0.1:7337
}
```

## Example

`examples/demo-book` is a small fictional book (Ada, and her app Orbit). Try:

```sh
grimlaw brief --book examples/demo-book "onboarding transitions for a mobile app"
```

## Design choices

- **Plain files, no lock-in.** Markdown with a small header, versioned in git, readable in any editor or Obsidian. No database. A server only if you want one.
- **No dependencies.** Node 18 or later.
- **Search you can measure.** BM25 ranking widened through your nerves and boosted along links, with an exam to measure it. Small personal corpora don't need embeddings to work well. They can be added later without changing the files.
- **Your words are the source.** Cases keep exact quotes, and laws carry the reasoning behind them, so an agent learns *why*, not just *what*.

## Roadmap

- A list of public packs to pick from

MIT licensed.
