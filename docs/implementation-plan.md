# Implementation roadmap

This roadmap breaks the project into small milestones that can become GitHub issues later. No time estimates are included; priority and verifiable acceptance criteria are more useful at this stage.

## Current delivery status and remaining roadmap

The original MVP milestones have been completed, along with these later presentation and gameplay phases:

- GitHub Pages deployment and live Firebase-hosted gameplay;
- large randomized question packs with host-level usage memory and reset controls;
- concurrent specialist-subject rounds across embedded or separate `Specialist` packs;
- configurable round types and independent per-round question counts;
- true/false, picture, and closest-number question types;
- theatrical round transitions, articulated Buzz animation, Ryan voice clips, and contextual commentary;
- player avatar medallions and independent colour identities;
- presentation-mode host controls for question flow, automation, and session ending;
- wager rounds with secret staking, score-dependent caps, exact signed scoring, and public wager-result presentation;
- phone-based host remote control, with the TV browser remaining authoritative for timing, scoring, reveal execution, and automation;
- question-pack authoring and management, including structured standard-question editing, pack-level numbered question-ID allocation, per-file import validation, duplicate detection, JSON export, duplication, and safeguarded replacement/deletion;
- automatic host-operated cleanup of inactive indexed sessions, plus optional Firebase App Check client initialization for a staged reCAPTCHA Enterprise rollout.
- showtime presentation polish, including a finale podium ceremony, circular countdown urgency, question/reveal choreography, animated answer distribution, and leaderboard score/rank movement.

### Immediate operational follow-ups

- Publish the current production Firebase Realtime Database rules after each rules-affecting merge; the latest rules add the host-private `hostSessions` cleanup index in addition to the earlier wager and phone-remote-control nodes.
- To activate App Check, create and register a score-based reCAPTCHA Enterprise key, copy the public site key into `js/firebase-config.js`, deploy the site, monitor App Check metrics, and only then enforce Realtime Database access in the Firebase console.
- Hard-refresh the deployed host/player pages and run one live smoke game after rules publication.
- Import and validate the real standard and specialist question packs in the pack manager when their generation work is ready.

### Presentation polish roadmap

Recommended order after the presentation audit:

1. **Phase A — showtime polish (implemented)** — finale ceremony, circular timer urgency, answer/reveal choreography, animated answer distribution, and leaderboard score movement.
2. **Phase B — phone experience polish (implemented)** — player selection/reveal reactions, winner feedback, avatar and lobby presentation, and optional haptics.
3. **Phase C — host presentation operations (implemented)** — auto-fading presentation controls, clearer host-sidebar grouping, destructive-action separation, and remote-control hierarchy.
4. **Phase D — audio/visual refinement (implemented)** — remastered effects, round-type stingers, distinct round-type visual treatments, orientation-aware picture-question composition, and an optional Christmas display mode. Music replacement remains paused.
5. **Phase E — broadcast stage and scene direction (implemented)** — virtual studio environment, bundled broadcast typography, round-specific lighting identities, stronger countdown urgency lighting, and scene-transition sweeps.
6. **Phase F — reveal and finale ceremony (implemented)** — staged answer/room/scores reveal ritual, point deltas and count-up scoring, staircase podium ceremony, winner crowns, spotlights, and denser confetti.
7. **Phase H — synchronized phone immersion (implemented)** — round-mirrored phone scene lighting and motifs, critical-countdown phone lighting, strengthened lock-in feedback, outcome-colored reveal reactions, count-up scoring, and winner spotlight/confetti treatment.
8. **Phase G — Buzz stage direction (implemented)** — entrances, reaction close-ups, improved posing/blocking, stage marks, outcome lighting, and finale ceremony direction using the existing approved Buzz artwork.
9. **Phase I — theme system (implemented)** — a shared display-theme registry normalizes seasonal theme state across host and player clients while preserving the legacy Christmas room flag, with Christmas styling activated through reusable theme attributes.

### Remaining feature roadmap

Recommended priority order:

1. **Music replacement (currently paused)** — properly licensed or generated music that fits the game show presentation without third-party licensing risk.

### Larger optional platform work

These are valuable but are not required for the current party-game experience:

- server-authoritative scoring with Cloud Functions;
- multiple simultaneous rooms;
- team play;
- player accounts and persistent statistics.

## Product assumptions and proposed defaults

These defaults can be changed before implementation:

- Maximum players per room: **7**
- Question types: **four-option multiple choice**, true/false, and closest-number questions
- Default question duration: **20 seconds**
- Player can submit only once per question
- Host controls when each question starts and ends
- Host calculates and writes scores
- Initial interface language: **English**
- Initial visual style: high-contrast, large-text TV display with simple mobile controls

## Open decisions

