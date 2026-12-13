# Question packs

`question-pack.schema.json` is the machine-readable Quiz-Time pack definition for authoring and validation. `sample-brain-burst.json` is a compact working example covering standard multiple-choice, picture, closest-number, and specialist-subject questions.

Key generation rules:

- Standard packs contain 1–200 questions. Give every question a stable unique `id` using letters, numbers, and hyphens so host-level usage memory remains accurate. Specialist-only packs may omit `questions` or leave it empty.
- Multiple-choice questions have exactly four `options` and a zero-based host-only `correctIndex`.
- Standard questions may instead use `type: "closest-number"` with `correctNumber` and optional range/precision/unit hints.
- Optional `specialistRound.subjects` contains 2–8 subjects. Every subject must have the same number of questions, and matching question steps must use the same `timeLimitSeconds`. Specialist questions are currently multiple-choice only.
- Image URLs must be HTTPS URLs or local `assets/`/`images/` paths, with meaningful `alt` text and licensing credit where needed.
- Write plain JSON only: no comments, trailing commas, JavaScript objects, or undefined values.

Some application rules cannot be expressed fully in JSON Schema and must still be checked by generators: unique question IDs, equal specialist question counts/timings, `minValue < maxValue`, `correctNumber` inside the supplied range, and no meaningful duplicate questions.

Validate a pack structurally with:

```sh
npx ajv-cli validate --spec=draft2020 \
  -s question-packs/question-pack.schema.json \
  -d path/to/pack.json
```

The application validator in `js/question-pack.js` remains authoritative because it also checks the cross-field rules above.

## Adding packs to the quiz

Real packs are imported directly into the host-only Firebase database rather than added to the static site:

1. Give the file a top-level `"id"`; this becomes the `questionPacks/{packId}` database key.
2. Sign in on `host.html` with an approved host account.
3. In **Question pack**, choose **Import pack files** and select one or more `.json` files.
4. Quiz-Time validates every selected file before writing anything. A JSON syntax or validation failure is shown on the host page.
5. After import, choose the main pack in **Standard question pack**. If a round uses **Specialist subject**, independently choose the source in **Specialist subject pack**; this can be a specialist-only pack or a mixed pack containing a `specialistRound`.

The local files are read by the host browser and written to Firebase; they are not uploaded to GitHub. Re-importing an existing `id` overwrites that pack, so do not replace a pack while a live room is using it. For revised quiz content, either keep every existing question `id` stable or use a new pack `id` so usage history starts cleanly.

Do not commit real quiz packs with answers to this public/static repository unless you are comfortable with players reading the answers. Import real host-only packs into Firebase instead; files in this directory are examples and authoring aids.
