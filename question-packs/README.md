# Question packs

`question-pack.schema.json` is the machine-readable Quiz-Time pack definition for authoring and validation. `sample-brain-burst.json` is a compact working example covering standard multiple-choice, picture, true/false, closest-number, and specialist-subject questions.

Key generation rules:

- Standard packs contain 1–200 questions. Give every question a stable unique `id` using letters, numbers, and hyphens so host-level usage memory remains accurate. Specialist-only packs may omit `questions` or leave it empty.
- Multiple-choice questions have exactly four `options` and a zero-based host-only `correctIndex`.
- Standard questions may instead use `type: "true-false"` with host-only `correctBoolean` (omit `options` and `correctIndex`), or `type: "closest-number"` with `correctNumber` and optional range/precision/unit hints.
- Optional `specialistRound.subjects` contains 2–20 subjects in one pack. Alternatively, create one single-subject specialist pack per topic with an `id` or `title` beginning `Specialist`; Quiz-Time treats that pack's standard multiple-choice or true/false `questions` as its specialist subject stream. Every available subject must have the same number of questions. At room creation each subject independently randomizes and samples the configured questions-per-round count from its unused questions, so specialist packs can be larger than one round and repeated games avoid previously shown specialist questions until the host resets specialist source usage. `timeLimitSeconds` may differ across subjects; each synchronized step uses the longest timer so all players share one countdown. Specialist questions may be multiple-choice or true/false; closest-number questions remain unsupported in specialist rounds.
- Image URLs must be HTTPS URLs or local `assets/`/`images/` paths, with meaningful `alt` text and licensing credit where needed.
- Write plain JSON only: no comments, trailing commas, JavaScript objects, or undefined values.

Some application rules cannot be expressed fully in JSON Schema and must still be checked by generators: unique question IDs, equal specialist question counts, `minValue < maxValue`, `correctNumber` inside the supplied range, and no meaningful duplicate questions.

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
5. After import, choose the main pack in **Standard question pack**. If a round uses **Specialist subject**, choose **All specialist packs** in **Specialist subject source** to merge every imported specialist-capable pack for players to pick from, or choose one source pack deliberately. Single-subject source packs must have an `id` or `title` beginning `Specialist`.

The local files are read by the host browser and written to Firebase; they are not uploaded to GitHub. Re-importing an existing `id` overwrites that pack, so do not replace a pack while a live room is using it. For revised quiz content, either keep every existing question `id` stable or use a new pack `id` so usage history starts cleanly.

Do not commit real quiz packs with answers to this public/static repository unless you are comfortable with players reading the answers. Import real host-only packs into Firebase instead; files in this directory are examples and authoring aids.
