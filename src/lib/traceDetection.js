// A trace is repeated local evidence, not a diagnosis or calibrated probability.
export const TRACE_WINDOW_COUNT = 8;
export const TRACE_MIN_HITS = 7;
export const TRACE_MIN_MARGIN = 0.02;
export const TRACE_MIN_FAMILY_MARGIN = 0.02;
export const TRACE_MAX_GAP_MS = 1800;

export function traceStatement(name) {
  return `There could be a trace of ${name}. Please do a quick check-up with your local mechanic.`;
}

export function hasUsableSessionEvidence({ accepted, rejections, hasFingerprint = false, referenceFailure = false }) {
  if (hasFingerprint) return true;
  return Number.isInteger(accepted) && Number.isInteger(rejections) &&
    accepted >= 3 && rejections >= 0 && rejections <= accepted && !referenceFailure;
}

export function createTraceTracker() {
  let windows = [];
  let previousTime = null;
  const matches = new Map();
  return {
    observe(result, capturedAt) {
      if (result.status === 'buffering' || result.status === 'fingerprint_match') return;
      if (!Number.isFinite(capturedAt) ||
          (previousTime !== null && (capturedAt <= previousTime || capturedAt - previousTime > TRACE_MAX_GAP_MS))) {
        windows = [];
      }
      previousTime = capturedAt;
      if (!Number.isFinite(capturedAt) || result.reason?.startsWith('rejected_') ||
          !['normal', 'candidate'].includes(result.status)) {
        windows = [];
        return;
      }
      const candidate = result.status === 'candidate';
      const family = candidate ? result.faultType : result.nearFaultType;
      const margin = candidate ? result.margin : result.nearMargin;
      const eligible = family && Number.isFinite(margin) && margin >= TRACE_MIN_MARGIN &&
        Number.isFinite(result.familyMargin) && result.familyMargin >= TRACE_MIN_FAMILY_MARGIN;
      windows.push(eligible ? {
        family, label: candidate ? result.anomaly : result.nearLabel,
        sourceFile: candidate ? result.sourceFile : result.nearSourceFile,
        margin, capturedAt,
      } : null);
      if (windows.length > TRACE_WINDOW_COUNT) windows.shift();
      if (windows.length < TRACE_WINDOW_COUNT) return;
      const byFamily = new Map();
      for (const window of windows) {
        if (!window) continue;
        const group = byFamily.get(window.family) || [];
        group.push(window);
        byFamily.set(window.family, group);
      }
      for (const [key, group] of byFamily) {
        if (group.length < TRACE_MIN_HITS) continue;
        const labelHits = new Map();
        for (const w of group) labelHits.set(w.label, (labelHits.get(w.label) || 0) + 1);
        const label = [...labelHits].sort((a, b) => b[1] - a[1])[0][0];
        matches.set(key, {
          faultType: key, label, sourceFile: group.find(w => w.label === label)?.sourceFile,
          evidenceWindows: group.length, observedWindows: TRACE_WINDOW_COUNT,
          firstCapturedAt: group[0].capturedAt,
          meanMargin: group.reduce((sum, w) => sum + w.margin, 0) / group.length,
        });
      }
    },
    getTrace() {
      // Competing trace families need a fresh recording, not an arbitrary winner.
      return matches.size === 1 ? { ...matches.values().next().value } : null;
    },
  };
}
