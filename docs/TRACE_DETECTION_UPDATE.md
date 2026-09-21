# Trace detection and voice update

## Scope

This change adds a tentative intermittent-trace outcome to the existing on-device YAMNet/reference matcher. It does not train a new model, diagnose a mechanical fault, lower the microphone silence threshold, or certify sensitivity to arbitrarily faint sounds. Supabase ownership, storage privacy and payment migrations from the separate remediation plan are not part of this update.

## Decision behavior

- Existing strong-match and fingerprint thresholds are unchanged.
- A new trace needs seven of eight contiguous analyzed windows to support one fault family. Each supporting window must exceed the healthy/interferer anchor margin of 0.02 and beat the competing fault family by at least 0.02. Gaps longer than 1.8 seconds and rejected audio interrupt accumulation.
- Candidate and near-match windows for the same family can reinforce each other. The short local evidence window prevents a consistent brief trace from being diluted by a much longer recording.
- An isolated hit, insufficient evidence, near-tied labels, or competing qualified trace families does not qualify for this new named-trace outcome.
- The existing sustained near-match tier now excludes windows with ambiguous fault-family margins. Existing strong primary/recovery decisions otherwise retain their behavior and limitations.
- Trace results are advisory, capped at medium severity and shown as requiring a check, not a percentage probability. Stronger decisions take precedence. At least three usable windows and an acceptable rejection ratio are required for embedding-only reports; a valid acoustic fingerprint remains independent.

Voice: "There could be a trace of [anomaly name]. Please do a quick check-up with your local mechanic."

The English trace sentence is used for English locales, with Hindi and Tamil equivalents for existing translated locales. Other unsupported translations fall back to an English voice. No-match speech no longer claims the vehicle is healthy. Fault names remain reference-derived, as before.

## Reliability and resource handling

Voice and persistence share a frozen outcome. Stop prevents later inference from entering it. Pending initialization, delayed microphone permission and old-session inference are generation-checked. Capture resources are released without waiting for cloud upload; repeat starts are blocked during finalization. Recorder MIME is retained. A failed model warmup is disposed and retried, and concurrent reference initialization shares one promise.

Malformed/missing classifier scores, invalid embeddings and incomplete reference populations fail closed. Reference validation runs at load time. The trace observer keeps eight recent windows and one small summary per qualifying family; it adds no neural model or per-window network request. Device-specific latency, memory and audio-drop comparisons remain necessary before rollout.

## Verification and limits

- `npm test`: focused deterministic tests of the production trace observer, domain/matching rules, reference decoder, speech synthesis messages, initialization and recording cancellation. The model is mocked in controlled-embedding and lifecycle tests. The printed confusion matrix is synthetic decision evidence, not a field-accuracy metric.
- `npm run test:basic`: existing actual fingerprint implementation against local WAV fixtures and synthetic negative controls. Only three of seven indexed positives are present locally; do not call this full fixture coverage or new-vehicle generalization.
- `npm run build`: production compilation and PWA generation.

Before public rollout, evaluate the complete recording-to-result path on independently labeled recordings from different vehicles and phones. Include healthy engines, traffic, speech/music, weak faults, multiple faults, quiet/clipped recordings and different microphone distances. Split by source recording/vehicle to avoid leakage. Report per-family precision/recall, no-match/insufficient outcomes, false alerts per recording, and confusion matrices separately for strong and trace outcomes. Assess long recordings because scanning multiple local windows can increase false-alert opportunities.

No new real-world precision, recall, detection limit or zero-false-positive claim is established by this change. The new trace thresholds are an engineering starting point requiring independent validation. Public deployment and live database changes have not been performed.
