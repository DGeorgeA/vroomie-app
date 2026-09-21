# Investor Demo Detection Readiness

The pipeline has been tightened for cautious trace detection, clearer voice messaging, and safer reference onboarding. It is suitable for a controlled investor demo using known supported samples and a quiet live-recording setup, but it should not be presented as a certified field diagnostic system yet.

## What Is Ready

- Stored Supabase reference playback was audited through the browser model path, not just unit tests.
- 9 supported fault families have at least one successful reference example.
- 50 of 54 supported stored reference clips matched their mapped family in both Basic and ML modes.
- The excluded water-pump clip is discounted because it is a synthetic-tone risk.
- Voice feedback now says: `There could be a trace of <anomaly>. Request that you do a quick check up with your local mechanic.`
- Trace alerts are marked as check-required evidence, not probability claims.
- Recording stop/finalization now freezes the outcome before upload/persistence.

## Known Risks Before Demo

- Four supported stored clips did not produce a final alert despite several correct per-window candidates. These are gate-density and family-dominance issues, not wrong-family detections.
- Held-out healthy/noise controls produced 9 false alerts out of 153 controls. This was also present in the baseline path, so the trace update did not create the issue, but it is still demo risk.
- The power-steering dataset contains many ambiguously named files: `Issue_with_Power_steering_or_low_oil_or_serpentine_belt_*`. Treat this family carefully in investor language.
- No physical phone, browser, live car, speaker, or room setup has been fully acceptance-tested yet.
- FFmpeg is not installed on this machine, so mobile-format mechanic uploads should be converted to PCM WAV before the demo.

## Recommended Demo Scope

Use a controlled two-part demo:

1. Supabase reference playback for known supported anomalies.
2. Live vehicle or speaker replay in a quiet space, with the recording device close to the engine bay and away from speech, music, fans, and road noise.

Avoid claiming "slightest anomaly guaranteed." The accurate position is that Vroomie can flag supported acoustic signatures and trace-level evidence, then route the customer toward mechanic verification.

## Fixes To Prioritize Before September 28, 2026

1. Run a physical phone/browser acceptance test for both speaker replay and live vehicle recording.
2. Use only supported families in the demo script.
3. Do not demo water-pump until a real mechanic sample passes the upload workflow.
4. Keep ambient audio controlled to avoid the known false-alert classes.
5. Repair or hide `/test-detection` and `/validate-audio` if those routes are visible to the investor.
6. Complete the user ownership/RLS hardening before any production rollout with real customer analyses.
