# Works with your agents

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
