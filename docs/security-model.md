# Security and abuse-control model

## Core principle

Quiz-Time's frontend will be public. Therefore, the frontend cannot contain any trusted secrets.

Security must be enforced by Firebase rather than by hiding logic in JavaScript. In particular:

- do not embed a host password in the website;
- do not embed correct answers in publicly readable JavaScript or database paths;
- do not commit Firebase Admin SDK credentials or service-account JSON;
- do not rely on the Firebase web API key being secret;
- do not use Firebase test-mode rules outside temporary local development.

The Firebase web configuration object is public by design. It identifies the Firebase project but does not itself authorize access. Authorization is enforced by Authentication, Security Rules, and optionally App Check.

## Identities

### Host

The host signs in with Firebase Authentication. Email/password is the primary TV-friendly mechanism, with Google sign-in optional as a secondary method.

After the first sign-in, the host's Firebase UID is manually added to:

```text
config/hostUids/{HOST_FIREBASE_UID}: true
```

Only UIDs in this allowlist may:

- create sessions;
- control session state;
- read question packs containing correct answers;
- author, import, replace, duplicate, export, and delete question packs containing correct answers;
- read all submitted answers;
- update scores;
- reveal correct answers;
- write phone remote-control commands and host presence for sessions they own;
- read and maintain their own host-private session-cleanup index.

Email/password sign-in is preferred for the TV browser because it does not require an attached Google account. Firebase verifies the credentials server-side, so the password is never embedded in or exposed by the public JavaScript.

A shared password checked only by public JavaScript would not be secure because anyone could inspect or bypass that check. Firebase Email/Password authentication avoids this problem because credential validation happens in Firebase rather than in the page.

### Players

Players use Firebase Anonymous Authentication.

This gives each browser a stable UID without requiring player accounts. Rules use that UID to ensure a contestant can write only their own player entry and answer submission, and read back only their own submitted answer.

Anonymous authentication is not strong identity verification. It is adequate for casual play, but it does not stop a determined person from generating another anonymous identity.

## Database access controls

The proposed controls are:

1. **Host creation restriction** — only allowlisted host UIDs can create sessions.
2. **Host-only game control** — only the session host can change game state and scores.
3. **Hidden question packs** — correct answers remain readable only by host UIDs, including correct answers for optional specialist subjects.
4. **Player write isolation** — players can write only under their own UID, including their own specialist-subject choice.
5. **Controlled answer changing** — players can overwrite only their own answer while the current question remains open.
6. **Input validation** — names, avatar selections, multiple-choice/True/False answer indexes, finite closest-number values, and timestamps are constrained.
7. **Player cap** — the client enforces the configured seven-player limit. Realtime Database rules cannot count sibling children, so rules focus on per-player write isolation and shape validation.
8. **Answer read isolation** — the host can read all answers, while a player can read only their own submitted answer for refresh restoration. Post-reveal multiple-choice answer distributions are host-published aggregate counts and do not expose individual player choices. Closest-number guesses are published only after the question closes, using player display names rather than auth UIDs.
9. **No client access to host allowlist** — `config/hostUids` is not publicly readable or writable.
10. **Host-only room deletion** — a host can delete only a session whose `meta.hostUid` matches their authenticated UID; players and other hosts cannot delete it.
11. **Host-private usage memory** — `hostPackUsage/{hostUid}` can be read, written, or reset only by that same allowlisted host, not by players or other hosts.
12. **Host-only remote-control channel** — `hostCommands` and `hostPresence` are readable and writable only by the session host. Commands are constrained to five enumerated control types, immutable creation metadata, short status messages, and revision values. The TV executor additionally ignores commands whose `expectedUpdatedAt` no longer matches the live room revision, so delayed or repeated commands cannot retroactively alter a changed game state.
13. **Host-only pack maintenance** — `questionPacks` remains readable and writable only by allowlisted host UIDs. The pack manager validates content before writing and requires explicit client-side confirmation for replacement or deletion; the database rules enforce the host boundary rather than distinguishing create, update, and delete operations.
14. **Host-private session-cleanup indexes** — `hostSessions/{hostUid}` can be read and written only by that same allowlisted host. Entries contain lifecycle timestamps rather than game content and let the host console enumerate only its own rooms for automatic cleanup.

