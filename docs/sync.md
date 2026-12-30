# One book on every machine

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
