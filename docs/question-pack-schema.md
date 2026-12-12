# Question-pack schema

A question pack is the host-only source material for a quiz. It is stored in the Realtime Database under `questionPacks/{packId}` and must never be copied wholesale into public session state. Only the current public question text, options, index, and time limit are copied into `sessions/{roomCode}/publicQuestion`; `correctIndex` and `explanation` remain host-only until reveal.

## Top-level object

```json
{
  "id": "sample-brain-burst",
  "title": "Sample Brain Burst",
  "description": "A fourteen-question mixed sample pack for development and emulator testing.",
  "version": 1,
  "questions": [],
  "specialistRound": {
    "title": "Specialist subjects",
    "subjects": {}
  }
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `id` | recommended | string | letters, numbers, and hyphens; should match the database key |
| `title` | yes | non-empty string | maximum 120 characters |
| `description` | no | string | maximum 240 characters |
| `version` | no | integer | positive integer |
| `questions` | yes | array | 1–200 question objects |
| `specialistRound` | no | object | optional specialist-subject round, described below |

Firebase may represent contiguous numeric arrays as objects internally. The validator accepts either arrays or contiguous numeric-keyed objects for `questions` and `options`.

## Question object

```json
{
  "id": "science-red-planet",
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
| `text` | yes | non-empty string | maximum 500 characters |
| `image` | no | object | optional picture clue; see image object rules below |
| `options` | yes | array | exactly four options; each is either a non-empty string maximum 160 characters or an object containing `text`, `image`, or both |
| `correctIndex` | yes | integer | `0`–`3`; host-only until reveal |
| `timeLimitSeconds` | yes | integer | `5`–`120` |
| `explanation` | no | string | maximum 500 characters; host-only until reveal |
| `round` | no | integer | legacy fallback only; ignored when a room selects randomized questions |

Stable question IDs support host-level usage memory. New packs should define them explicitly. Packs without IDs remain usable: the app derives deterministic IDs from question text and options, but editing a legacy question effectively creates a new usage-history identity.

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

- how many standard questions to use;
- how many selected questions form a round;
- whether to reset usage history for the selected pack.

The app shuffles all currently unused standard questions without replacement and stores the selected question IDs in `sessions/{roomCode}/meta.questionOrder`. The room then uses that order instead of the pack's original ordering. Dynamic rounds are calculated from the host-selected round size, so per-round reveal still has meaningful boundaries.

Usage memory is host-level and stored under `hostPackUsage/{hostUid}/{packId}/{questionId}`. A question is written there only after it is publicly shown in a room. Abandoned lobbies therefore do not consume questions. The host can delete the pack's usage node through the reset control when they want the full pack available again.

The optional specialist round is not randomized in this version.

## Optional specialist round

A pack may include one optional specialist round. It is additional host-only source material and is independent from the standard `questions` list. The host can include or skip it when starting a session.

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
| `specialistRound.subjects` | yes | object | 2–8 subject entries; keys use letters, numbers, and hyphens |
| subject `title` | yes | non-empty string | maximum 80 characters |
| subject `questions` | yes | array | 1–50 question objects using the normal question schema |

Every subject must contain the same number of questions. For each synchronized step, the `timeLimitSeconds` values must match across subjects so all players advance together. Correct answers and explanations remain host-only and use the same reveal rules as standard questions.

Players may choose duplicate subjects. A subject is therefore a question stream, not a one-player-only resource.

## Public/private split

Public question state may contain only:

```json
{
  "index": 0,
  "text": "Which planet is known as the Red Planet?",
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "timeLimitSeconds": 20,
  "round": 1
}
```

Reveal state may add `correctIndex`, `explanation`, the question text, image, answer options, and aggregate `distribution` counts only after the host closes the question or questions being reviewed. Including the text/options in reveal state lets players review earlier questions when the host chooses per-round or end-of-game reveals. Distribution is aggregate-only and does not expose which player chose which answer.

## Development sample

`question-packs/sample-brain-burst.json` is deliberately public because it is only development sample content. It contains fourteen explicitly IDed standard questions, including one picture-clue question and one picture-option question using Quiz-Time's generated Buzz art, plus a two-step, three-subject specialist round so randomized selection, usage memory, picture rendering, concurrent specialist play, and host reveal-timing modes can be tested. Real quiz packs should be added directly to the host-only `questionPacks` database location and should not be committed as public static files.
