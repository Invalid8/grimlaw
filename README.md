# grimlaw

**Say it once. It's law.**

![Reactions like "Feels too fady" and "Much much better" stream into the grimlaw book and turn gold as they reach it](https://raw.githubusercontent.com/Invalid8/grimlaw/master/docs/media/grimlaw.gif)

grimlaw turns the way you review work into a book your agents can use: the rules you hold, the moments behind them, and the questions you ask before you approve anything. Agents read it before they start and check their work against it before they show you.

## Why

Agents start every project knowing nothing about you. The usual fix is a rules file, and it works for a while. Then it grows. Firm rules sit beside passing preferences and decisions made for a single client, all in the same voice, until an agent can't tell which is which or find the one that matters.

grimlaw gives every rule a weight and a reach. A rule is a firm *never* or *always*, a sensible *default*, or a *maybe*, and it holds everywhere, in one medium, or for one project. When an agent asks for guidance, it gets the few rules that fit the task, weights attached, instead of everything you have ever said.

Rules also keep their history. Each one links to the moments that produced it, in your own words, so an agent knows why it exists. When your taste moves on, the new rule replaces the old one instead of piling on top of it.

## Quick start

You need Node 18 or later. Tell your agent:

> Set up grimlaw for me. Install it with `npm i -g grimlaw`, then run `grimlaw guide` and follow it.

That is the only thing to copy. Your agent makes the book, offers to bring in a rules file you already have, and teaches the other agents on your machine about it. From then on you just talk:

- *"This feels too fady."* Your words are saved, and become a rule once you agree.
- *"What do I think about empty states?"*
- *"Open my book."* It opens in the browser: read it, see how your rules connect, approve drafts.
- *"I changed my mind about that one."*

Prefer to do it yourself? Run `grimlaw init ~/grimoire --owner Ada`, then `grimlaw connect`.

## See it work

This is the small fictional book in `examples/demo-book`. Ada was shown an onboarding screen where the buttons crossfaded between steps, and said:

> it blinks instead of moving, I lose track of the button

That moment is kept word for word, and this law came from it:

> **Fluid over fady** (`always`, everywhere)
> Things move into place; they don't fade into place. When the controls change between steps, keep one element and morph it.

Later, another agent starts on something similar and asks the book first:

```sh
grimlaw brief "onboarding transitions for a mobile app"
```

Part of what it gets back:

```md
## Laws for this task

- [ALWAYS] **Fluid over fady** (motion.fluid-over-fady): Things move into place; they don't fade into place.
- [ALWAYS · mobile · industry] **Every tap target reaches 44 pt** (interaction.tap-targets-reach-44-pt): …

## Closest cases (one moment each; the laws above are the rules)

- Orbit onboarding buttons (case.2026-03-02-orbit-onboarding-buttons): rejected, Orbit: “it blinks instead of moving, I lose track of the button”
```

The brief also lists hard rules that always apply and questions to check before showing you anything. When the book has little for a task, it says so and tells the agent to ask you instead of guessing. To run this one yourself, clone the repo and add `--book examples/demo-book`.

## Works with your agents

`grimlaw connect` finds the agents on your machine and teaches each one in the place it already reads: **Claude Code, Codex, Antigravity, Gemini CLI, OpenCode, Copilot CLI and Cursor**. Each file gets one short marked section, and `grimlaw disconnect` takes it out.

Any other agent that can run a command works too: tell it to run `grimlaw guide`. Agents that can't run commands can use the MCP server, where approving rules stays with you.

Antigravity and Cursor have a few settings worth knowing: see [the agents guide](https://github.com/Invalid8/grimlaw/blob/master/docs/agents.md).

## A grimoire, not a skill

In Black Clover, every mage carries a grimoire whose spells are earned rather than handed out, and each new spell grows from the ones before it. Installed skills are someone else's spells: useful at first, then something you outgrow. Yours grows with you. You can still `grimlaw absorb` a skill as a starting point, and from there it changes with you.

That is the name: a **grim**oire of your **law**.

## Read more

- [What's in a book](https://github.com/Invalid8/grimlaw/blob/master/docs/book.md): laws, cases, lenses, how they link, and everything an agent gets
- [Commands](https://github.com/Invalid8/grimlaw/blob/master/docs/commands.md): your agents know these, so you don't have to
- [Agents](https://github.com/Invalid8/grimlaw/blob/master/docs/agents.md): how each one learns about your book, and MCP setup
- [Stacking and sharing books](https://github.com/Invalid8/grimlaw/blob/master/docs/sharing.md): team books, and packs of rules for other people
- [One book on every machine](https://github.com/Invalid8/grimlaw/blob/master/docs/sync.md): sync through git, or run a server

## Design choices

- **Plain files, no lock-in.** Markdown with a small header, versioned in git, readable in any editor or Obsidian. No database. A server only if you want one.
- **No dependencies.** Node 18 or later.
- **Search you can measure.** BM25 ranking widened through your nerves (your own map of everyday words to concepts) and boosted along links, with an exam to measure it. Small personal corpora don't need embeddings to work well. They can be added later without changing the files.
- **Your words are the source.** Cases keep exact quotes, and laws carry the reasoning behind them, so an agent learns *why*, not just *what*.

Next on the list: public packs to pick from.

## Help and contributing

Stuck, or found a bug? [Open an issue](https://github.com/Invalid8/grimlaw/issues). To change something, start with [CONTRIBUTING.md](https://github.com/Invalid8/grimlaw/blob/master/CONTRIBUTING.md).

MIT licensed.
