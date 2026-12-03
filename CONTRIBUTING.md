# Contributing to larp

larp is a small tool on purpose: plain files, no dependencies, Node 18 or later.

## Running it

```sh
git clone <this repo> && cd larp
npm test                                  # node:test, no install needed
node bin/larp.mjs brief --book examples/demo-book "onboarding transitions for a mobile app"
```

## Where things live

| File | What it does |
|---|---|
| `bin/larp.mjs` | Reads flags and runs a command |
| `src/book.mjs` | Finds books, reads and writes atoms (the header parser lives here) |
| `src/shelf.mjs` | The list of books on this machine: add, switch off, rank, update |
| `src/search.mjs` | BM25 ranking, nerves, link boosts |
| `src/commands.mjs` | Every command |
| `src/import.mjs` | Turns a markdown rules file into laws and cases |
| `src/brief.mjs` | What an agent reads for a task; the app runs the same file |
| `src/pack.mjs` | Makes a clean copy of a book to share, and compares two versions of one |
| `src/problems.mjs` | What `larp check` and the app's Check page look for |
| `src/look.mjs` | Screenshots a page with the Chrome or Edge already installed |
| `src/agents.mjs` | Teaches each agent on the machine about the book, and prints the agent guide |
| `src/mcp.mjs` | The MCP server |
| `src/view.mjs` | The browse page (`views/book.html`) |
| `templates/book/` | What `larp init` copies into a new book |

## Rules for changes

- **No dependencies.** If you need a library, write the small part you need.
- **Files stay human-first.** An atom must read well in a plain editor. Don't add header fields a person wouldn't understand.
- **Owners decide.** Agents can read, capture and draft, but approving, retiring and replacing laws stay with the owner, in the CLI and over MCP.
- **Nothing about one person in the engine.** Domains, media, vocabulary and names belong in a book's `larp.json` and `nerves.json`.
- **Search changes need numbers.** Run `larp eval` on the demo book, and on your own book if you have one, before and after.
- Add a test for every command or behaviour you change.
