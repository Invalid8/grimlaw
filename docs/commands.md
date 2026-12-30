# Commands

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
