import * as tf from '@tensorflow/tfjs';
import { Logger } from './logger';
import { loadReferenceSet } from './datasetLoader';
import { YAMNET_CLASSES } from '../data/yamnet_classes';

const YAMNET_MODEL_URL = 'https://tfhub.dev/google/tfjs-model/yamnet/tfjs/1';

let yamnetModel = null;
let isModelLoading = false;
let modelLoadPromise = null;
let faultReferences = [];   // augmented fault embeddings from the static artifact
let anchorReferences = [];  // healthy + interferer anchor embeddings
let referencesPromise = null;

// Cosine similarity threshold (0.0–1.0) for a window to be eligible.
// 0.45: the measured optimum. Grid search over (threshold × margin × session
// fraction × min-windows) on held-out data found τ=0.45 / margin=0.04 /
// fraction=0.45 / min 3 windows maximises recall (72%) at ZERO healthy-vehicle
// and ZERO interferer false positives. Precision comes from the domain gate +
// margin + session fraction — never from this threshold alone (a bare 0.45
// with single-window triggering measures 20% false positives on healthy cars).
const ANOMALY_THRESHOLD = 0.45;

// Margin rule: a fault match only counts if it beats the closest HEALTHY/interferer
// anchor by this much. This inverts the old "find the closest anomaly" logic into
// "is this closer to a known fault than to a healthy engine?".
//
// Windows that qualify are emitted as status 'candidate'; the SESSION decision
// (>= 50% of accepted windows agreeing on one fault, min 4 windows) is applied
// by AudioRecorder at stop. Calibrated on held-out data by
// scripts/benchmark_discrimination.mjs + scripts/rule_explorer.mjs.
// v9.6 measured optimum (τ=0.45, margin=0.04, fraction=0.45, min 3 windows):
// healthy FP 0/35, interferer FP 0/9 (speech/TV/music/noise/fan/tone),
// combined fault recall 34/47 = 72%, bucket file audit 54/55.
const ANCHOR_MARGIN = 0.04;

// v10.1 NEAR band floor. Windows with margin in [NEAR_ANCHOR_MARGIN,
// ANCHOR_MARGIN) are still CLEAN for every existing rule — they only make a
// low-confidence "possible" verdict available when that band dominates a
// session (>=85% of accepted windows, enforced in AudioRecorder).
// Parameter sweep over near ∈ {0.015..0.03} × fraction ∈ {0.45..0.85}
// (scripts/measure_near_match_tier.mjs): 0.02 @ 0.85 is the only corner that
// recovers a held-out fault while adding ZERO false alarms — 0/140 held-out
// healthy clips and 0/8 interferers. The looser 0.45 fraction cost 7/35.
const NEAR_ANCHOR_MARGIN = 0.02;

