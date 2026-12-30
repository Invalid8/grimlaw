# Stacking and sharing books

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
