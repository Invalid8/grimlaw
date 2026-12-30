# What's in a book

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
