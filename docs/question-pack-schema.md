# Question-pack schema

A question pack is the host-only source material for a quiz. It is stored in the Realtime Database under `questionPacks/{packId}` and must never be copied wholesale into public session state. Only the current public question text, options, index, and time limit are copied into `sessions/{roomCode}/publicQuestion`; `correctIndex` and `explanation` remain host-only until reveal.

## Top-level object

```json
{
  "id": "sample-brain-burst",
  "title": "Sample Brain Burst",
  "description": "A six-question mixed sample pack for development and emulator testing.",
  "version": 1,
  "questions": []
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `id` | recommended | string | letters, numbers, and hyphens; should match the database key |
| `title` | yes | non-empty string | maximum 120 characters |
| `description` | no | string | maximum 240 characters |
| `version` | no | integer | positive integer |
| `questions` | yes | array | 1–50 question objects |

Firebase may represent contiguous numeric arrays as objects internally. The validator accepts either arrays or contiguous numeric-keyed objects for `questions` and `options`.

## Question object

```json
{
  "text": "Which planet is known as the Red Planet?",
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "correctIndex": 1,
  "timeLimitSeconds": 20,
  "explanation": "Mars appears red because iron oxide dust covers much of its surface."
}
```

| Field | Required | Type | Rules |
| --- | --- | --- | --- |
| `text` | yes | non-empty string | maximum 500 characters |
| `options` | yes | array | exactly four non-empty strings, each maximum 160 characters |
| `correctIndex` | yes | integer | `0`–`3`; host-only until reveal |
| `timeLimitSeconds` | yes | integer | `5`–`120` |
| `explanation` | no | string | maximum 500 characters; host-only until reveal |

## Public/private split

Public question state may contain only:

```json
{
  "index": 0,
  "text": "Which planet is known as the Red Planet?",
  "options": ["Venus", "Mars", "Jupiter", "Mercury"],
  "timeLimitSeconds": 20
}
```

Reveal state may add `correctIndex` and `explanation` only after the host closes the question.

## Development sample

`question-packs/sample-brain-burst.json` is deliberately public because it is only development sample content. Real quiz packs should be added directly to the host-only `questionPacks` database location and should not be committed as public static files.
