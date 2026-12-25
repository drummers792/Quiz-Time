# Quiz-Time

Quiz-Time is a live browser-based multiplayer party quiz. A quizmaster displays the host screen on a TV while up to seven contestants join and answer from their phone browsers; no phone app installation is required.

## Current status

The Firebase-backed game is implemented and emulator-tested, including:

- secure host sign-in and anonymous player sign-in;
- room codes, QR joining, live lobbies, rejoining, and automatic cleanup of inactive rooms;
- player-selectable comic avatar medallions and colour identities;
- multiple-choice, picture, true/false, and closest-number questions;
- optional concurrent specialist-subject rounds;
- configurable rounds with per-round question counts and Standard, Lightning, Double Points, True/False, Wager, and Specialist types;
- theatrical round transitions with Buzz, type-specific stingers, distinct round-type presentation, and a reusable display-theme system with an optional Christmas layer;
- context-aware Buzz voice commentary for answer patterns, streaks, close games, and final results;
- changeable answers, configurable reveal timing, automation, and question timer overrides;
- fixed or speed-bonus scoring with final round/question breakdowns;
- randomized selection from large question packs with host-level usage memory;
- a host-only pack manager for structured standard-question editing, validated imports, duplicate detection, JSON export, duplication, and safeguarded deletion/replacement;
- host and player sound controls, plus optional player vibration feedback;
- an audience presentation mode that hides host chrome and auto-fades presentation controls on the TV display;
- a signed-in phone host remote that queues start/advance/reveal/automation/end commands for the authoritative TV browser.

## Architecture

- **GitHub Pages** hosts the static HTML, CSS, JavaScript, images, and audio.
- **Firebase Realtime Database** synchronizes room state, players, answers, and scores.
- **Firebase Anonymous Authentication** identifies contestants without requiring player accounts.
- **Firebase Email/Password sign-in** identifies the quiz host, with Google sign-in available as a secondary option.
- **Firebase Security Rules** ensure that only approved host users can control games and that players cannot alter scores or read hidden answers.
- **Optional Firebase App Check support** can be activated with reCAPTCHA Enterprise after Firebase console registration; enforcement remains a staged console-controlled rollout step.

The initial target is one host display plus up to seven simultaneous players, comfortably within normal small-party usage.

## GitHub Pages deployment checklist

1. Merge the current release branch into `main`.
2. Publish `database-rules.example.json` to the Firebase Realtime Database rules.
3. Enable GitHub Pages for the repository root or chosen publishing branch.
4. Add the GitHub Pages hostname to Firebase Authentication authorized domains.
5. Confirm Anonymous Authentication, Email/Password sign-in, and the host account exist in Firebase.
6. Import or create a validated host-only question pack in the pack manager.
7. Smoke-test hosting, phone joining, answering, reveal, scoring, sound unlock, and room cleanup from the public HTTPS URL.

## Local development

Serve the repository root over HTTP, then open `index.html` through that server:

```sh
python3 -m http.server 8081
```

Use the Firebase emulator suite for repeatable end-to-end testing. Do not use production player data or the real host password in emulator tests.

## Documentation

- [Architecture](docs/architecture.md)
- [Security and abuse-control model](docs/security-model.md)
- [Firebase setup guide](docs/firebase-setup.md)
- [Question-pack schema](docs/question-pack-schema.md)
- [Implementation roadmap](docs/implementation-plan.md)
- [Example Realtime Database rules](database-rules.example.json)

## Security principle

The public website must never contain a database master key, Firebase service-account credential, embedded host password, or hidden correct answers. The Firebase web configuration object is public by design, but authorization must be enforced by Firebase Authentication and Security Rules.
