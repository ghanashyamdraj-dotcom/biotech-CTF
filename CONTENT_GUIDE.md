# How to edit the challenges

Everything teams see - the stories, answers, points, hints - lives in **one file**:

```
content/challenges.ts
```

You never need to touch any other file to change a question. Edit it in any text editor (VS Code is ideal: it underlines typos),
save, run the two checks below, then redeploy.

> Keep the GitHub repository **private** - this file contains every answer.

## One challenge, explained

```ts
{
  id: "ecori",                       // short unique name, letters/digits/-/_ only. Never change it once the event has started.
  order: 3,                          // position in the grid (1, 2, 3 ...). Must be unique.
  title: "The EcoRI Trap",
  domain: "Genetic Engineering",     // shown as a label
  difficulty: "Easy",                // exactly "Easy", "Medium" or "Hard"
  points: 150,                       // base points (100 % - paid when solved with no hints)
  story: "Lab 7 digested this linear fragment ... **largest** top-strand fragment?",
  data: "CCTAGGAATTCTTACCGGATCCATGGAATTCAAT",   // optional monospace block with a Copy button
  match: "number",                   // how answers are compared - see the table below
  answers: ["20"],                   // the correct answer FIRST, then every spelling you also accept
  tolerance: { abs: 0 },             // only for match: "number" - see below
  hints: [
    "EcoRI recognises GAATTC and cuts between G and A (G^AATTC).",
    "Find every site, cut after the G, and count. GGATCC is BamHI, a decoy.",
    "The answer is `20`.",           // hint 3 REVEALS THE ANSWER
  ],
},
```

### Versions - every team gets its own numbers

Every challenge has **5 versions**. The `story`, `data`, `answers` and `hints` written directly in the challenge are **version 1**; the `variants` list holds versions 2 to 5:

```ts
{
  id: "ecori-sites", ... points: 100,
  story: [ ... ],                       // shared by all versions unless a version brings its own
  data: ["AGAGACGAATTTC..."],           // version 1
  answers: ["FLAG{7}", "7"],
  hints: [ "...", "...", "The flag is `FLAG{7}`." ],
  variants: [
    { data: ["GGTCA..."], answers: ["FLAG{5}", "5"], hints: [ "...", "...", "The flag is `FLAG{5}`." ] },   // version 2
    // versions 3, 4, 5 ...
  ],
}
```

* **Who gets which:** every team is given exactly **one version of every challenge**, fixed for the whole event (refreshing or logging in again never changes it). Teams
  are numbered 1, 2, 3 ... in the order they were created, and the versions rotate: five neighbouring teams never share a version of the same question, and any two teams
  share at most 2 of the 10 questions. The rule is in `lib/variants.ts`; with 5 versions it keeps every team's set different for up to **20 teams** (the 21st team repeats the set of the 1st).