1. Should scoring include a speed bonus or simply award fixed points for correct answers?
2. Should players be able to change an answer before time expires, or is first submission final?
3. Should correct answers show explanations?
4. Should questions support images in the MVP or only text?
5. What visual theme/branding should Quiz-Time use?
6. What license, if any, should be attached to the public repository?
7. Should room codes be six or eight characters?
8. Should finished sessions be deleted automatically or retained for review?

Recommended MVP decisions:

- use fixed points first, then add speed bonus after the basic game works;
- make first submission final because it simplifies rules and gameplay;
- support optional text explanations;
- defer image questions;
- use a six-character unambiguous room code.

## Milestone 0 — repository and cloud setup

### Tasks

- Create the public GitHub repository.
- Add this planning documentation.
- Create the Firebase project.
- Enable Anonymous and Email/Password authentication, with Google optional.
- Create the Realtime Database in locked mode.
- Decide the initial question-pack JSON format.

### Acceptance criteria

- Repository is publicly accessible.
- Firebase project exists on the Spark plan.
- Database starts with locked/default-deny access.
- Host authentication method is agreed.

## Milestone 1 — static application shell

### Tasks

- Create `index.html`, `host.html`, and `play.html`.
- Add shared CSS responsive layouts.
- Implement navigation between host and player flows.
- Add placeholders for lobby, question, reveal, and finished states.
- Keep implementation dependency-light; plain HTML/CSS/JavaScript is sufficient initially.

### Acceptance criteria

- Pages can be opened locally in a browser.
- TV layout remains readable at distance.
- Player layout is usable on a narrow phone viewport.
- No Firebase secret or service-account credential exists in the repository.

## Milestone 2 — Firebase client integration

### Tasks

- Add Firebase modular SDK imports.
- Add the public Firebase web configuration.
- Implement Email/Password sign-in/sign-out for the host, with Google as an optional secondary method.
- Implement anonymous sign-in for players.
- Add error handling for unavailable network/database connectivity.
- Add a small diagnostic display during development.

### Acceptance criteria

- Host can sign in using email/password.
- Player browser receives an anonymous UID.
- Authentication state survives a normal page refresh.
- No player-facing sign-in complexity is introduced.

## Milestone 3 — question-pack model

### Tasks

- Define and document the question-pack JSON schema.
- Validate pack structure client-side before use.
- Implement host-only reading of `questionPacks`.
- Provide one small sample pack for emulator testing.
- Ensure correct answers never appear in public session state.

### Acceptance criteria

- Host can list and select an available pack.
- Player cannot read the pack directly.
- Malformed packs produce a clear host-facing error.

## Milestone 4 — room creation and lobby

### Tasks

- Generate collision-resistant, human-friendly room codes.
- Create `sessions/{roomCode}` only when absent.
- Write initial session metadata atomically.
- Render room code prominently on TV.
- Generate a QR code linking to the player URL.
- Implement player nickname entry and join writes.
- Implement host/player subscriptions to the lobby list.
- Implement basic presence using `onDisconnect`.

### Acceptance criteria

- Only the allowlisted host can create a room.
- Up to seven players can join.
- An eighth player is rejected with a friendly message.
- Players cannot overwrite each other's entries.
- Disconnects are reflected in the host lobby.

## Milestone 5 — question flow

### Tasks

- Implement host question selection and progression.
- Copy only public question data into `publicQuestion`.
- Write `questionEndsAt` and state transitions.
- Subscribe player clients to current public state.
- Display countdown on host and player devices.
- Handle host advancing early when all players have answered.
- Offer host-selectable manual, auto-question, and fully automatic flow modes with pause/resume.
- Offer an optional room-level question timer override while retaining pack-defined per-question timing as the default.

### Acceptance criteria

- TV and all joined phones move into question state together.
- Correct answer is not visible to player clients.
- Countdowns are broadly synchronized.
- Refreshing a client restores the current game state.
- Automatic modes advance only after the shared question timer expires, preserve host-controlled reveal boundaries where selected, and can be paused without ending the room.
- A room timer override applies consistently to every question; leaving it blank uses each question's pack timing.

## Milestone 6 — answer submission

### Tasks

- Implement large mobile answer buttons.
- Write answers to `answers/{questionIndex}/{uid}`.
- Keep controls open after submission so the player can change their answer before the timer expires.
- Show the currently recorded answer clearly.
- Track submitted count on host screen.
- Reject malformed, late, cross-question, or non-player submissions through rules.

### Acceptance criteria

- Player cannot submit as someone else.
- Player can overwrite only their own answer while the current question remains open.
- Player cannot submit in `lobby`, `reveal`, or `finished` states, after the timer, or for another question index.
- Host answer count updates in realtime.

## Milestone 7 — reveal and scoring

### Tasks