// ─── Acoustic domain gate ─────────────────────────────────────────────────────
// YAMNet embeddings of ANY two audible sounds (speech, music, engines) routinely
// exceed 0.75 cosine similarity, so similarity alone cannot tell "TV dialogue"
// from "bearing whine". YAMNet's 521-class scores output CAN: it directly
// recognises Speech/Music/Television vs Engine/Vehicle/Mechanisms. A window is
// only eligible for fingerprint matching when it acoustically belongs to the
// vehicle/mechanical domain.
const VEHICLE_MECH_NAMES = [
  'Vehicle', 'Motor vehicle (road)', 'Car', 'Vehicle horn, car horn, honking', 'Car alarm',
  'Power windows, electric windows', 'Skidding', 'Tire squeal', 'Car passing by',
  'Race car, auto racing', 'Truck', 'Air brake', 'Air horn, truck horn', 'Reversing beeps',
  'Bus', 'Motorcycle', 'Traffic noise, roadway noise',
  'Engine', 'Light engine (high frequency)', 'Medium engine (mid frequency)',
  'Heavy engine (low frequency)', 'Engine knocking', 'Engine starting', 'Idling',
  'Accelerating, revving, vroom', 'Lawn mower', 'Chainsaw',
  // NOTE: 'Mechanical fan' and 'Air conditioning' are deliberately EXCLUDED —
  // household fans/AC passed the gate and matched hiss-like references.
  'Mechanisms', 'Ratchet, pawl', 'Gears', 'Pulleys', 'Sewing machine',
  'Tools', 'Hammer', 'Jackhammer', 'Sawing', 'Power tool', 'Drill',
  'Rattle', 'Squeak', 'Squeal', 'Whir', 'Hum', 'Vibration', 'Throbbing', 'Rumble',
  'Clicking', 'Tick', 'Clatter', 'Creak', 'Scrape', 'Grind'
];
const VEHICLE_MECH_INDICES = new Set(
  VEHICLE_MECH_NAMES.map(n => YAMNET_CLASSES.indexOf(n)).filter(i => i >= 0)
);
// Interferers: every human-sound class (Speech … up to Animal), every music
// class (Music … up to Wind), plus broadcast/silence classes.
const INTERFERER_INDICES = (() => {
  const set = new Set();
  const animalStart = YAMNET_CLASSES.indexOf('Animal');
  const musicStart = YAMNET_CLASSES.indexOf('Music');
  const windStart = YAMNET_CLASSES.indexOf('Wind');
  for (let i = 0; i < animalStart; i++) set.add(i);
  for (let i = musicStart; i < windStart; i++) set.add(i);
  ['Television', 'Radio', 'Silence', 'Whistling', 'Whistle'].forEach(name => {
    const i = YAMNET_CLASSES.indexOf(name);
    if (i >= 0) set.add(i);
  });
  return set;
})();
// Minimum vehicle/mechanical class score for a window to count as vehicle audio.
// Validated offline (scripts/validate_anomaly_accuracy.mjs): genuine fault
// recordings score 0.03–0.65 on vehicle classes while speech/music/ambient noise
// score 0.00–0.02, so the margin test (vehicle > interferer) does the real work.
const VEHICLE_SCORE_FLOOR = 0.03;

// Generic-sound pass-through ceiling. Real fault recordings often classify as
// generic acoustics rather than vehicle classes (measured: alternator bearing →
// "White noise"/"Waterfall", misfire → "Explosion"/"Rain", pump whine → "Sine
// wave"), which the strict vehicle-vs-interferer test rejected. Such windows may
// proceed to embedding matching — where healthy/noise anchors discriminate —
// but ONLY when interferer (speech/music/TV) evidence is negligible. Measured:
// fault recordings score ≤ 0.09 on interferer classes; speech/TV/music 0.17–1.0.
const GENERIC_INTERFERER_CEILING = 0.15;

// v9.9 speaker-coloration rescue boundary (field "Unable to detect" RCA,
// scripts/rca_gate_boundary.mjs). Real-speaker playback shifts YAMNet top-1 to
// Speech/Applause/Bell on several genuine fault recordings; windows carrying
// BOTH a weak interferer top-1 AND mechanical evidence may pass to matching.
// Measured plane: 70 vetoed reference windows vs 108 real-speech/music windows
// — this boundary recovers 29 and admits 0 (speech: intf 0.47–0.98, veh ≈0.001;
// recovered faults: veh 0.02–0.05, intf ≤0.30).
const WEAK_INTERFERER_VEHICLE_FLOOR = 0.02;
const WEAK_INTERFERER_CEILING = 0.30;


/**
 * Loads the YAMNet model only. No fingerprint loading.
 * This must complete before getAudioEmbedding can be called.
 */
async function loadYamnetModel() {
  if (yamnetModel) return yamnetModel;
  if (modelLoadPromise) return modelLoadPromise;

  modelLoadPromise = (async () => {
    isModelLoading = true;
    try {
      Logger.info('Loading YAMNet Embedding Model from TF Hub...');
      const model = await tf.loadGraphModel(YAMNET_MODEL_URL, { fromTFHub: true });
      try {
        tf.tidy(() => { model.predict(tf.zeros([16000])); });
      } catch (error) {
        model.dispose();
        throw error;
      }
      yamnetModel = model;
      
      Logger.info('✅ YAMNet Model Loaded & Warmed Up');
      isModelLoading = false;
      return yamnetModel;
    } catch (error) {
      Logger.error('Failed to load YAMNet model:', error);
      isModelLoading = false;
      modelLoadPromise = null;
      return null;
    }
  })();

  return modelLoadPromise;
}