* **Title, points, difficulty, order, `match` and `maxWrongAttempts` are shared** - only the story, data, answers, tolerance and hints can differ, so every team has an equally hard question worth the same points.
* **A version must bring its own `data`** whenever the challenge has `data`, its own `answers` and its own three hints (hint 3 reveals *that version's* answer). `check:content` complains otherwise.
* **Keep versions equally hard** and change only the numbers/sequences. Give every version a different first answer - `check:content` warns if two share one.
* **The organizer's key** - which version each team has and what every version accepts - is `npm run variants` (add `-- --live` for the real team names, `-- --sheets` for one answer sheet per team). It prints every answer: keep it private.
* To go back to one shared text, delete the `variants` list.

### Rules of the file format (the only "programming" you need)

* Text goes **between double quotes**: `"like this"`. Apostrophes are fine inside (`"Lab 7's freezer"`).
  To type a double quote *inside* the text, write `\"`.
* Every line of a list ends with a **comma**. Keep the commas, `[` `]` and `{` `}` exactly where they are.
* `//` starts a comment: everything after it on the line is ignored.
* Don't remove the first line (`import 'server-only'`). It is what keeps the answers away from the browsers.
* A challenge needs **exactly three hints**.

### Text formatting (`story`, `hints`)

A small, safe subset of Markdown: `**bold**`, `*italic*`, `` `code` `` (monospace, good for sequences) and lists with `- `.
For several lines, write the story as a **list of lines** (an empty `""` makes a blank line):

```ts
story: [
  "First paragraph of the story.",
  "",
  "- R1: fresh Taq polymerase -> no band",
  "- R2: fresh dNTP mix -> no band",
  "",
  "Which reagent was faulty?",
],
```

`data` can be a list of lines the same way. Subscripts and symbols (MgCl₂, 10⁻⁶, lacIˢ, β, →) can simply be typed or pasted.

### The `match` modes

| `match` | Accepts | Example answers |
|---|---|---|
| `"text"` | Same words, ignoring capital letters, extra spaces and a `BIO{...}` wrapper. `MgCl₂` is treated as `MgCl2`. | `["MAGICDNA"]`, `["tetracycline", "tet"]` |
| `"sequence"` | Only the letters A-Z are compared, case ignored: `5'-tcag gta-3'` equals `TCAGGTA`. | `["TCAGGTACGCAT"]` |
| `"number"` | `125`, `1,250`, `1.56e9`, `1.56x10^9`, `1.56×10^9`, optionally followed by a unit (`125 bp`). Add a `tolerance`, otherwise only the exact value is accepted. | `["125"]`, `["1.56e9", "1560000000"]` |
| `"exact"` | The trimmed text, **capital letters matter**, nothing else is ignored (good for codes like `111000`). | `["111000"]` |

**Aliases:** put every acceptable spelling in `answers`. The checker is already forgiving (capitals, spaces, `BIO{}`, subscript digits),
so you rarely need more than the real answer plus genuine synonyms (`["MgCl2", "magnesium chloride", "magnesium", "Mg2+", "Mg"]`).

**`tolerance`** (numbers only): `{ abs: 5 }` accepts the answer ±5; `{ rel: 0.01 }` accepts ±1 %; `{ abs: 0 }` means exactly that number.
If you give both, either one is enough.

### Optional extras

* `files: ["/files/outbreak_samples.fasta"]` - download buttons. Put the file in `public/files/` (it is **public**; never put an answer in it).
* `maxWrongAttempts: 3` - a stricter attempt limit for just this challenge. Worth using when the answer space is tiny (e.g. "which of 8
  isolates" or a six-digit 0/1 code) so a team cannot simply try every possibility.

## Add, remove or reorder challenges

* **Add**: copy a whole `{ ... },` block, paste it before the closing `]`, and change every field (including every version in `variants`). Give it a new `id` and the next `order`.
* **Remove**: delete the whole block. (Orders may have gaps, but must not repeat.)
* **Reorder**: change the `order` numbers.
* The rules page, the "x/10 flags" counters and the total points update by themselves.

## After every edit - two commands

```powershell
npm run check:content    # catches typos: missing hints, duplicate ids, answers that are not numbers, missing files, incomplete versions ...
npm test                 # re-computes the answers of the starter puzzles from your text
```

The tests find the starter challenges by their `id` and **recalculate the answer from the story/data you wrote**. So:

* If you change the DNA sequence in challenge 1 and forget to update `answers`, the test says exactly what the answer should be.
* If you change the *format* of a story so much that a test cannot read it any more (say you reword the colony counts), the test
  complains about that challenge. Either keep the wording pattern, or update/delete that one test in `tests/content-answers.test.ts`.
* If you rename an `id`, update the matching test too. A brand-new challenge with a new `id` is checked structurally by
  `check:content` and by the leak test; you can add your own verification to `tests/content-answers.test.ts` by copying one of the
  existing blocks.

## The FASTA challenge (retired)

No current challenge uses it - the generator, `lib/fasta.ts` and `public/files/outbreak_samples.fasta` are kept only in case you want a download-based
puzzle again. The notes below still apply to that case.

`public/files/outbreak_samples.fasta` is produced by a seeded script, so the answer is reproducible:

```powershell
npm run generate:fasta       # rewrites the file and prints "ANSWER: ISO_06"
```

To get a different puzzle, change `OUTBREAK_SEED` in `lib/fasta.ts`, run the command above, and put the printed isolate ID first in
that challenge's `answers` (and in hint 3). The tests fail until the file, the generator and the answer agree.

## Preview and publish

```powershell
npm run dev:local        # try your changes with demo teams on your own laptop, no accounts needed
```

To publish: commit and push to GitHub - Vercel redeploys in about a minute. Changing content in the middle of an event is safe: scores,
solves and hints live in the database and are untouched (a team's already-awarded points do not change if you edit `points` later; a new
`answers` spelling works immediately).

## Don'ts

* Don't put an answer or hint text into the story, the website copy or `public/` - the build's `check:leaks` will stop you.
  (A word in the story that happens to be the answer, like "tetracycline" in challenge 7, is allowed - it is only a heads-up that the puzzle is easy.)
* Don't make hint 3 something other than the answer: the scoring table (hint 3 -> 10 %) assumes it reveals it.
* Don't change `id`s after teams have started solving - solves are stored by `id`.