- Implement host question close/reveal action.
- Let the host choose reveal timing per room: after each question, after each pack-defined round, or at the end of the game.
- Read correct answers from the host-only question pack.
- Calculate scores in host client using idempotent cumulative recomputation.
- Offer fixed scoring or speed-bonus scoring per room, with overwrite timestamps protected against backwards manipulation.
- Write score updates and reveal data.
- Step through deferred answers in order on TV and phones, including the original question text.
- Show per-player points gained.
- Show leaderboards after reveals and at the end.

### Acceptance criteria

- Players cannot write their own scores.
- Correct players receive expected points.
- Incorrect and absent answers receive zero.
- Leaderboard ordering is deterministic.

## Milestone 7A — specialist-subject round

### Tasks

- Extend the question-pack schema with one optional `specialistRound` containing multiple subject-specific question sets.
- Validate that every subject has the same number of questions and matching per-step time limits.
- Add a host option to include or skip the specialist round for a session.
- Add a `specialist-select` state in which each player independently chooses a subject on their phone.
- Allow duplicate subject choices; subjects are not exclusive.
- Write the chosen subject onto the player's own session entry.
- Run the specialist questions concurrently in synchronized steps, with each player receiving questions from their chosen subject.
- Publish only public question text/options for the current step; keep correct answers host-only until reveal.
- Show a player-by-subject progress board on the TV rather than all full question text.
- Score each player against their own subject's correct answers.

### Acceptance criteria

- The host can enable or skip the specialist round when starting a session.
- Each player can independently choose any subject, including a subject already chosen by another player.
- Players on different subjects receive different questions concurrently.
- Players cannot read specialist correct answers before reveal.
- TV progress remains readable with seven players.
- Scoring treats all subjects equally and remains deterministic.

## Milestone 7B — randomized large-pack selection

### Tasks

- Raise the standard pack capacity to 200 questions and support stable unique question IDs.
- Let the host choose the number of standard questions and the number of questions per dynamically generated round.
- Shuffle all currently unused standard questions without replacement when creating a room and store the selected ID order in session metadata.
- Maintain host-level usage memory under `hostPackUsage/{hostUid}/{packId}`, writing each question only when it is publicly shown.
- Show total/used/unused counts and cap the selectable question count at the unused count.
- Provide an explicit host-controlled usage reset for the selected pack.
- Keep specialist-subject streams unchanged in the first pass.

### Acceptance criteria

- Questions never repeat within a randomized session.
- Previously shown questions are excluded from later rooms for the same host until usage is reset.
- Abandoned lobbies do not consume questions.
- Dynamic round boundaries work with per-round reveal.
- Legacy packs without explicit IDs validate through deterministic migration IDs.
- Players cannot read or write host usage memory.

## Milestone 7C — picture questions and answer distributions

### Tasks

- Extend the question-pack schema with optional question images and image-capable answer options.
- Render picture clues and answer images responsively on the TV host screen and phones.
- Publish aggregate answer-distribution counts with each standard or specialist reveal.
- Show distributions after reveal without exposing individual player choices.

### Acceptance criteria

- Packs validate image URL/alt/credit fields and reject malformed image options.
- Text-only packs and randomized question ordering continue to work unchanged.
- Picture clues and image answer options render on host and player screens, including reveal review.
- Distribution counts match submitted answers and specialist distributions are filtered per subject.
- Players cannot infer which individual chose which answer from public reveal state.

## Milestone 7D — closest-number questions

### Tasks

- Extend the pack schema with standard-round `closest-number` questions, numeric bounds, decimal precision, and units.
- Render phone number input with overwrite-until-close semantics and refresh restoration.
- Compute nearest-answer winners and ties, preserving fixed/speed scoring.
- Publish correct numbers and post-close numeric answer rows using display names but no auth UIDs.
- Extend answer-shape security validation so numeric and multiple-choice writes cannot be mixed.

### Acceptance criteria

- Multiple-choice packs and randomized ordering continue unchanged.
- Numeric players can submit, overwrite, refresh, and resume an answer before time expires.
- Nearest answers and ties score correctly in fixed and speed modes.
- Host/player reveals show the correct number, differences, and winners without exposing raw answer UIDs.
- Rules accept the correct answer shape and reject wrong-shape or out-of-range submissions.

## Milestone 7E — configurable round types

### Tasks

- Let the host choose the number of rounds and an independent number of questions in each round.
- Sum the configured per-round counts for non-specialist rounds to determine the randomized selection size.
- Let the host independently mark each round Standard, Lightning, or Double Points.
- Apply Lightning as half the applicable question timer with a five-second minimum.
- Apply Double Points as a two-times multiplier on fixed or speed-bonus awards.
- Persist per-question and per-round score breakdowns for final results.

### Acceptance criteria

