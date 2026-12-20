# Firebase setup guide

This guide describes the intended Firebase configuration for Quiz-Time. It does not require the application implementation to exist yet, but some steps—particularly obtaining the host UID—are completed after the first host sign-in implementation is working.

## 1. Create the Firebase project

1. Open the [Firebase console](https://console.firebase.google.com/).
2. Create a project, for example `quiz-time`.
3. Google Analytics can be disabled for the MVP unless analytics are desired.
4. Keep the project on the **Spark** no-cost plan initially.

No payment method should be required for the expected seven-player usage.

## 2. Register the web application

1. In the project overview, add a **Web** app.
2. Use a nickname such as `quiz-time-web`.
3. Firebase will display a configuration object containing values such as `apiKey`, `authDomain`, `databaseURL`, and `projectId`.
4. Save these values for the frontend configuration.

This object is public by design and may be committed to the public repository. It is not a master credential. Access must still be controlled by Authentication and Security Rules.

The `databaseURL` is region-specific. Copy the exact value shown by Firebase rather than guessing it.

## 3. Enable Authentication

In **Build → Authentication → Sign-in method**:

1. Enable **Anonymous** authentication for players.
2. Enable **Email/Password** authentication for the host. This is the primary TV-friendly sign-in method because the TV browser does not need an attached Google account.
3. Optionally enable **Google** sign-in as a secondary host method for a laptop or phone browser.
4. In **Authentication → Users**, choose **Add user** and create the host email/password account. Use a strong password that is practical to type on the TV browser.

No player registration or password reset flow is needed for the MVP. The host password is verified by Firebase and must never be embedded in the public JavaScript.

## 4. Create the Realtime Database

1. Open **Build → Realtime Database**.
2. Choose **Create Database**.
3. Select a region close to the expected players. Database location generally cannot be changed later.
4. Start in **locked mode**, not test mode.

If test mode is ever used for local experimentation, do not deploy those rules to production.

## 5. Configure the host allowlist

The security model uses a manual host allowlist at:

```text
config/hostUids/{HOST_FIREBASE_UID}: true
```

The workflow is:

1. Implement host email/password sign-in.
2. Sign in once using the intended host account.
3. Open **Authentication → Users** in the Firebase console.
4. Copy that user's UID.
5. In the Realtime Database data editor, create:

   ```text
   config/
     hostUids/
       PASTE_HOST_UID_HERE: true
   ```

The database editor in the Firebase console can create this even though client-side writes to the allowlist are denied by rules.

If a second trusted host is needed later, add that account's UID as another child. Do not make the allowlist writable from the public client.

## 6. Deploy security rules

Start from `database-rules.example.json` in this repository.

Before production use:

1. Review the rules against the final data model.
2. Test them using the Firebase emulator suite.
3. Paste or deploy the adapted rules through the Realtime Database **Rules** tab.
4. Publish the rules.
5. Repeat the manual abuse tests described in the security checklist.

The example rules are a starting point, not a substitute for testing.

## 7. Question-pack storage

Question packs live under `questionPacks` and include correct answers. Because these answers are sensitive to game integrity:

- reads are limited to host UIDs;
- writes are limited to host UIDs;
- question packs must not be copied wholesale into public session state;
- only text and answer options are copied to `publicQuestion`.

The signed-in pack manager at `packs.html` can validate, author, import, replace, duplicate, export, and delete JSON question packs in `questionPacks/{packId}`. The host page also retains a quick importer for new non-conflicting pack IDs and the bundled development sample in `questionPacks/sample-brain-burst`. These imports require the example security rules to be deployed and the current host UID to appear in `config/hostUids`; locked-mode default rules deny the write. Manual entry through the Firebase console is also possible while testing.

The sample pack is public development data. Real question packs should be kept out of the static public site and stored only in the host-only database location.

## 8. Optional App Check activation

The frontend includes optional App Check initialization in `js/firebase-client.js`. It remains inert until `appCheckConfig.siteKey` in `js/firebase-config.js` is populated. Use reCAPTCHA Enterprise for a new integration.

1. In the Google Cloud console, open the Fraud Defense/reCAPTCHA Enterprise page for the same project and enable the API if prompted.
2. Create a Web-type score-based key. Add `drummers792.github.io` and any custom hostname actually used by the game. Do not add `localhost` to a production key, and leave the checkbox-challenge option unselected.
3. In the Firebase console, open **Security → App Check → Apps** and register the web app with the reCAPTCHA Enterprise provider using the same key. The default one-hour token TTL and default risk threshold are reasonable starting points.
4. Copy the public site key into `appCheckConfig.siteKey`. This key is public by design, like the Firebase web configuration; it is not a master credential.
5. Deploy the updated static site and smoke-test the host, phone remote, pack manager, and player flows from the public HTTPS URL.
6. Review App Check request metrics for Realtime Database. Only after legitimate traffic is verified, enable App Check enforcement for Realtime Database in the Firebase console. If an older or missed client is locked out, disabling enforcement is the immediate rollback step.

`localhost` does not qualify as a valid production device. For local enforcement testing, use a debug token instead of adding `localhost` to the reCAPTCHA key:

1. Open the local site in a browser console and run `localStorage.setItem('quiz-time-app-check-debug-token', 'true')`, then reload.
2. Copy the debug token printed by the Firebase SDK and register it under **Security → App Check → Apps → Manage debug tokens**.
3. Keep the debug token private, never commit it, and remove the local-storage entry after testing. A registered exact token can also be stored in the same local-storage key temporarily for localhost testing.

## 9. Frontend integration

The static frontend will use the Firebase modular JavaScript SDK. Because GitHub Pages is static-only, there are two practical integration choices:

1. load Firebase modules directly from a CDN using ES-module imports; or
2. introduce a small npm/Vite build later.

For the MVP, direct ES-module imports avoid a build step.

Never use the Firebase Admin SDK in the frontend. Admin credentials bypass security rules and must never be committed or deployed to GitHub Pages.

## 10. Expected free-tier fit

At the time this plan was written, Firebase Spark-plan Realtime Database allowances include approximately:

- 100 simultaneous connections;
- 1 GB storage;
- 10 GB/month download bandwidth.

One TV plus seven players should normally use only eight simultaneous connections and tiny amounts of data. Quotas can change, so confirm the current details on the [Firebase pricing page](https://firebase.google.com/pricing).

On the Spark plan, exceeding a free quota should not silently create a bill because no billing account is attached. Service may instead be limited or interrupted.

## 11. Optional hardening

After the MVP works:

- set up usage monitoring and alerts;
- consider server-authoritative scoring through Cloud Functions;
- use the Firebase emulator in automated tests.

Cloud Functions may require the Blaze plan even if actual usage remains within free quotas. They are not necessary for the initial casual-use MVP.

## 11. Manual verification checklist

After configuration:

- [ ] A player can anonymously join a valid room.
- [ ] A player cannot create a new room.
- [ ] A player cannot read `questionPacks`.
- [ ] A player cannot read other players' submitted answers.
- [ ] A player cannot write to `scores`.
- [ ] A player cannot submit more than one answer for the same question.
- [ ] A player cannot submit after the host moves out of the `question` state.
- [ ] The host can create a room and control game state.
- [ ] Correct answers are not visible in browser developer tools before reveal.
