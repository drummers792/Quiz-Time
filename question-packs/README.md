# Question packs

`question-pack.schema.json` is the machine-readable Quiz-Time pack definition for authoring and validation. `sample-brain-burst.json` is a compact working example covering standard multiple-choice, picture, true/false, closest-number, and specialist-subject questions.

Key generation rules:

- Standard packs contain 1–200 questions. Give every question a stable unique `id` using letters, numbers, and hyphens so host-level usage memory remains accurate. Optional top-level `questionIdPrefix` tells the pack manager which prefix to use when allocating numbered IDs such as `<prefix>-q001`; existing IDs are never renumbered. The manager-maintained `questionIdNextNumber` counter prevents deleted sequence numbers from being reused and may be omitted by generators creating a fresh pack. Specialist-only packs may omit `questions` or leave it empty.
- Multiple-choice questions have exactly four `options` and a zero-based host-only `correctIndex`.
- Standard questions may instead use `type: "true-false"` with host-only `correctBoolean` (omit `options` and `correctIndex`), or `type: "closest-number"` with `correctNumber` and optional range/precision/unit hints.
- Optional `specialistRound.subjects` contains 2–20 subjects in one pack. Alternatively, create one single-subject specialist pack per topic with an `id` or `title` beginning `Specialist`; Quiz-Time treats that pack's standard multiple-choice or true/false `questions` as its specialist subject stream. Every available subject must have the same number of questions. At room creation each subject independently randomizes and samples the configured questions-per-round count from its unused questions, so specialist packs can be larger than one round and repeated games avoid previously shown specialist questions until the host resets specialist source usage. `timeLimitSeconds` may differ across subjects; each synchronized step uses the longest timer so all players share one countdown. Specialist questions may be multiple-choice or true/false; closest-number questions remain unsupported in specialist rounds.
- Image URLs must be HTTPS URLs or local `assets/`/`images/` paths, with meaningful `alt` text and licensing credit where needed.
- Write plain JSON only: no comments, trailing commas, JavaScript objects, or undefined values.

Some application rules cannot be expressed fully in JSON Schema and must still be checked by generators: unique question IDs, equal specialist question counts, `minValue < maxValue`, `correctNumber` inside the supplied range, and no meaningful duplicate questions.

Validate a pack structurally with the JSON Schema and semantically with the application validator:

```sh
npx ajv-cli validate --spec=draft2020 \
  -s question-packs/question-pack.schema.json \
  -d path/to/pack.json
node tools/validate-question-pack.mjs path/to/pack.json
```

The application validator in `js/question-pack.js` remains authoritative because it also checks the cross-field rules above; the validation script uses it directly and reports duplicate-question warnings.

## Generating a new pack

When generating a pack in a future session, follow this checklist before import:

1. Start from `question-pack.schema.json` and `sample-brain-burst.json`; write plain JSON with no comments or trailing commas.
2. Choose a stable lowercase pack `id` using letters, numbers, and hyphens. This becomes the `questionPacks/{packId}` database key.
3. Set a short `questionIdPrefix` using letters, numbers, and interior hyphens, maximum 48 characters and ending in a letter or number. If omitted, the pack manager derives the prefix from the pack ID.
4. Give every question a stable unique `id`. For standard questions use the numbered form `<prefix>-q001`, `<prefix>-q002`, and so on, without gaps in a freshly generated pack. Omit `questionIdNextNumber` or set it one higher than the highest allocated number. Never renumber existing questions and never reuse a deleted question number because host usage memory may still reference it.

   The bundled sample intentionally retains legacy two-digit IDs such as `sample-q01` so the pack manager can demonstrate migration; newly generated packs should use three-digit numbering such as `sample-q001`.
5. Keep correct answers, explanations, and image metadata in the host-only pack JSON; do not copy correct answers into player-facing state or public repository content unless the pack is intentionally public sample material.
6. Follow the type-specific rules in `docs/question-pack-schema.md`: exactly four options plus zero-based `correctIndex` for multiple choice, `correctBoolean` without author-supplied options/index for true/false, and `correctNumber` plus optional range/precision/unit for closest-number questions.
7. Validate structurally with the JSON Schema command and semantically with `node tools/validate-question-pack.mjs path/to/pack.json`; fix every validation error before importing. Duplicate question text should also be reviewed even when it is only a warning.
8. Import through the pack manager rather than overwriting `questionPacks` manually. Use replacement only when intentionally updating an existing pack, and do not replace a pack while a live room depends on it.

## Adding packs to the quiz

Real packs are imported directly into the host-only Firebase database rather than added to the static site:

1. Give the file a top-level `"id"`; this becomes the `questionPacks/{packId}` database key.
2. Sign in through `packs.html` (or open **Open pack manager** from `host.html`) with an approved host account.
3. Choose **Import files** and select one or more `.json` files.
4. Review the import summary before confirming. Invalid files are skipped, duplicate IDs within the batch are rejected, and replacement of an existing pack requires the explicit overwrite opt-in plus confirmation.
5. After import, choose the main pack on `host.html` in **Standard question pack**. If a round uses **Specialist subject**, choose **All specialist packs** in **Specialist subject source** to merge every imported specialist-capable pack for players to pick from, or choose one source pack deliberately. Single-subject source packs must have an `id` or `title` beginning `Specialist`.

The local files are read by the host browser and written to Firebase; they are not uploaded to GitHub. Do not replace a pack while a live room is using it. For revised quiz content, keep every existing question `id` stable so usage history remains accurate; use a new pack `id` only when usage history should start cleanly.

Do not commit real quiz packs with answers to this public/static repository unless you are comfortable with players reading the answers. Import real host-only packs into Firebase instead; files in this directory are examples and authoring aids.
