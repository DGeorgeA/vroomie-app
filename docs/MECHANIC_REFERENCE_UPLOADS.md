# Mechanic Reference Upload Workflow

This workflow lets Vroomie accept new workshop-recorded fault samples in Supabase Storage without automatically trusting filenames or anonymous uploads. It is designed for demo safety: new audio is discovered, reviewed, hashed, rebuilt into a candidate model artifact, and regression-tested before it can affect live detection.

## Current Supported Detection Families

- `alternator_bearing_fault`
- `intake_leak`
- `misfire_detected_medium`
- `motor_starter`
- `piston_knock`
- `power_steering`
- `rocker_valve`
- `serpentine_belt`
- `timing_chain`

`water_pump_failure_critical.wav` remains intentionally excluded because the stored clip behaves like a synthetic tone, not a mechanic-verified vehicle recording.

## Upload Rules

Upload mechanic samples to the `anomaly-patterns` Supabase Storage bucket under a folder such as:

```text
mechanic-uploads/<fault-family>/<recording-name>.wav
```

Preferred format is PCM WAV. The tooling can accept `mp3`, `m4a`, `aac`, `ogg`, `webm`, and `flac`, but those require FFmpeg on the build machine. This machine does not currently have FFmpeg installed, so PCM WAV is the reliable path for the investor demo.

Each approved sample must be:

- Mechanic-reviewed, not inferred from filename.
- 4 to 60 seconds long.
- Not near-silent.
- Not a synthetic tone or generated test sound.
- Hash-pinned with SHA-256 so a later Storage overwrite cannot silently change the reference.
- Assigned to one explicit `faultType` from the supported families or to a consciously introduced new family.

## Review Flow

1. Upload the recording to Supabase Storage.
2. Run:

```bash
npm run references:review
```

This writes `scratch/reference-upload-review.json` and lists pending audio. It performs no remote writes and does not activate new detection behavior.

3. Fill a review catalog using the pending template:

```json
{
  "schemaVersion": 1,
  "entries": [
    {
      "storagePath": "mechanic-uploads/alternator/sample-01.wav",
      "status": "approved",
      "sha256": "<sha256-of-original-recording>",
      "faultType": "alternator_bearing_fault",
      "label": "Alternator bearing noise",
      "severity": "medium",
      "verifiedBy": "mechanic-or-reviewer-name",
      "verifiedAt": "2026-09-21T10:00:00Z"
    }
  ]
}
```

4. Build a candidate artifact:

```bash
npm run references:build -- --catalog mechanic-review.json
```

The factory writes `scratch/fingerprints_candidate.json`. It refuses to overwrite `public/fingerprints_v9.json` directly.

5. Run the acoustic regression suite against the candidate before promotion. A candidate is only demo-safe when supported reference clips still pass and held-out healthy/noise controls do not introduce new false alerts.

## Security Controls

- The client app never needs a Supabase service-role key.
- New uploaded audio is pending by default.
- Unsafe Storage paths are rejected.
- Public delete should remain disabled for the Storage bucket.
- The same audio hash cannot be approved under conflicting fault families.
- Pinned baseline sources fail closed if they are missing, overwritten, or rejected by QC.

## Demo Guidance

For the September 28, 2026 investor demo, use the current supported families only. Do not demonstrate water-pump detection unless a mechanic-verified real water-pump recording has been uploaded, approved, rebuilt into a candidate artifact, and passed regression.
