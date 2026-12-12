# Quiz-Time

Quiz-Time is a planned browser-based multiplayer quiz game. A quizmaster displays the host screen on a TV, while up to seven contestants join and answer from their phone browsers. No phone app installation is required.

## Project status

This repository contains the proposed architecture, Firebase configuration, security model, implementation roadmap, static application shell, animated Buzz host presentation, Firebase client authentication integration, host-only question-pack validation/import/listing, the live room lobby implementation, realtime question flow, changeable answers, configurable reveal timing and question timers, selectable question-flow automation, fixed or speed-bonus scoring, concurrent specialist-subject rounds, randomized large-pack selection with host-level usage memory, live final results, and host-confirmed room-data cleanup.

## High-level design

- **GitHub Pages** hosts the static HTML, CSS, and JavaScript.
- **Firebase Realtime Database** synchronizes room state, players, answers, and scores.
- **Firebase Anonymous Authentication** identifies contestants without requiring player accounts.
- **Firebase Email/Password sign-in** identifies the quiz host on the TV browser, with Google sign-in available as a secondary option.
- **Firebase Security Rules** ensure that only the approved host account can create/control games and that players cannot alter scores or read hidden answers.
- A TV browser displays the lobby, questions, answer progress, and leaderboard.
- Phones act as answer controllers using a room code or QR code.

The initial target is one host display plus up to seven simultaneous players, comfortably within the free Firebase Spark-plan connection allowance.

## Documentation

- [Proposed architecture](docs/architecture.md)
- [Security and abuse-control model](docs/security-model.md)
- [Firebase setup guide](docs/firebase-setup.md)
- [Question-pack schema](docs/question-pack-schema.md)
- [Implementation roadmap](docs/implementation-plan.md)
- [Example Realtime Database rules](database-rules.example.json)

## Important security principle

The public website must never contain a database master key, Firebase service-account credential, embedded host password, or hidden correct answers. The Firebase web configuration object is public by design, but authorization must be enforced by Firebase Authentication and Security Rules.

A password prompt in client-side JavaScript is not sufficient protection because anyone can inspect a public web page. Host access will therefore be based on a real Firebase-authenticated identity.

## MVP scope

Included:

- one quiz host;
- up to seven simultaneous players;
- multiple-choice questions;
- room creation and joining;
- question timer;
- answer changes until the question timer closes;
- host-controlled progression;
- scoring and final leaderboard;
- free-tier hosting and database operation.

Deferred until after the MVP:

- teams;
- player accounts;
- multiple simultaneous rooms at scale;
- server-authoritative scoring;
- App Check enforcement;
- advanced anti-cheating measures;
- question-pack editing UI;
- automated cleanup of old sessions.

## Immediate next steps

1. Create and configure the Firebase project.
2. Enable Anonymous Authentication and Email/Password sign-in, with Google sign-in optional.
3. Create the Realtime Database in locked mode.
4. Review and adapt the example security rules.
5. Implement the static host/player frontend.
6. Test locally using the Firebase emulator suite.
7. Deploy the static site through GitHub Pages.
