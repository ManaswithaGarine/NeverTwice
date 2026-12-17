# NeverTwice judge demo (3 minutes)

## Before the demo

- Start the backend and frontend and confirm **Settings** reports SQLite and both providers as healthy.
- Seed the configured Hindsight bank if it does not already contain the synthetic seed experiences.
- Keep credentials and `.env` files off screen. Do not claim a live result unless it is visible in the application.
- If a provider is unavailable, show its reported state and use the local test results instead of presenting fabricated output.

## Walkthrough

### 0:00–0:25 — The problem

**Say:** “Incident responders often repeat a fix that failed before, or reuse a successful fix in a different environment. NeverTwice retrieves operational history, checks the current context, and keeps recommendations advisory.”

**Show:** Command Center metrics and the Retain → Recall → Reflect workflow. Point out that counts and operation status come from the backend, not demo constants.

### 0:25–1:05 — Historical failure intelligence

**Show:** Open Failure Intelligence, select a remediation, and compare its observed outcomes, prerequisites, side effects, and context. If there is no recalled history, state that absence is not evidence that the action is safe.

**Say:** “A repeated failed action is flagged, while conflicting outcomes remain visible instead of being averaged into a blanket recommendation.”

### 1:05–1:40 — Scientific comparison

**Show:** Evaluation Arena and select one held-out benchmark scenario. Run it and inspect the stateless Groq output beside the Hindsight-enabled output, then review the computed metrics and evidence.

**Say:** “Both analyses run before the service applies the held-out labels. The scenario list does not send ground truth to either reasoning prompt. Unscored human judgments remain explicitly uncomputed.”

### 1:40–2:40 — Learning loop

**Show:** Guided Demo’s eight-step timeline. Run the existing scenario, inspect the failed remediation, retain the explicitly synthetic feedback, and continue to the follow-up incident.

**Say:** “The feedback is labeled synthetic and is not engineer-verified. We only claim influence if the follow-up analysis actually retrieves that new record. If indexing has not made it available, the interface says so and offers a re-analysis instead of claiming success.”

If retaining fails, use **Retry Hindsight sync**. The retry reuses the saved feedback ID and deterministic memory document ID; it does not create another feedback record.

### 2:40–3:00 — Close

**Say:** “NeverTwice does not execute remediation. It combines retrieved evidence, deterministic risk checks, and model analysis, and it exposes uncertainty rather than inventing a successful result.”

## Honest reporting

Do not present a provider as healthy based only on a configured key. Do not report evaluation improvements unless they appear in the actual run. The held-out benchmark uses the shared configured memory bank, so results can vary as that bank changes; report the scenario, model, timestamp, and returned metrics shown by the application.
