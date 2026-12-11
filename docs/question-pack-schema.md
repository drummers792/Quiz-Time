# Question-pack schema

A question pack is the host-only source material for a quiz. It is stored in the Realtime Database under `questionPacks/{packId}` and must never be copied wholesale into public session state. Only the current public question text, options, index, and time limit are copied into `sessions/{roomCode}/publicQuestion`; `correctIndex` and `explanation` remain host-only until reveal.

## Top-level object

```json
{
  "id": "sample-brain-burst",
  "title": "Sample Brain Burst",
  "description": "A six-question mixed sample pack for development and emulator testing.",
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
| `questions` | yes | array | 1–50 question objects |
| `specialistRound` | no | object | optional specialist-subject round, described below |

Firebase may represent contiguous numeric arrays as objects internally. The validator accepts either arrays or contiguous numeric-keyed objects for `questions` and `options`.

## Question object

```json
{
  "text": "Which planet is known as the Red Planet?",
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "correctIndex": 1,
  "timeLimitSeconds": 20,
  "round": 1,
  "explanation": "Mars appears red because iron oxide dust covers much of its surface."
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `text` | yes | non-empty string | maximum 500 characters |
| `options` | yes | array | exactly four non-empty strings, each maximum 160 characters |
| `correctIndex` | yes | integer | `0`–`3`; host-only until reveal |
| `timeLimitSeconds` | yes | integer | `5`–`120` |
| `round` | no | integer | `1`–`20`; missing means round 1. Rounds must start at 1 and be contiguous and non-decreasing |
| `explanation` | no | string | maximum 500 characters; host-only until reveal |

## Optional specialist round

A pack may include one optional specialist round. It is additional host-only source material and is independent from the normal linear `questions` list. The host can include or skip it when starting a session.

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
| subject `questions` | yes | array | question objects using the normal question schema |

Every subject must contain the same number of questions. For each synchronized step, the `timeLimitSeconds` values must match across subjects so all players advance together. Correct answers and explanations remain host-only and use the same reveal rules as normal questions.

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

Reveal state may add `correctIndex`, `explanation`, the question text, and the answer options only after the host closes the question or questions being reviewed. Including the text/options in reveal state lets players review earlier questions when the host chooses per-round or end-of-game reveals.

## Development sample

`question-packs/sample-brain-burst.json` is deliberately public because it is only development sample content. It divides its six standard questions into two rounds and includes a two-step, three-subject specialist round so concurrent specialist play and host reveal-timing modes can be tested. Real quiz packs should be added directly to the host-only `questionPacks` database location and should not be committed as public static files.
