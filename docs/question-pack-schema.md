# Question-pack schema

A question pack is the host-only source material for a quiz. It is stored in the Realtime Database under `questionPacks/{packId}` and must never be copied wholesale into public session state. Only the current public question text, answer input metadata, index, and time limit are copied into `sessions/{roomCode}/publicQuestion`; `correctIndex`, `correctBoolean`, `correctNumber`, and `explanation` remain host-only until reveal.

A machine-readable JSON Schema for authoring tools lives at `question-packs/question-pack.schema.json`, with generation notes and a step-by-step authoring checklist in `question-packs/README.md`. JSON Schema checks the structure, while the application validator in `js/question-pack.js` remains authoritative for cross-field rules such as unique question IDs, specialist stream lengths, and numeric range consistency.

## Top-level object

```json
{
  "id": "sample-brain-burst",
  "title": "Sample Brain Burst",
  "description": "A twenty-three-question mixed sample pack for development and emulator testing.",
  "version": 1,
  "questionIdPrefix": "sample",
  "questions": [],
  "specialistRound": {
    "title": "Specialist subjects",
    "subjects": {}
  }
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `id` | yes | string | letters, numbers, and hyphens; becomes the database key |
| `title` | yes | non-empty string | maximum 120 characters |
| `description` | no | string | maximum 240 characters |
| `version` | no | integer | positive integer |
| `questionIdPrefix` | no | string | letters, numbers, and interior hyphens; maximum 48 characters; must end in a letter or number; used by the pack manager for numbered question IDs |
| `questionIdNextNumber` | no | integer | `1`–`999999`; pack-manager allocation counter so deleted question numbers are not reused; generators may omit it for a new pack |
| `questions` | standard packs | array | 1–200 question objects; omit or empty only for a specialist-only pack |
| `specialistRound` | no | object | optional specialist-subject round, described below |

Firebase may represent contiguous numeric arrays as objects internally. The validator accepts either arrays or contiguous numeric-keyed objects for `questions` and `options`.

## Question object

```json
{
  "id": "science-red-planet",
  "type": "multiple-choice",
  "text": "Which planet is known as the Red Planet?",
  "image": {
    "url": "https://example.com/mars.jpg",
    "alt": "The planet Mars against a black sky",
    "credit": "Image credit or licence note"
  },
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "correctIndex": 1,
  "timeLimitSeconds": 20,
  "explanation": "Mars appears red because iron oxide dust covers much of its surface."
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `id` | recommended | string | unique within the pack; letters, numbers, and hyphens; maximum 64 characters |
| `type` | no | string | `multiple-choice` by default, `true-false`, or `closest-number` |
| `text` | yes | non-empty string | maximum 500 characters |
| `image` | no | object | optional picture clue; see image object rules below |
| `options` | multiple-choice only | array | exactly four options; each is either a non-empty string maximum 160 characters or an object containing `text`, `image`, or both |
| `correctIndex` | multiple-choice only | integer | `0`–`3`; host-only until reveal |
| `correctBoolean` | true/false only | boolean | host-only until reveal |
| `timeLimitSeconds` | yes | integer | `5`–`120` |
| `explanation` | no | string | maximum 500 characters; host-only until reveal |
| `round` | no | integer | legacy fallback only; ignored when a room selects randomized questions |


### True/false question object

A true/false question gives players two large binary choices. Authors supply only the hidden Boolean answer; the app creates public `True`/`False` options and derives a zero-based `correctIndex` internally at reveal/scoring time.

```json
{
  "type": "true-false",
  "text": "The Great Wall of China is visible from the Moon with the naked eye.",
  "correctBoolean": false,
  "timeLimitSeconds": 15,
  "explanation": "This is a persistent myth; the wall is not visible from the Moon unaided."
}
```

True/false questions must not include author-supplied `options` or `correctIndex`. They can appear in normal mixed standard rounds and in specialist subject streams. Selecting the dedicated **True/False** round type guarantees that round uses only unused true/false questions.

### Closest-number question object

A closest-number question asks every player for a numeric guess. The nearest final answer wins; tied differences all score.

```json
{
  "type": "closest-number",
  "text": "How many keys does a standard piano have?",
  "correctNumber": 88,
  "minValue": 0,
  "maxValue": 200,
  "decimalPlaces": 0,
  "unit": "keys",
  "timeLimitSeconds": 20,
  "explanation": "A standard modern piano has 88 keys."
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `correctNumber` | yes | finite number | ±1,000,000,000,000; host-only until reveal |
| `minValue` | no | finite number | public input hint; must be below `maxValue` when both are present |
| `maxValue` | no | finite number | public input hint; `correctNumber` must remain within any supplied range |
| `decimalPlaces` | no | integer | `0`–`3`; controls phone input stepping/display precision |
| `unit` | no | string | maximum 40 characters; public display unit |

Closest-number questions must not include `options` or `correctIndex`. They are currently supported for standard randomized questions only and remain unsupported in specialist subject rounds; specialist questions may be multiple-choice or true/false.

Stable question IDs support host-level usage memory. New packs should define them explicitly. When `questionIdPrefix` is present, the pack manager allocates new and duplicated standard questions as `<prefix>-q001`, `<prefix>-q002`, and so on. It uses `questionIdNextNumber` when present; when an existing pack without a counter is opened, the manager seeds the draft counter after the highest existing numbered ID so later deletions cannot cause reuse. Existing IDs are never renumbered, and allocated sequence numbers are not reused after deletion because usage memory may still reference them. When the prefix is omitted, the pack manager derives it from the pack ID. Packs without question IDs remain usable: the app derives deterministic IDs from question text and options, but editing a legacy question effectively creates a new usage-history identity.

## Images

A question may include one picture clue through `image`. Any answer option may also include an image by using an object rather than a plain string:

```json
{
  "text": "Correct-answer pose",
  "image": {
    "url": "assets/host/buzz-correct.webp",
    "alt": "Buzz celebrating a correct answer",
    "credit": "Quiz-Time generated character art"
  }
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `image.url` | yes | non-empty string | maximum 1000 characters; must be an `https://` URL or an `assets/`/`images/` relative path |
| `image.alt` | yes | non-empty string | maximum 240 characters |
| `image.credit` | no | string | maximum 240 characters; use for source/licence attribution |

Images are public once the question is shown. Do not place secret answer-revealing filenames or private assets in image URLs. The host is responsible for using images they own, generated assets, or properly licensed/attributed material.

## Randomized session selection

When creating a room, the host chooses:

- how many standard questions each individual round should use;
- how many rounds the game should have and what type each round uses;
- whether to reset usage history for the selected pack.

The total standard-question count is the sum of the per-round counts for non-specialist rounds. The app shuffles all currently unused standard questions without replacement and stores the selected question IDs in `sessions/{roomCode}/meta.questionOrder`. The room then uses that order instead of the pack's original ordering. Dynamic rounds are calculated from the configured round count, so per-round reveal still has meaningful boundaries. Each round can be Standard, Lightning, Double Points, True/False, Wager, or one permitted Specialist round. Wager rounds draw from the general unused question pool.

Usage memory is host-level and stored under `hostPackUsage/{hostUid}/{packId}/{questionId}`. A question is written there only after it is publicly shown in a room. Abandoned lobbies therefore do not consume questions. The host can delete the standard pack's usage node through the standard reset control, or the selected specialist sources' usage nodes through the specialist reset control, when they want the full pack available again.

Specialist rounds use the same host-level usage memory per source pack: each subject samples unused questions at room creation, and questions are marked used only when the synchronized specialist question is publicly shown for a subject chosen by at least one player.

## Optional specialist round

A pack may include one optional specialist round. It is additional host-only source material and is independent from the standard `questions` list. The host can include it by choosing Specialist subject for one round when starting a session. Room setup selects the standard question pack and specialist subject pack independently, so a specialist-only pack may omit `questions` or leave it empty while a separate main pack supplies standard questions.

```json
{
  "specialistRound": {
    "title": "Specialist subjects",
    "subjects": {
      "science": {
        "title": "Science",
        "questions": []
      },
      "music": {
        "title": "Music",
        "questions": []
      }
    }
  }
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `specialistRound.title` | yes | non-empty string | maximum 120 characters |
| `specialistRound.subjects` | yes | object | 2–20 subject entries; keys use letters, numbers, and hyphens |
| subject `title` | yes | non-empty string | maximum 80 characters |
| subject `questions` | yes | array | 1–50 question objects using the normal question schema |

Every subject must contain the same number of questions. `timeLimitSeconds` may differ across subjects; for each synchronized step the host uses the longest value so all players share one fair countdown. Correct answers and explanations remain host-only and use the same reveal rules as standard questions. Closest-number questions are rejected inside specialist subjects in this version; multiple-choice and true/false questions are supported.

Players may choose duplicate subjects. A subject is therefore a question stream, not a one-player-only resource.

### Single-subject specialist packs

A simpler authoring form is one pack per specialist topic. Give the pack an `id` or `title` beginning `Specialist` (for example `specialist-films` or `Specialist: Films`) and put the topic questions in the normal top-level `questions` array. Quiz-Time treats those standard multiple-choice questions as one specialist subject stream and can merge multiple such packs at room creation. Players then choose the topic they want; the host does not need to merge the files manually.

All specialist subject streams offered together must still have the same number of questions and use multiple-choice or true/false questions. At room creation each subject independently randomizes and samples the configured questions-per-round count from its unused questions, so packs may be larger than the round and repeated games avoid previously shown specialist questions until usage is reset. Timers may differ; each synchronized step uses the longest timer. Closest-number questions remain unsupported in specialist rounds. A room can offer up to 20 combined subjects.

## Public/private split

Public question state may contain only:

```json
{
  "index": 0,
  "type": "multiple-choice",
  "text": "Which planet is known as the Red Planet?",
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "timeLimitSeconds": 20,
  "round": 1
}
```

Reveal state may add `correctIndex` or `correctNumber`, `explanation`, the question text, image, answer input metadata, aggregate multiple-choice `distribution` counts, or post-close closest-number guesses only after the host closes the question or questions being reviewed. Including the text/options in reveal state lets players review earlier questions when the host chooses per-round or end-of-game reveals. Distribution is aggregate-only and does not expose which player chose which multiple-choice answer. Closest-number reveal rows are published only after answers close and use display names, never auth UIDs.

## Development sample

`question-packs/sample-brain-burst.json` is deliberately public because it is only development sample content. It contains twenty-three explicitly IDed standard questions, including one picture-clue question, one picture-option question using Quiz-Time's generated Buzz art, eight true/false questions, and one closest-number question, plus a two-step, three-subject specialist round so randomized selection, usage memory, picture rendering, numeric answering, concurrent specialist play, and host reveal-timing modes can be tested. Real quiz packs should be added directly to the host-only `questionPacks` database location and should not be committed as public static files.