See `database-rules.example.json` for the proposed starting point. It must be tested in the Firebase emulator before production use.

## Abuse of free database allowance

The main quota-abuse concern is a stranger using the public site to create their own rooms or write large amounts of data.

This is mitigated because:

- unauthenticated access is denied;
- anonymous users cannot create sessions;
- anonymous users cannot read question packs;
- anonymous users cannot write scores;
- room writes are constrained to small validated structures;
- players can write only beneath their own UID;
- only the fixed host identity can load hidden question content.

Additional optional protections:

- complete App Check registration, deploy the public site key, monitor request metrics, and enforce Realtime Database access in the Firebase console;
- monitor Firebase usage in the console;
- remove or rotate unused question packs;
- use the automatic or host-controlled room-data deletion flows for finished sessions;
- keep the project on the Spark plan so exceeding free quotas does not silently create charges.

App Check raises the cost of abuse but is not a complete guarantee against a determined attacker.

## Cheating threats

### Reading correct answers early

Mitigation:

- keep correct answers only in `questionPacks`;
- restrict `questionPacks` reads to host UIDs;
- copy only question text and public answer-input metadata into `publicQuestion`;
- publish `correctIndex` or `correctNumber` only in the `reveal` state; true/false `correctBoolean` values remain host-only in packs while public questions contain only the binary choices.

### Changing scores

Mitigation:

- players have no write permission under `scores`;
- only the session host can write score updates.

### Submitting as another player

Mitigation:

- answer paths include the writer's UID;
- rules require `auth.uid === $uid`.

### Changing an answer after the question closes

Players may intentionally overwrite their own answer while the current question is open. Mitigation for late or cross-question changes:

- rules require the session state to be `question`;
- rules require the answer key to equal the current string `meta/questionKey`;
- rules require `now <= meta/questionEndsAt`;
- `submittedAt` must be within the active question window and close to the server's current time;
- overwriting an answer cannot move `submittedAt` backwards, so changing an answer cannot manufacture a faster response time;
- players can write only their own UID and cannot write in `lobby`, `reveal`, or `finished` states.

### Host manipulation

The host is trusted in the MVP. They control progression and scoring. This is appropriate for a casual hosted quiz, but it means the system is not suitable for high-stakes competitive play.

Stronger protection would require server-authoritative logic using Cloud Functions or another backend. In that design, clients would submit answers while a trusted server component closes questions, calculates scores, and reveals answers.

## Browser and transport security

Firebase client connections use encrypted transport. GitHub Pages is served over HTTPS. No quiz secrets should be stored in browser local storage beyond ordinary Firebase authentication tokens managed by the SDK. A localhost-only App Check debug token may be placed in local storage explicitly during development; it must never be committed and should be removed after testing.

Players should not be asked for personal information. Nicknames should be treated as untrusted text and rendered safely to prevent HTML/script injection.

## Repository security

Because the repository is public:

- never commit `.env` files containing secrets;
- never commit Firebase service-account JSON;
- never commit GitHub tokens;
- treat Firebase web config as public but still avoid adding unrelated keys;
- review changes before copying configuration values into the repository.

GitHub Pages sites are publicly reachable even when a private repository is used on plans that support private Pages publishing. Public visibility should therefore be assumed regardless.

## Operational security checklist

Before first real use:

- [ ] Database created in locked mode.
- [ ] Anonymous Authentication enabled.
- [ ] Email/Password sign-in enabled.
- [ ] Google sign-in enabled if the optional secondary host method is desired.
- [ ] Host account signed in once.
- [ ] Host UID copied into `config/hostUids` manually.
- [ ] Example rules adapted and emulator-tested.
- [ ] Production rules deployed.
- [ ] Correct answers confirmed not visible in browser developer tools.
- [ ] Test player cannot write scores.
- [ ] Test player cannot submit twice.
- [ ] Test player cannot create a session.
- [ ] Firebase usage alerts reviewed.
