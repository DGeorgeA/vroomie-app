import React, { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square, Bug, Lock, Sparkles } from "lucide-react";
import GlassButton from "../ui/GlassButton";
import { toast } from "sonner";
import { startExtraction, stopExtraction, getActiveMediaStream, getActiveAudioContext, getCaptureSettings, getBestFingerprint } from "@/lib/audioFeatureExtractor";
import { startMotionCapture, stopMotionCapture } from "@/lib/motionDetector";
import { buildReadableLabel, resetMatchState } from "@/lib/audioMatchingEngine"; // Legacy fallback if needed
import { clearContinuousAlert, speakScanResult, speakUnableToDetect } from "@/lib/voiceFeedback";
import { Logger } from "@/lib/logger";
import { getDetectionMode, setDetectionMode } from "@/lib/detectionMode";
import { summariseNormality } from "@/lib/normalityScorer";
import UpgradeModal from "./UpgradeModal";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { useSettingsStore } from "@/store/settingsStore";
import { useAiAccess } from "@/hooks/useAiAccess";
import { describeAiAccess } from "@/services/aiAccessService";
import { createTraceTracker, traceStatement, hasUsableSessionEvidence } from "@/lib/traceDetection";
import { useAuth } from '@/contexts/AuthContext';

export default function AudioRecorder({
  onRecordingComplete,
  onRecordingStart,
  onAnalyserReady,
  vehicleId,
  isAnalyzing = false,
  language = 'en-US',
  // Optional: lets a parent trigger the EXISTING start/stop flow (used by the
  // Ethanol Check's "Check Now"). Purely additive — the recording pipeline,
  // UI and session logic are identical regardless of who initiates it.
  onRegisterControls = null
}) {
  const { user } = useAuth();
  const [isRecording, setIsRecording] = useState(false);
  // Ref mirrors isRecording so callbacks (timers, async) never capture stale state
  const isRecordingRef = useRef(false);
  const finalizingRef = useRef(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const sessionGenerationRef = useRef(0);
  const frozenOutcomeRef = useRef(null);
  const traceTrackerRef = useRef(createTraceTracker());
  const [audioContext, setAudioContext] = useState(null);
  const [analyser, setAnalyser] = useState(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingTimeRef = useRef(0);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);
  // Session tallies for the fraction decision rule (calibrated offline —
  // scripts/benchmark_discrimination.mjs + family/fraction grids): a fault is
  // confirmed when >= 45% of gate-accepted windows are candidates for the same
  // fault FAMILY (fault_type), min 4 accepted windows. 0.45 is the measured
  // zero-false-positive floor (0.40 flags a held-out healthy startup session;
  // worst 60 s healthy session measures 41.7% total candidates). v9.6: min 3
  // windows (was 4) per the measured optimum grid — still 0 healthy FP.
  const sessionCandidatesRef = useRef(new Map()); // label -> {hits, severity, confSum, firstSeen}
  const sessionCandidateWindowsRef = useRef(0);   // total candidate windows (any label)
  const sessionCleanWindowsRef = useRef(0);       // gate-passed windows that stayed healthy
  const sessionRejectionsRef = useRef(0);         // silence / non-vehicle windows
  const SESSION_FRACTION = 0.45;
  const SESSION_MIN_ACCEPTED = 3;
  // v9.8 recovery vote (RCA Prompt 2/3): at acoustic distance a fault's windows
  // can split across two families (measured: rocker@2m = 4 rocker + 4 power
  // steering, 67% total candidates, reported NOTHING). If the primary rule
  // confirms nothing but candidates form a >=60% supermajority of accepted
  // windows, attribute to the plurality family; a hit-tie needs the leader's
  // summed similarity to exceed the runner-up by >=1.10x, else decline.
  // Measured: recovers split fault sessions with the correct family (6/6 seed
  // runs), 0 new FPs on 140 held-out healthy clips (all 3 recovery-path
  // entries decline at ratios <=1.046), fan (0.40 total) and traffic (2
  // accepted windows) structurally excluded, held-out benchmark bit-identical.
  const RECOVERY_TOTAL_FRACTION = 0.60;
  const RECOVERY_DOMINANCE = 1.10;
  const motionResultRef = useRef(null); // vehicle-vibration verdict for this session
  const sessionNoRefsRef = useRef(false); // reference artifact failed to load
  // Per-stage rejection breakdown for field diagnosability of
  // "Unable to detect" aborts: {silence, domain, domainTop1: Map<class,count>}
  const sessionRejectBreakdownRef = useRef({ silence: 0, domain: 0, domainTop1: new Map() });
  // Path C shadow scores for this session. Telemetry ONLY — deliberately not
  // read by computeSessionOutcome, so the normality model cannot alter a verdict.
  const sessionNormalityRef = useRef([]);
  // Shazam-style fingerprint hit for this session (null until one fires).
  const fingerprintHitRef = useRef(null);
  // v10.1 NEAR band tally: family -> {hits, marginSum, sourceFile, labelHits}.
  // Only consulted when the primary AND recovery rules confirmed nothing.
  const sessionNearRef = useRef(new Map());
  // Measured-safe operating point (see mlEmbeddingEngine NEAR_ANCHOR_MARGIN):
  // 85% of accepted windows must sit in the near band for ONE family.
  const NEAR_SESSION_FRACTION = 0.85;

  // Vehicle-vibration verdict is an ANNOTATION, not a hard gate: controlled
  // bench tests (reference samples replayed at a stationary phone) must still
  // detect, so anomalies always publish — sessions where sensors demonstrably
  // measured stillness carry a "vibration not sensed" note instead.
  const isVibrationUnverified = () => {
    const m = motionResultRef.current;
    return Boolean(m && m.available && m.verdict === 'still');
  };
  
  const [remainingTime, setRemainingTime] = useState(120);
  // Read voice alerts + detection mode from global settings store (persisted)
  const { voiceAlertsEnabled: isVoiceAlertsEnabled, detectionMode: storedMode } = useSettingsStore();
  const [detectionMode, setDetectionModeState] = useState(storedMode || getDetectionMode());
  
  // PWA UX States
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  
  // Track offline status globally
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Pre-warm microphone permission & pipeline to reduce overall latency when user clicks start
  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
        .then(stream => {
          // Keep permission active but stop tracks immediately
          stream.getTracks().forEach(t => t.stop());
        })
        .catch(err => {
          console.warn("Pre-warm mic check failed. Permission will be requested on first click.", err);
        });
    }
    // Removed audioDatasetService initialization; ML engine loads YAMNet eagerly when extraction starts.
  }, []);

  const [debugStats, setDebugStats] = useState(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const IS_DEBUG = import.meta.env.DEV;
  // AI Enabled (Path B) entitlement: admin / global unlock / paid = unlimited,
  // free = FREE_AI_USE_LIMIT scans. Supersedes the old bare isPro check, which
  // could not express the admin override, the global unlock or the free quota.
  // Basic mode never consults this.
  const aiAccess = useAiAccess();
  const debugDebounceRef = useRef(null);
  const pendingDebugRef  = useRef(null);
  const nativeAudioCtxRef = useRef(null);

  // ─── Desktop Keyboard Shortcuts ─────────────────────────
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      
      if (e.code === 'Space' || e.key.toLowerCase() === 'r') {
        e.preventDefault(); // Prevent page scrolling
        if (isRecording) {
          stopRecording();
        } else if (!isAnalyzing) {
          startRecording();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRecording, isAnalyzing]);

  // ─── Detection Mode Toggle Handler ──────────────────────
  const handleModeSwitch = (mode) => {
    try {
      if (isRecording || finalizingRef.current) {
        toast.warning("Cannot switch while recording. Stop first.");
        return;
      }
      
      // AI Enabled is gated on the server-resolved entitlement, not on isPro
      // alone: an admin, a global unlock, or unspent free-tier scans all
      // qualify. Basic is never gated. Selecting a mode costs nothing — the
      // free-tier quota is only consumed when a scan actually starts.
      if (mode === 'ml' && !aiAccess.allowed) {
        setIsUpgradeModalOpen(true);
        return;
      }

      setDetectionMode(mode);
      setDetectionModeState(mode);
      resetMatchState();
      const modeLabel = mode === 'ml' ? '⚡ AI Enabled' : '🔊 Basic Mode';
      toast.success(`Detection mode set to: ${modeLabel}`, {
        description: mode === 'ml' && !aiAccess.unlimited
          ? describeAiAccess(aiAccess)
          : undefined,
      });
      Logger.info(`User switched detection mode to: ${mode}`);
    } catch (err) {
      console.error("Error switching mode:", err);
      toast.error("Failed to switch interaction mode");
    }
  };

  // Session-level decision (the fraction rule). Called at stop — candidates
  // only become reported anomalies if they dominated the session.
  const computeSessionOutcome = () => {
    const accepted = sessionCleanWindowsRef.current + sessionCandidateWindowsRef.current;
    const rejections = sessionRejectionsRef.current;
    const confirmed = [];
    const buildConfirmedEntry = (familyKey, e) => {
      // Report the DOMINANT reference label within the confirmed family
      let dominantLabel = familyKey;
      let best = 0;
      for (const [l, c] of e.labelHits) if (c > best) { best = c; dominantLabel = l; }
      const readable = buildReadableLabel(dominantLabel);
      const meanConf = e.confSum / e.hits;
      const possibility = Math.round(meanConf * 100);
      return {
        type:             readable,
        rawLabel:         dominantLabel,
        faultType:        familyKey,
        severity:         e.severity,
        timestamp:        e.firstSeen,
        status:           'anomaly',
        signalSimilarity: meanConf,
        possibility,
        sourceFile:       e.sourceFile,
        // Noise-discounted possibility statement (product requirement):
        statement:        `Audio is consistent with ${readable}. Please have a mechanic verify this indication.`,
        finalDecision:    'ANOMALY DETECTED',
      };
    };
    // ── Shazam fast path wins outright ──────────────────────────────────────
    // A coherent fingerprint match identified the exact reference recording.
    // It is independent of (and far stricter than) the window-fraction rule, so
    // it is reported directly and is NOT subject to the domain-gate abort —
    // the audio was positively identified, so "unable to detect" would be
    // plainly wrong. Confidence is fixed high because the coherence test
    // already cleared a 2.5x margin over every measured negative.
    const fpHit = fingerprintHitRef.current;
    if (fpHit) {
      const readable = buildReadableLabel(fpHit.anomaly);
      const possibility = 97;
      confirmed.push({
        type:             readable,
        rawLabel:         fpHit.anomaly,
        faultType:        fpHit.faultType,
        severity:         fpHit.severity,
        timestamp:        fpHit.firstSeen,
        status:           'anomaly',
        signalSimilarity: possibility / 100,
        possibility,
        sourceFile:       fpHit.sourceFile,
        matchMethod:      'acoustic_fingerprint',
        fingerprintScore: fpHit.score,
        listenSeconds:    fpHit.listenSeconds,
        statement:        `Audio matched a reference recording for ${readable}. Please have a mechanic verify the cause.`,
        finalDecision:    'ANOMALY DETECTED',
      });
    }

    if (!fpHit && accepted >= SESSION_MIN_ACCEPTED) {
      // PRIMARY rule (unchanged): a single family holds >=45% of accepted windows.
      for (const [familyKey, e] of sessionCandidatesRef.current) {
        if (e.hits / accepted >= SESSION_FRACTION) {
          confirmed.push(buildConfirmedEntry(familyKey, e));
        }
      }
      // RECOVERY vote (v9.8): fires only when the primary rule confirmed
      // nothing — it can never alter a session the primary rule already
      // decided. See constants block for the measured justification.
      if (confirmed.length === 0 && sessionCandidatesRef.current.size > 0) {
        const totalCandidates = sessionCandidateWindowsRef.current;
        if (totalCandidates / accepted >= RECOVERY_TOTAL_FRACTION) {
          const ranked = [...sessionCandidatesRef.current.entries()]
            .sort((a, b) => b[1].hits - a[1].hits || (b[1].simSum || 0) - (a[1].simSum || 0));
          const [topKey, top] = ranked[0];
          const runnerUp = ranked[1] ? ranked[1][1] : null;
          const clearPlurality = !runnerUp || top.hits > runnerUp.hits;
          const dominantOnTie = runnerUp && top.hits === runnerUp.hits &&
            (runnerUp.simSum || 0) > 0 && (top.simSum || 0) / runnerUp.simSum >= RECOVERY_DOMINANCE;
          if (clearPlurality || dominantOnTie) {
            confirmed.push(buildConfirmedEntry(topKey, top));
          }
          // else: candidates are abundant but no family is credibly dominant —
          // decline rather than risk naming the wrong fault.
        }
      }

      // ── v10.1 NEAR-MATCH tier (65-69%, "verification required") ──────────
      // Last resort: nothing confirmed, but one family's windows sat in the
      // near band for >=85% of the session. Reported as POSSIBLE, never as a
      // confirmed fault, and capped at severity 'medium' so overall health
      // becomes 'warning' rather than 'critical'.
      // Measured cost at this operating point: 0 added false alarms across
      // 140 held-out healthy clips and the full interferer suite.
      if (confirmed.length === 0 && sessionNearRef.current.size > 0) {
        let nk = null, ne = null, bestFrac = 0;
        for (const [k, e] of sessionNearRef.current) {
          const frac = e.hits / accepted;
          if (frac >= NEAR_SESSION_FRACTION && frac > bestFrac) { bestFrac = frac; nk = k; ne = e; }
        }
        if (ne) {
          let dominantLabel = nk;
          let best = 0;
          for (const [l, c] of ne.labelHits) if (c > best) { best = c; dominantLabel = l; }
          const readable = buildReadableLabel(dominantLabel);
          // Map the near band [0.02, 0.04) onto 65-69% — strictly below the
          // 70% floor the confirmed band starts at, so the two never blur.
          const meanMargin = ne.marginSum / ne.hits;
          const possibility = Math.max(65, Math.min(69,
            Math.round(65 + ((meanMargin - 0.02) / 0.02) * 4)));
          confirmed.push({
            type:             readable,
            rawLabel:         dominantLabel,
            faultType:        nk,
            severity:         'medium',   // never escalates overall health to critical
            timestamp:        ne.firstSeen,
            status:           'anomaly',
            signalSimilarity: possibility / 100,
            possibility,
            sourceFile:       ne.sourceFile,
            matchMethod:      'near_match',
            isPossibleOnly:   true,
            statement:        traceStatement(readable),
            finalDecision:    'POSSIBLE — VERIFICATION REQUIRED',
          });
        }
      }
    }
    if (confirmed.length === 0 && accepted >= SESSION_MIN_ACCEPTED) {
      const trace = traceTrackerRef.current.getTrace();
      if (trace) {
        const readable = buildReadableLabel(trace.label);
        confirmed.push({
          type: readable, rawLabel: trace.label, faultType: trace.faultType,
          severity: 'medium', status: 'anomaly', isPossibleOnly: true,
          signalSimilarity: 0, possibility: null, sourceFile: trace.sourceFile,
          matchMethod: 'intermittent_trace', evidence: trace,
          statement: traceStatement(readable), finalDecision: 'POSSIBLE TRACE - CHECK REQUIRED',
        });
      }
    }
    const totalWindows = accepted + rejections;
    const isMostlyRejected = totalWindows > 0 && rejections / totalWindows > 0.5;
    const insufficientEvidence = !hasUsableSessionEvidence({ accepted, rejections,
      hasFingerprint: Boolean(fpHit), referenceFailure: sessionNoRefsRef.current });
    // Confidence: anomaly sessions -> mean calibrated margin-confidence of the
    // confirmed fault(s); healthy sessions -> window agreement rate. Never a
    // hard-coded default.
    const avgConfidence = confirmed.length > 0
      ? (confirmed.reduce((a, c) => a + c.signalSimilarity, 0) / confirmed.length) * 100
      : accepted > 0
        ? (sessionCleanWindowsRef.current / accepted) * 100
        : 0;
    return { confirmed: insufficientEvidence ? [] : confirmed, accepted, rejections, isMostlyRejected, avgConfidence, insufficientEvidence };
  };

  const startRecording = () => {
    if (isRecordingRef.current || finalizingRef.current || isAnalyzing) return;
    // MANDATORY debug log — confirms button is wired and responding instantly
    console.log("[Vroomie] Start Recording triggered");
    try {
      // ── AI Enabled quota check (Path B only) ────────────────────────
      // Runs BEFORE any state or capture work so a blocked free user never
      // opens the microphone. Basic mode skips this entirely and its start
      // path is unchanged. The counter is incremented below, once the scan
      // is committed, so an abandoned click costs the user nothing.
      if (getDetectionMode() === 'ml' && !aiAccess.allowed) {
        setIsUpgradeModalOpen(true);
        toast.error('AI Enabled scans used up', {
          description: describeAiAccess(aiAccess),
        });
        return;
      }

      // ══════════════════════════════════════════════════════════════
      // STEP 1 — INSTANT UI RESPONSE (0ms, no await, no async)
      // The waveform burst animation fires here. Timer starts here.
      // User sees immediate feedback before mic even initialises.
      // ══════════════════════════════════════════════════════════════
      sessionCandidatesRef.current = new Map();
      const generation = ++sessionGenerationRef.current;
      frozenOutcomeRef.current = null;
      traceTrackerRef.current = createTraceTracker();
      sessionCandidateWindowsRef.current = 0;
      sessionCleanWindowsRef.current = 0;
      sessionRejectionsRef.current = 0;
      sessionNoRefsRef.current = false;
      sessionRejectBreakdownRef.current = { silence: 0, domain: 0, domainTop1: new Map() };
      sessionNormalityRef.current = [];
      fingerprintHitRef.current = null;   // must not leak into the next session
      sessionNearRef.current = new Map();

      isRecordingRef.current = true;   // ← update ref FIRST (used by async callbacks)
      setIsRecording(true);            // ← triggers waveform BURST immediately
      motionResultRef.current = null;
      // Vehicle-presence sensing — MUST start inside this click handler so the
      // iOS motion-permission prompt has a user gesture. Fail-open by design.
      startMotionCapture();
      recordingTimeRef.current = 0;
      setRecordingTime(0);
      setRemainingTime(120);

      // Notify parent now (cancels feedback popup timer)
      if (onRecordingStart) onRecordingStart();

      // Start the display timer instantly
      const activeMode = getDetectionMode();
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const newTime = prev + 1;
          recordingTimeRef.current = newTime;
          if (newTime === 20) {
            toast.info("Sufficient data collected.", {
              description: "You can stop now, or keep running for a deep scan.",
              duration: 5000,
              // Use ref-based stop to avoid stale closure
              action: { label: "Stop", onClick: () => { if (isRecordingRef.current) stopRecording(); } }
            });
          }
          return newTime;
        });
        setRemainingTime((prev) => {
          const next = prev - 1;
          // Use isRecordingRef — never captures stale state in closure
          if (next <= 0 && isRecordingRef.current) { stopRecording(); return 0; }
          return next;
        });
      }, 1000);

      const modeLabel = activeMode === 'ml' ? 'ML Mode' : 'Basic Mode';
      toast.success(`Recording started [${modeLabel}]`);

      // Commit one AI Enabled scan against the free-tier quota. No-op for
      // admin / globally-unlocked / paid users. Deliberately fire-and-forget:
      // a failed counter write must never stall or abort a scan that has
      // already started, and the server-side check still bounds the total.
      if (activeMode === 'ml' && !aiAccess.unlimited) {
        aiAccess.consume().catch(() => { /* fail-open for this session only */ });
      }

      // Execute immediately to preserve user gesture token for AudioContext
      _startExtractionAsync(activeMode, generation).catch(error => {
        if (generation !== sessionGenerationRef.current || !isRecordingRef.current) return;
        // Revert all UI state if async setup failed
        console.error("🚨 Error in startRecording:", error);
        stopMotionCapture();
        isRecordingRef.current = false;
        setIsRecording(false);
          if (timerRef.current) clearInterval(timerRef.current);
          if (debugDebounceRef.current) {
            clearTimeout(debugDebounceRef.current);
            debugDebounceRef.current = null;
          }
          stopExtraction();

          if (error.name === 'NotAllowedError' || error.message?.includes('Permission')) {
            setMicPermissionDenied(true);
            toast.error("Microphone access is required for real-time analysis.");
          } else {
            toast.error("Failed to start the audio engine. Ensure your device has a working microphone.");
          }

          // Session ended with no result — same convention as the abort paths
          // in stopRecording. Lets the parent clear per-session state (e.g. the
          // Ethanol Check's armed flag) instead of leaking it into the user's
          // next manual recording.
          if (onRecordingComplete) onRecordingComplete(null);
        });

    } catch (error) {
      console.error("[Vroomie] startRecording error:", error);
      isRecordingRef.current = false;
      toast.error("Failed to start recording");
    }
  };

  const _startExtractionAsync = async (activeMode, generation) => {
      // ══════════════════════════════════════════════════════════════
      // STEP 2 — ASYNC: Initialise audio processing in background
      // UI already shows "recording". Mic permission happens here.
      // ══════════════════════════════════════════════════════════════
      await startExtraction((features) => {
        if (!isRecordingRef.current || generation !== sessionGenerationRef.current) return;
        const workerResult = features._workerResult || {};
        traceTrackerRef.current.observe(workerResult, features.capturedAt ?? performance.now());
        // Path C shadow collection — never gates, never suppresses.
        if (features.normality) sessionNormalityRef.current.push(features.normality);
        const status     = workerResult.status     || 'normal';
        const confidence = workerResult.confidence  || 0;
        const anomaly    = workerResult.anomaly     || null;
        const severity   = workerResult.severity    || 'medium';
        const rms        = workerResult.rms         || features.rms || 0;
        const reason     = workerResult.reason      || '';

        // ── Shazam-style fingerprint hit ────────────────────────────────────
        // A coherent constellation match identifies the exact reference
        // recording being replayed. Time-offset coherence is a far stronger
        // condition than similarity (measured: worst positive 2.5x above the
        // worst of 115 healthy clips + all interferers), so this confirms the
        // session immediately rather than waiting for the window-fraction rule.
        if (status === 'fingerprint_match' && anomaly) {
          if (!fingerprintHitRef.current) {
            fingerprintHitRef.current = {
              anomaly,
              faultType: workerResult.faultType || anomaly,
              severity: workerResult.severity || 'high',
              sourceFile: workerResult.sourceFile || null,
              score: workerResult.score,
              normalized: workerResult.normalized,
              listenSeconds: workerResult.listenSeconds,
              firstSeen: recordingTimeRef.current,
            };
            const readable = buildReadableLabel(anomaly);
            toast.success(`Identified: ${readable}`, {
              description: `Acoustic fingerprint matched in ${workerResult.listenSeconds}s — finalising your report.`,
              duration: 6000,
            });
            // Finalise straight away: this is the Shazam behaviour — identify
            // and report, rather than making the user wait out the session.
            if (isRecordingRef.current) stopRecording();
          }
          return;
        }

        if (status === 'normal' && reason.startsWith('rejected_')) {
          sessionRejectionsRef.current++;
          if (reason === 'rejected_no_references') sessionNoRefsRef.current = true;
          // Field diagnosability: keep a per-stage breakdown so an
          // "Unable to detect" abort can say WHICH stage rejected the audio
          // (silence gate vs domain gate) and what YAMNet heard.
          if (reason === 'rejected_silence') {
            sessionRejectBreakdownRef.current.silence++;
          } else if (reason.startsWith('rejected_domain_')) {
            sessionRejectBreakdownRef.current.domain++;
            const cls = reason.slice('rejected_domain_'.length);
            const m = sessionRejectBreakdownRef.current.domainTop1;
            m.set(cls, (m.get(cls) || 0) + 1);
          }
        } else if (status === 'normal' && reason !== '') {
          // gate-passed window that resolved healthy (below threshold / healthy margin)
          sessionCleanWindowsRef.current++;
          // v10.1: additionally tally NEAR-band windows. This does NOT change
          // the window's clean classification or any existing count — it only
          // enables the low-confidence "possible" verdict below.
          if (workerResult.nearFaultType && workerResult.familyMargin >= 0.02) {
            const nk = workerResult.nearFaultType;
            const ne = sessionNearRef.current.get(nk) || {
              hits: 0, marginSum: 0, sourceFile: null, bestMargin: 0,
              firstSeen: recordingTimeRef.current, labelHits: new Map()
            };
            ne.hits++;
            ne.marginSum += workerResult.nearMargin || 0;
            ne.labelHits.set(workerResult.nearLabel || nk, (ne.labelHits.get(workerResult.nearLabel || nk) || 0) + 1);
            if ((workerResult.nearMargin || 0) > ne.bestMargin) {
              ne.bestMargin = workerResult.nearMargin || 0;
              ne.sourceFile = workerResult.nearSourceFile || ne.sourceFile;
            }
            sessionNearRef.current.set(nk, ne);
          }
        } else if (status === 'candidate' && anomaly) {
          sessionCandidateWindowsRef.current++;
          // Aggregate by fault FAMILY (faultType) — sibling references of the
          // same physical fault must reinforce, not split, the session vote.
          const familyKey = workerResult.faultType || anomaly;
          const entry = sessionCandidatesRef.current.get(familyKey) || {
            hits: 0, confSum: 0, maxConf: 0, sourceFile: null, severity,
            firstSeen: recordingTimeRef.current, labelHits: new Map()
          };
          entry.hits++;
          entry.confSum += confidence;
          // Raw similarity sum — the recovery tie-break ranks by this, NOT by
          // margin/confidence (measured: margin-based ranking picks the wrong
          // family in 5/9 tied sessions; similarity-based picks right in 8/9
          // and the 1.10 dominance floor turns the ninth into a decline).
          entry.simSum = (entry.simSum || 0) + (workerResult.bestFaultSimilarity || 0);
          entry.labelHits.set(anomaly, (entry.labelHits.get(anomaly) || 0) + 1);
          if (confidence > entry.maxConf) {
            entry.maxConf = confidence;
            entry.sourceFile = workerResult.sourceFile || entry.sourceFile;
          }
          if (severity === 'critical') entry.severity = 'critical';
          sessionCandidatesRef.current.set(familyKey, entry);
        }

        // Debounced debug stats — max 4 re-renders/sec
        if (IS_DEBUG) {
          pendingDebugRef.current = {
            rms:      rms.toFixed(4),
            centroid: '0.0',
            conf:     confidence.toFixed(3),
            status:   status.toUpperCase(),
            cnnClass: 'N/A',
            cnnConf:  'N/A',
            source:   'off_thread_worker',
            mode:     activeMode
          };
          if (!debugDebounceRef.current) {
            debugDebounceRef.current = setTimeout(() => {
              if (pendingDebugRef.current) setDebugStats(pendingDebugRef.current);
              debugDebounceRef.current = null;
            }, 250);
          }
        }

      }, activeMode);
      if (!isRecordingRef.current || generation !== sessionGenerationRef.current) return;

      // ══════════════════════════════════════════════════════════════
      // STEP 3 — Wire up waveform analyser + MediaRecorder
      // These are non-blocking once startExtraction resolves.
      // ══════════════════════════════════════════════════════════════
      const stream   = getActiveMediaStream();
      if (!stream) throw new Error("Feature extractor started but no stream available");

      streamRef.current = stream;

      // Create a dedicated native-rate AudioContext for high-fidelity waveform visualization
      const nativeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      nativeAudioCtxRef.current = nativeAudioCtx;
      
      const waveformAnalyser = nativeAudioCtx.createAnalyser();
      waveformAnalyser.fftSize = 2048; // Higher resolution for native sample rate
      waveformAnalyser.smoothingTimeConstant = 0; // ZERO smoothing — instant response to audio changes
      const waveformSource = nativeAudioCtx.createMediaStreamSource(stream);
      waveformSource.connect(waveformAnalyser);
      
      setAudioContext(nativeAudioCtx);
      setAnalyser(waveformAnalyser); // ← waveform switches from simulated → live data here
      // Propagate live analyser + audio context to parent (AudioWaveform in PredictiveMaintenance)
      if (onAnalyserReady) onAnalyserReady(nativeAudioCtx, waveformAnalyser);

      // MediaRecorder for audio blob upload
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      const chunks = [];
      chunksRef.current = chunks;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        try {
          const blob = new Blob(chunks, { type: mediaRecorder.mimeType || chunks[0]?.type || 'audio/webm' });
          console.log(`[Vroomie] MediaRecorder.onstop fired. Blob size: ${blob.size} bytes, chunks: ${chunksRef.current.length}`);
          await handleAudioUpload(blob, frozenOutcomeRef.current, activeMode);
        } catch (uploadErr) {
          console.error("Failed to upload audio:", uploadErr);
        } finally {
          if (generation === sessionGenerationRef.current) {
            finalizingRef.current = false;
            setIsFinalizing(false);
          }
        }
      };

      mediaRecorder.start(1000);
  };


  const stopRecording = useCallback(() => {
    try {
      // Clear any pending debug debounce
      if (debugDebounceRef.current) {
        clearTimeout(debugDebounceRef.current);
        debugDebounceRef.current = null;
      }

      // Use ref — never stale when called from timer callbacks or async contexts
      if (isRecordingRef.current) {
        // INSTANT UI UPDATE
        isRecordingRef.current = false;
        finalizingRef.current = true;
        setIsFinalizing(true);
        setIsRecording(false);
        
        if (timerRef.current) {
          clearInterval(timerRef.current);
        }

        clearContinuousAlert();
        toast.info("Processing audio...");

        // Finalize the vehicle-vibration verdict for this session
        motionResultRef.current = stopMotionCapture();

        // ── FIX: Synchronous TTS in onClick context ──
        // Modern browsers block speechSynthesis in async callbacks (like onstop/handleAudioUpload)
        // We trigger it here where the user interaction is still valid.
        const outcome = computeSessionOutcome();
        frozenOutcomeRef.current = outcome;
        const { confirmed: realAnomalies, insufficientEvidence } = outcome;

        if (isVoiceAlertsEnabled) {
          // A fingerprint identification means the audio WAS identified — never
          // announce "unable to detect" over a positive result.
          if (insufficientEvidence) {
            speakUnableToDetect(language);
          } else if (realAnomalies.length === 0) {
            speakScanResult([], language); // "No anomalies found"
          } else {
            speakScanResult(realAnomalies, language);
          }
        }

        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          finalizingRef.current = false;
          setIsFinalizing(false);
          if (onRecordingComplete) onRecordingComplete(null);
        }
        if (nativeAudioCtxRef.current) {
          nativeAudioCtxRef.current.close().catch(console.error);
          nativeAudioCtxRef.current = null;
        }
        // Capture ends before speech or upload can become new diagnostic input.
        stopExtraction();
      }
    } catch (error) {
      console.error("Error stopping recording:", error);
      toast.error("Failed to stop recording cleanly");
      stopMotionCapture();
      isRecordingRef.current = false;
      finalizingRef.current = false;
      setIsFinalizing(false);
      setIsRecording(false);
      setTimeout(() => stopExtraction(), 0);
    }
  }, [isVoiceAlertsEnabled, language, onRecordingComplete]);

  useEffect(() => () => {
    sessionGenerationRef.current++;
    isRecordingRef.current = false;
    clearInterval(timerRef.current);
    clearTimeout(debugDebounceRef.current);
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    nativeAudioCtxRef.current?.close().catch(() => {});
    stopMotionCapture();
    stopExtraction();
  }, []);

  // Expose the EXISTING start/stop to the parent (Ethanol "Check Now").
  // Registered every render so the callbacks are never stale; consumers hold
  // them in a ref. This adds no new pipeline — same buttons, same session.
  useEffect(() => {
    if (onRegisterControls) {
      onRegisterControls({
        start: () => { if (!isRecordingRef.current && !isAnalyzing) startRecording(); },
        stop: () => { if (isRecordingRef.current) stopRecording(); },
        isRecording: () => isRecordingRef.current,
      });
    }
  });

  const handleAudioUpload = async (blob, outcome, activeMode) => {
    try {
      // ── Session decision: fraction rule + rejection gate ──
      // If the system rejected most windows (silence / non-vehicle audio) we
      // abort the report. Otherwise, no confirmed fault means a HEALTHY vehicle.
      const {
        confirmed: realAnomalies,
        rejections,
        accepted,
        isMostlyRejected: isMostlySilence,
        avgConfidence,
        insufficientEvidence
      } = outcome || computeSessionOutcome();

      // ── Abort telemetry: persist EVERY aborted session as a status:'rejected'
      // row (hidden from history UIs, which filter this status out). Field
      // failures previously left ZERO remote evidence — "Unable to detect"
      // reports could not be diagnosed without physical access to the device.
      // Fire-and-forget: persistence must never delay or break the abort UX.
      const persistAbortDiagnostics = (abortReason) => {
        try {
          const bd = sessionRejectBreakdownRef.current;
          const heardAs = [...bd.domainTop1.entries()]
            .sort((a, b) => b[1] - a[1]).slice(0, 5)
            .map(([cls, n]) => `${cls} x${n}`);
          supabase.from('analyses').insert({
            user_id: user?.id || null,
            vehicle_id: vehicleId || null,
            duration_seconds: recordingTimeRef.current,
            status: 'rejected',
            confidence_score: 0,
            anomalies_detected: [],
            detection_mode: getDetectionMode(),
            final_decision: 'ABORTED',
            analysis_result: {
              aborted: true,
              abort_reason: abortReason,
              session_diagnostics: {
                windows_analyzed: accepted + rejections,
                accepted,
                rejected: rejections,
                rejected_silence: bd.silence,
                rejected_domain: bd.domain,
                domain_heard_as: heardAs,
                capture_settings: getCaptureSettings(),
                best_fingerprint: getBestFingerprint(),
                normality_shadow: summariseNormality(sessionNormalityRef.current),
                engine_build: 'v10.4'
              }
            }
          }).then(({ error }) => {
            if (error) console.warn('[Vroomie] Abort telemetry not persisted:', error.message);
            else console.log('[Vroomie] Abort telemetry persisted for remote diagnosis.');
          });
        } catch (e) { console.warn('[Vroomie] Abort telemetry failed:', e.message); }
      };

      // ── Engine-health gate: if NOTHING was analyzed (YAMNet never loaded,
      // session too short) or the reference artifact failed to load, a report
      // would be fabricated from zero evidence — abort with a specific error
      // instead of publishing a fake-HEALTHY result.
      // A fingerprint identification bypasses every abort gate below: the
      // recording WAS identified, so no "could not analyze" message applies.
      const hasFingerprintHit = !!fingerprintHitRef.current;

      if (!hasFingerprintHit && accepted + rejections === 0) {
        console.error('[Vroomie] Zero windows analyzed — model not ready or session too short. Aborting report.');
        toast.error("The audio engine could not analyze this session. Record for at least 10 seconds and check your connection.", { duration: 6000 });
        persistAbortDiagnostics('zero_windows_analyzed');
        if (onRecordingComplete) onRecordingComplete(null);
        return;
      }
      if (!hasFingerprintHit && sessionNoRefsRef.current && accepted === 0) {
        console.error('[Vroomie] Reference dataset failed to load — aborting report.');
        toast.error("Fault reference data failed to load. Check your connection and try again.", { duration: 6000 });
        persistAbortDiagnostics('reference_artifact_failed_to_load');
        if (onRecordingComplete) onRecordingComplete(null);
        return;
      }

      if (!hasFingerprintHit && isMostlySilence) {
        // Tell the user (and the console) WHICH stage rejected the audio —
        // "try again" without a why is undiagnosable from the field.
        const bd = sessionRejectBreakdownRef.current;
        const topHeard = [...bd.domainTop1.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
        console.warn(`[Vroomie] Audio rejected (non-vehicle). Rejections: ${rejections}/${rejections + accepted} ` +
          `(silence: ${bd.silence}, non-vehicle: ${bd.domain}; heard as: ${topHeard.map(([c, n]) => `${c}x${n}`).join(', ') || 'n/a'}). Aborting report publish.`);
        const why = bd.silence > bd.domain
          ? 'The recording was mostly too quiet — increase playback volume or move the phone closer.'
          : `The audio was heard as ${topHeard.length ? topHeard[0][0] : 'non-vehicle sound'} rather than a vehicle.`;
        const bfp = getBestFingerprint();
        const fpNote = bfp && bfp.score > 0
          ? ` · closest fingerprint ${bfp.label || '?'} ${bfp.score}/600`
          : ' · no fingerprint evidence';
        toast.error("Unable to detect vehicle audio. Please try again.", {
          description: `${why} (${bd.silence} quiet / ${bd.domain} non-vehicle of ${rejections + accepted} windows)${fpNote}`,
          duration: 9000,
        });
        persistAbortDiagnostics('mostly_rejected_non_vehicle');
        if (onRecordingComplete) onRecordingComplete(null);
        return;
      }
      if (insufficientEvidence) {
        toast.warning('Not enough usable audio. Record again near the running vehicle in a quieter location.');
        persistAbortDiagnostics('insufficient_usable_audio');
        if (onRecordingComplete) onRecordingComplete(null);
        return;
      }

      // ── Vehicle-motion annotation: when sensors demonstrably measured
      // stillness, anomalies still publish (bench replay of reference samples
      // is a supported validation flow) but each carries an explicit
      // "vibration not sensed" note so at-the-vehicle verification is prompted.
      if (realAnomalies.length > 0 && isVibrationUnverified()) {
        const m = motionResultRef.current;
        console.warn(`[Vroomie] Anomaly published WITHOUT vehicle vibration (rms=${m.vibrationRms.toFixed(4)}, samples=${m.samples}).`);
        for (const a of realAnomalies) {
          a.motionVerified = false;
          a.statement = `${a.statement} — vehicle vibration was not sensed; verify at the running vehicle`;
        }
      } else if (realAnomalies.length > 0) {
        for (const a of realAnomalies) a.motionVerified = true;
      }


      const overallHealth = realAnomalies.length === 0
        ? 'healthy'
        : realAnomalies.some(a => a.severity === 'critical' || a.severity === 'high')
          ? 'critical'
          : 'warning';

      // ── Step 1: Upload audio to Supabase Storage ──────────────────────────
      let audioFileUrl = null;
      try {
        const sessionId = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        const filePath = `recordings/${sessionId}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from('audio-analyses')
          .upload(filePath, blob, { contentType: blob.type, upsert: false });

        if (!uploadErr) {
          const { data: urlData } = supabase.storage
            .from('audio-analyses')
            .getPublicUrl(filePath);
          audioFileUrl = urlData.publicUrl;
        } else {
          console.warn('Audio upload skipped:', uploadErr.message);
        }
      } catch (uploadEx) {
        console.warn('Storage upload error:', uploadEx.message);
      }

      // ── Step 2: Build the analysis payload ───────────────────────────────
      const primaryAnomaly = realAnomalies[0] || null;

      const dbPayload = {
        // created_at is server-generated — never set by client
        user_id: user?.id || null,
        vehicle_id: vehicleId || null,
        audio_file_url: audioFileUrl,
        duration_seconds: recordingTimeRef.current,
        status: realAnomalies.length > 0 ? 'flagged' : 'completed',
        confidence_score: parseFloat(avgConfidence.toFixed(2)),
        anomalies_detected: realAnomalies,
        detection_mode: activeMode,
        detection_source: activeMode === 'ml' ? 'YAMNet embedding matching' : 'Acoustic fingerprint + YAMNet',
        ml_confidence: primaryAnomaly?.mlConfidence ?? null,
        signal_similarity: primaryAnomaly?.signalSimilarity ?? null,
        final_decision: primaryAnomaly?.finalDecision ?? 'NO ANOMALY',
        analysis_result: {
          overall_health: overallHealth,
          interpretation: realAnomalies.some(a => a.isPossibleOnly) ? 'Verification required; not a diagnosis' : 'Audio screening; not a diagnosis',
          confidence_kind: 'match_strength_not_probability',
          confidence_score: avgConfidence,
          detected_patterns: realAnomalies.length > 0
            ? realAnomalies.map(a => a.type)
            : [],
          // Vehicle-vibration telemetry — supportability for field reports
          motion: motionResultRef.current
            ? {
                verdict: motionResultRef.current.verdict,
                vibration_rms: +((motionResultRef.current.vibrationRms || 0).toFixed(4)),
                samples: motionResultRef.current.samples || 0
              }
            : null,
          // Per-session pipeline diagnostics — makes field failures diagnosable
          session_diagnostics: {
            windows_analyzed: accepted + rejections,
            accepted,
            rejected: rejections,
            candidate_windows: sessionCandidateWindowsRef.current,
            capture_settings: getCaptureSettings(),
            best_fingerprint: getBestFingerprint(),
            normality_shadow: summariseNormality(sessionNormalityRef.current),
            engine_build: 'v10.4'
          },
        },
        // processed_at intentionally omitted — created_at is server-generated (DEFAULT now())
        // Never inject client-side timestamps into the primary timestamp chain
      };

      // ── Step 3: Insert into analyses table ────────────────────────────────
      const { data: inserted, error: insertErr } = await supabase
        .from('analyses')
        .insert([dbPayload])
        .select()
        .single();

      if (insertErr) {
        console.error('Failed to save analysis to DB:', insertErr.message);
        // The possibility statement must reach the user even when the DB write fails
        if (realAnomalies.length > 0 && realAnomalies[0].statement) {
          toast.warning(realAnomalies[0].statement, { duration: 8000 });
        }
        toast.error('Recording saved locally only. DB write failed.');
        // Still notify UI with local data so UI doesn't break
        if (onRecordingComplete) {
          onRecordingComplete({ ...dbPayload, id: `local-${crypto.randomUUID()}`, created_date: null });
        }
        return;
      }

      if (realAnomalies.length > 0 && realAnomalies[0].statement) {
        toast.warning(realAnomalies[0].statement, { duration: 8000 });
      }
      toast.success('Analysis saved and synced!');

      // onRecordingComplete triggers the realtime refetch
      if (onRecordingComplete) {
        onRecordingComplete(inserted);
      }

    } catch (error) {
      console.error('Error processing audio:', error);
      toast.error('Failed to process audio recording.');
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-8 flex flex-col items-center w-full relative">
      
      <UpgradeModal 
        isOpen={isUpgradeModalOpen} 
        onClose={() => setIsUpgradeModalOpen(false)} 
      />

      {/* ═══ Detection Mode Toggle (Centered & Minimal) ═══ */}
      <div className="flex flex-col items-center gap-3 mb-4">
        {/* Subtle System Status */}
        <div className="flex items-center gap-2">
          {isOffline ? (
            <>
              <div className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
              <span className="text-[10px] text-amber-500/80 font-medium uppercase tracking-widest">
                Offline Mode Active
              </span>
            </>
          ) : (
            <>
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
              <span className="text-[10px] text-gray-500 font-medium uppercase tracking-widest">
                {detectionMode === 'ml' ? 'AI Engine Ready' : 'System Ready'}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center bg-black/40 border border-white/5 rounded-full p-1 backdrop-blur-xl shadow-2xl">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleModeSwitch('basic')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold transition-colors duration-300 ${
              detectionMode === 'basic'
                ? 'bg-zinc-800/80 text-white shadow-md border border-zinc-700/50'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            Basic
          </motion.button>
          
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleModeSwitch('ml')}
            title={describeAiAccess(aiAccess)}
            className={`relative group flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold transition-colors duration-300 overflow-hidden ${
              detectionMode === 'ml'
                ? 'bg-gradient-to-r from-cyan-600/90 to-blue-700/90 text-white shadow-[0_0_20px_rgba(6,182,212,0.4)] border border-cyan-400/50'
                : !aiAccess.allowed
                  ? 'bg-gradient-to-r from-cyan-900/40 to-blue-900/40 text-cyan-200/50 border border-cyan-500/10'
                  : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            {/* Shimmer animation for AI Enabled button */}
            {(!aiAccess.allowed || detectionMode === 'ml') && (
              <div className="absolute inset-0 w-[200%] bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] animate-[shimmer_3s_infinite]" />
            )}

            {!aiAccess.allowed && <Lock className="w-3 h-3 text-cyan-400/50 relative z-10" />}
            {aiAccess.allowed && <Sparkles className="w-3.5 h-3.5 text-cyan-300 relative z-10" />}
            <span className="relative z-10 text-transparent bg-clip-text bg-gradient-to-r from-cyan-100 to-white">
              AI Enabled
            </span>

            {/* Free-tier balance — only while a quota actually applies */}
            {!aiAccess.loading && !aiAccess.unlimited && aiAccess.remaining > 0 && (
              <span className="relative z-10 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-cyan-400/15 text-cyan-200 border border-cyan-400/20">
                {aiAccess.remaining}
              </span>
            )}

            {/* Glow halo */}
            {detectionMode === 'ml' && (
              <div className="absolute inset-0 shadow-[inset_0_0_12px_rgba(255,255,255,0.2)] rounded-full pointer-events-none" />
            )}
          </motion.button>
        </div>
      </div>

      {/* ═══ Recording Controls (Centered Spheroid) ═══ */}
      <div className="flex flex-col items-center justify-center w-full mt-4">
        <div className="flex items-center gap-3 mb-6 min-h-[30px]">
          {isRecording && (
            <div className="flex items-center gap-2 bg-red-500/10 px-4 py-1.5 rounded-full border border-red-500/20">
              <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
              <span className="text-red-400 font-mono text-base tracking-wider">
                {formatTime(recordingTime)}
              </span>
            </div>
          )}
          {!isRecording && recordingTime > 0 && !micPermissionDenied && (
            <span className="text-gray-600 text-xs font-mono tracking-widest uppercase">Last run: {formatTime(recordingTime)}</span>
          )}
        </div>

        <div className="flex gap-3 justify-center w-full">
          {micPermissionDenied ? (
            <div className="flex flex-col items-center gap-3 p-6 bg-red-950/20 border border-red-500/20 rounded-3xl w-full max-w-[280px] text-center shadow-lg backdrop-blur-sm">
               <Mic className="w-8 h-8 text-red-400/80 mb-1" />
               <h3 className="text-white/90 font-semibold text-sm">Microphone Required</h3>
               <p className="text-zinc-400 text-xs text-balance">Vroomie needs mic access to perform acoustic AI diagnostics.</p>
               <button
                 onClick={() => window.location.reload()}
                 style={{ touchAction: 'manipulation', minHeight: '44px' }}
                 className="mt-3 px-6 py-2.5 bg-white text-black text-xs font-bold rounded-full hover:bg-zinc-200 transition-colors shadow-xl"
               >
                 Reload App
               </button>
            </div>
          ) : !isRecording ? (
            <GlassButton
              variant="primary"
              size="lg"
              icon={Mic}
              onClick={startRecording}
              disabled={isAnalyzing || isFinalizing}
              // touch-action: manipulation prevents 300ms mobile tap delay
              style={{ touchAction: 'manipulation', minHeight: '44px' }}
              id="btn-start-recording"
            >
              {isFinalizing ? 'Finalizing...' : 'Start Recording'}
            </GlassButton>
          ) : (
            <GlassButton
              variant="danger"
              size="lg"
              icon={Square}
              onClick={stopRecording}
              style={{ touchAction: 'manipulation', minHeight: '44px' }}
              id="btn-stop-recording"
            >
              Stop
            </GlassButton>
          )}
        </div>
      </div>


      {/* Pass analyser to parent for waveform visualization */}
      {isRecording && analyser && (
        <div className="hidden" data-analyser={analyser} />
      )}
      
      {/* Live Pipeline Debug Mode */}
      {IS_DEBUG && isRecording && debugStats && (
        <div className="mt-4 p-3 bg-black/40 border border-[#7b9a1e]/30 rounded-xl font-mono text-xs text-[#7b9a1e]/80 flex flex-col gap-1 backdrop-blur-md">
          <div className="flex items-center justify-between mb-1 border-b border-[#7b9a1e]/20 pb-1">
            <div className="flex items-center gap-2">
              <Bug size={14} className="text-[#7b9a1e]" />
              <span className="font-bold tracking-widest uppercase text-[#7b9a1e]">Pipeline Telemetry</span>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              debugStats.mode === 'ml' 
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' 
                : 'bg-zinc-700 text-zinc-300 border border-zinc-600'
            }`}>{debugStats.mode === 'ml' ? '🤖 ML' : '🔊 BASIC'}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4">
            <span>RMS Energy: <span className="text-white">{debugStats.rms}</span></span>
            <span>Centroid Hz: <span className="text-white">{debugStats.centroid}</span></span>
            <span className="col-span-2 mt-1 pt-1 border-t border-[#7b9a1e]/10">
              {debugStats.mode === 'basic' ? 'Meyda' : 'Active'} Confidence: <span className="text-white">{(debugStats.conf * 100).toFixed(1)}%</span>
            </span>
          </div>
          {debugStats.mode === 'ml' && (
            <div className="mt-2 pt-2 border-t border-cyan-500/20">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-bold tracking-widest uppercase text-cyan-400">🧠 CNN Classifier</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  debugStats.source === 'cnn' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                }`}>{debugStats.source?.toUpperCase()}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4">
                <span>CNN Class: <span className="text-cyan-300">{debugStats.cnnClass}</span></span>
                <span>CNN Conf: <span className="text-cyan-300">{debugStats.cnnConf}</span></span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