/**
 * Extracts a sequence embedding from a given audio waveform buffer.
 * @param {Float32Array} pcmData - Raw 16kHz mono audio (1 second)
 * @returns {Array<number>} - 1024-d embedding vector
 */
export async function getAudioEmbedding(pcmData) {
  // Ensure model is loaded first — calls loadYamnetModel (NOT initializeEmbeddingEngine)
  // This prevents the circular dependency with fingerprint loading
  if (!yamnetModel) {
    await loadYamnetModel();
  }
  if (!yamnetModel) return null;

  return tf.tidy(() => {
    const waveformTensor = tf.tensor1d(pcmData);
    const [scores, embeddings, spectrogram] = yamnetModel.predict(waveformTensor);
    const meanEmbedding = tf.mean(embeddings, 0);
    return Array.from(meanEmbedding.dataSync());
  });
}

/**
 * Extracts BOTH the mean embedding and the mean 521-class scores for a window.
 * The scores drive the acoustic domain gate in findBestMatch.
 * @param {Float32Array} pcmData - Raw 16kHz mono audio (1 second)
 * @returns {{embedding: Array<number>, meanScores: Array<number>}|null}
 */
export async function getAudioAnalysis(pcmData) {
  if (!yamnetModel) {
    await loadYamnetModel();
  }
  if (!yamnetModel) return null;

  return tf.tidy(() => {
    const waveformTensor = tf.tensor1d(pcmData);
    const [scores, embeddings, spectrogram] = yamnetModel.predict(waveformTensor);
    const embedding = Array.from(tf.mean(embeddings, 0).dataSync());
    const meanScores = Array.from(tf.mean(scores, 0).dataSync());
    return { embedding, meanScores };
  });
}

/**
 * Acoustic domain gate. Decides whether a window is vehicle/mechanical audio
 * (eligible for fingerprint matching) or an interferer (speech/music/TV/etc).
 */
export function evaluateAudioDomain(meanScores) {
  if (!meanScores || meanScores.length !== YAMNET_CLASSES.length ||
      !meanScores.every(value => Number.isFinite(value) && value >= 0 && value <= 1) ||
      !meanScores.some(value => value > 0)) {
    return { accepted: false, top1: 'invalid_scores', vehicleScore: 0, interfererScore: 0 };
  }
  let top1Idx = 0, vehicleScore = 0, interfererScore = 0;
  for (let i = 0; i < meanScores.length; i++) {
    if (meanScores[i] > meanScores[top1Idx]) top1Idx = i;
    if (VEHICLE_MECH_INDICES.has(i) && meanScores[i] > vehicleScore) vehicleScore = meanScores[i];
    if (INTERFERER_INDICES.has(i) && meanScores[i] > interfererScore) interfererScore = meanScores[i];
  }
  const isInterferer = INTERFERER_INDICES.has(top1Idx);
  const accepted =
    // Explicitly mechanical top-1 (Engine, Gears, Rattle, …) — pass.
    VEHICLE_MECH_INDICES.has(top1Idx) ||
    // Generic acoustics (White noise, Sine wave, Explosion, …): pass to the
    // margin matcher, but only when speech/music/TV evidence is negligible.
    (!isInterferer && interfererScore < GENERIC_INTERFERER_CEILING) ||
    // Interferer top-1: an overwhelmingly dominant mechanical signature passes.
    (vehicleScore >= VEHICLE_SCORE_FLOOR && vehicleScore > interfererScore) ||
    // v9.9 SPEAKER-COLORATION RESCUE (field failure, measured): playback
    // through a real speaker shifts YAMNet toward Speech/Applause/Bell, and
    // the hard interferer-top-1 veto was discarding windows that ALSO carried
    // vehicle evidence (MotorStarter through a phone speaker: 12/12 windows
    // "Speech", 0 accepted -> "Unable to detect"). Accept WEAK interferer
    // top-1 when mechanical evidence coexists. Boundary measured on 70 vetoed
    // reference windows vs 108 real-speech/music windows: recovers 29,
    // admits 0 — real speech scores 0.47-0.98 (>> 0.30 ceiling) with vehicle
    // evidence ~0.001 (<< 0.02 floor). The margin matcher + anchors + session
    // rule remain behind this gate as further defenses.
    (isInterferer && vehicleScore >= WEAK_INTERFERER_VEHICLE_FLOOR &&
     interfererScore <= WEAK_INTERFERER_CEILING);
  return { accepted, top1: YAMNET_CLASSES[top1Idx], vehicleScore, interfererScore };
}