- Per-round reveal boundaries follow the configured independent round lengths.
- Round type labels are visible to host and players during questions.
- Lightning and Double Points apply only to their configured rounds and work for multiple-choice and closest-number questions.
- Final host and player results summarize points by round, with question-level detail available.
- Legacy rooms using `roundSize` remain playable.

## Milestone 7F — theatrical round transitions

### Tasks

- Introduce each standard round with a short synchronized TV-and-phone transition before the first question.
- Give Standard, Lightning, and Double Points rounds distinct presentation copy, motion, and colour treatment.
- Let Buzz announce the round and its rules on the TV.
- Let the host skip the transition with a **Start round** control without weakening answer timing rules.

### Acceptance criteria

- Round transitions occur at the start of every standard round, including after per-round and end-of-game review batches.
- Answers are not accepted while `round-intro` is active.
- Manual and automatic rooms complete each transition reliably, including after host or player refresh.
- Specialist-round behaviour remains unchanged.

## Milestone 7H — true/false questions and independent round lengths

### Tasks

- Add true/false as a first-class pack question type using host-only `correctBoolean` and public True/False choices.
- Allow true/false questions inside mixed standard and specialist rounds while adding a dedicated True/False round type that samples only unused true/false questions.
- Replace one global questions-per-round setting with independent per-round question counts.
- Render large binary answer controls on phones and two-option distribution/reveal presentation on the TV.
- Preserve legacy rooms that do not contain `roundConfigs` by falling back to the older even-split round calculation.

### Acceptance criteria

- Generated true/false packs validate through the JSON Schema and application validator without exposing `correctBoolean` publicly.
- Standard rounds can include true/false questions alongside multiple-choice and closest-number questions.
- A dedicated True/False round uses exactly its configured number of unused true/false questions without duplicates.
- Different rounds can use different lengths, and round transitions/reveal boundaries follow those lengths across refresh.
- Players can submit and change binary answers; scoring, answer distributions, explanations, usage memory, and closest-number behaviour continue to work.

## Milestone 8 — game completion

### Tasks

- Implement final state.
- Display winner/podium and complete leaderboard.
- Provide host option to end session.
- Provide host option to start another room.
- Retain completed session data by default, with an explicit host-confirmed option to delete room data.

### Acceptance criteria

- Final standings are stable and readable.
- Players can no longer submit answers.
- Host can cleanly finish the session.
- Host can delete only their own room data after confirmation; players see a friendly cleared-room state and keep their nickname for the next room.

## Milestone 9 — rules hardening and emulator tests

### Tasks

- Adapt `database-rules.example.json` to the final data model.
- Create emulator tests for host and player permissions.
- Test malformed writes and oversized strings.
- Test player cap behavior.
- Test duplicate/late answer prevention.
- Deploy the tested rules to Firebase.

### Acceptance criteria

- Unauthorized operations fail in emulator tests.
- Authorized host/player flows pass.
- Production rules are not test-mode/open-access rules.

## Milestone 10 — deployment

### Tasks

- Deploy static files through GitHub Pages.
- Verify HTTPS access on TV and phone browsers.
- Test with one host and multiple physical phones.
- Confirm QR code joining works.
- Monitor Firebase usage after the first real game.

### Acceptance criteria

- Public GitHub Pages URL loads successfully.
- Host and players can complete a full game online.
- Browser refresh does not lose the session.
- Firebase usage remains within expected free-tier limits.

## Suggested first implementation order

The safest order is vertical but small:

1. Firebase authentication works.
2. Host can create a lobby.
3. One player can join.
4. Host can push one hard-coded question.
5. Player can submit one answer.
6. Host can reveal and score it.
7. Only then add polish, question packs, presence, and edge cases.

This avoids building a polished interface around an untested realtime data model.

## Testing approach

### Emulator testing

Use the Firebase Local Emulator Suite for:

- Anonymous Authentication;
- Realtime Database reads/writes;
- security-rule tests;
- multi-client state transitions.

### Manual browser testing

Test at minimum:

- one desktop/TV browser as host;
- one phone browser as player;
- one browser refresh during each game state;
- network interruption and reconnection;
- incorrect room code;
- eighth-player rejection;
- duplicate answer attempt.

### Security testing

Use browser developer tools only for defensive verification:

- confirm correct answers are absent before reveal;
- attempt a score write as a player and verify rejection;
- attempt to create a session as an anonymous player and verify rejection;
- inspect rendered nicknames for HTML injection behavior.

## Post-MVP enhancements

The active enhancement roadmap is maintained in **Current delivery status and remaining roadmap** above. Music replacement is currently paused; when resumed it remains the next feature priority. Larger optional platform work remains server-authoritative scoring, simultaneous rooms, teams, and persistent player accounts/statistics.