/**
 * Full initialization: YAMNet model + static reference artifact.
 * References are pre-built offline (scripts/build_reference_fingerprints.mjs),
 * so both loads are independent and run in parallel.
 */
export async function initializeEmbeddingEngine() {
  if (!referencesPromise) {
    referencesPromise = loadReferenceSet().then(refSet => {
      faultReferences = refSet.faults;
      anchorReferences = refSet.anchors;
    }).catch(err => {
      referencesPromise = null;
      Logger.error('Failed to load reference set:', err);
    });
  }
  await Promise.all([loadYamnetModel(), referencesPromise]);
  return yamnetModel;
}

/**
 * Measures Cosine Similarity between two embedding arrays.
 */
export function calculateCosineSimilarity(emb1, emb2) {
  if (!emb1 || !emb2 || emb1.length !== emb2.length) return 0;
  
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  
  for (let i = 0; i < emb1.length; i++) {
    dotProduct += emb1[i] * emb2[i];
    norm1 += emb1[i] * emb1[i];
    norm2 += emb2[i] * emb2[i];
  }
  
  if (norm1 === 0 || norm2 === 0) return 0;
  return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

export function isEngineReady() {
  return yamnetModel !== null && faultReferences.length > 0 && anchorReferences.length > 0;
}

/**
 * Maps a decision margin (bestFault − bestAnchor) to the reported
 * "possibility" percentage. The margin is the match strength AFTER
 * discounting the noise/healthy background (best anchor similarity is
 * subtracted), so unlike raw cosine (0.7–0.9 for ANY pair of sustained
 * sounds) it reflects how much closer the audio is to the fault than to a
 * healthy engine or ambient noise.
 *
 * Product requirement (2026-07-07): an anomaly is only ever reported when its
 * noise-discounted possibility exceeds 70%. A window at exactly the qualifying
 * margin (0.05) maps to 0.70; a decisive margin (≥ 0.30) saturates at 0.97.
 */
function marginToConfidence(margin) {
  return Math.max(0.70, Math.min(0.97, 0.70 + 1.08 * (margin - ANCHOR_MARGIN)));
}

/**
 * Compares a live 1024-dim embedding against all known references.
 * Returns the best match payload, or 'normal' if none meet the threshold.
 *
 * @param {Array<number>} liveEmbedding - 1024-d mean YAMNet embedding
 * @param {Array<number>|null} meanScores - 521-d mean YAMNet class scores for
 *        the same window. When provided, the acoustic domain gate runs first:
 *        speech/music/TV/ambient windows are rejected before any fingerprint
 *        comparison, because embedding similarity alone cannot separate them
 *        from fault recordings.
 */
export function findBestMatch(liveEmbedding, meanScores = null) {
  if (faultReferences.length === 0 || anchorReferences.length === 0) {
    Logger.warn(`[YAMNet] findBestMatch called with ${faultReferences.length} references`);
    // 'rejected_' prefix: these windows must count as rejections so the session
    // ABORTS ("unable to analyze") instead of publishing a fake-HEALTHY report
    // when the reference artifact failed to load.
    return { status: 'normal', confidence: 0, reason: 'rejected_no_references' };
  }
  if (!liveEmbedding || liveEmbedding.length !== 1024 ||
      !liveEmbedding.every(Number.isFinite) || !liveEmbedding.some(value => value !== 0)) {
    return { status: 'normal', confidence: 0, reason: 'rejected_invalid_embedding' };
  }

  // ── Stage 1: acoustic domain gate — is this vehicle audio at all? ──
  {
    const domain = evaluateAudioDomain(meanScores);
    if (!domain.accepted) {
      Logger.info(`[YAMNet] Domain gate REJECT: top1=${domain.top1} vehicle=${domain.vehicleScore.toFixed(2)} interferer=${domain.interfererScore.toFixed(2)}`);
      return {
        status: 'normal',
        anomaly: null,
        confidence: 0,
        reason: `rejected_domain_${domain.top1}`
      };
    }
  }

  // ── Stage 2: discriminative match — closer to a fault than to healthy? ──
  let bestScore = -1;
  let bestMatch = null;
  const familyScores = new Map();
  for (const ref of faultReferences) {
    const score = calculateCosineSimilarity(liveEmbedding, ref.emb);
    const family = ref.fault_type || ref.label;
    familyScores.set(family, Math.max(familyScores.get(family) ?? -1, score));
    if (score > bestScore) {
      bestScore = score;
      bestMatch = ref;
    }
  }
  const bestFamily = bestMatch.fault_type || bestMatch.label;
  let runnerUpScore = -1;
  for (const [family, score] of familyScores) {
    if (family !== bestFamily) runnerUpScore = Math.max(runnerUpScore, score);
  }
  const familyMargin = bestScore - runnerUpScore;
  let bestAnchor = 0;
  for (const anchor of anchorReferences) {
    const score = calculateCosineSimilarity(liveEmbedding, anchor.emb);
    if (score > bestAnchor) bestAnchor = score;
  }
  const margin = bestScore - bestAnchor;
  Logger.info(`[YAMNet] bestFault=${bestMatch.label}(${bestScore.toFixed(3)}) bestAnchor=${bestAnchor.toFixed(3)} margin=${margin.toFixed(3)}`);

  if (bestScore < ANOMALY_THRESHOLD) {
    return {
      status: 'normal',
      anomaly: null,
      confidence: 0,
      reason: `below_threshold_${bestScore.toFixed(2)}_vs_${ANOMALY_THRESHOLD}`
    };
  }
  if (margin < ANCHOR_MARGIN) {
    // Sounds like an engine, but no closer to a fault than to a healthy engine.
    // v10.1: windows in the NEAR band still count as CLEAN (status/reason and
    // therefore the primary rule are unchanged bit-for-bit) but carry the
    // family and margin so the session can offer a low-confidence "possible"
    // verdict when — and only when — the band overwhelmingly dominates.
    // Sweep-measured: near>=0.02 at a 0.85 session fraction adds 0 false
    // alarms over 140 held-out healthy clips and 0 over the interferer suite.
    return {
      status: 'normal',
      anomaly: null,
      confidence: 0,
      reason: `healthy_margin_${margin.toFixed(3)}`,
      nearFaultType: margin >= NEAR_ANCHOR_MARGIN ? (bestMatch.fault_type || bestMatch.label) : null,
      nearLabel: margin >= NEAR_ANCHOR_MARGIN ? bestMatch.label : null,
      nearMargin: margin >= NEAR_ANCHOR_MARGIN ? margin : 0,
      nearSourceFile: margin >= NEAR_ANCHOR_MARGIN ? (bestMatch.source_file || null) : null,
      familyMargin,
    };
  }

  // ── Stage 3: emit a candidate — the session-level fraction rule in
  // AudioRecorder decides whether the fault is sustained enough to report.
  const confidence = marginToConfidence(margin);
  Logger.info(`[YAMNet] Candidate window: ${bestMatch.label} (score=${bestScore.toFixed(3)}, margin=${margin.toFixed(3)}, conf=${confidence.toFixed(2)})`);
  return {
    status: 'candidate',
    anomaly: bestMatch.label,
    // Fault family — session votes aggregate per family so sibling references
    // of the same physical fault (e.g. three alternator-bearing recordings)
    // reinforce instead of splitting the fraction vote.
    faultType: bestMatch.fault_type || bestMatch.label,
    severity: bestMatch.severity || 'high',
    confidence,
    sourceFile: bestMatch.source_file || null, // Supabase reference that matched
    // Raw decision components — observability for debug panels / QA harnesses
    bestFaultSimilarity: bestScore,
    bestAnchorSimilarity: bestAnchor,
    margin,
    familyMargin,
    rms: 0 // Legacy field needed by UI
  };
}
