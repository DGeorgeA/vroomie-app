import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createTraceTracker, traceStatement, hasUsableSessionEvidence } from '../src/lib/traceDetection';

const near = (family = 'bearing', changes = {}) => ({ status: 'normal', reason: 'healthy_margin_0.025',
  nearFaultType: family, nearLabel: `${family} fault`, nearMargin: 0.025, familyMargin: 0.03, ...changes });
const strong = (family = 'bearing') => ({ status: 'candidate', faultType: family,
  anomaly: `${family} fault`, margin: 0.05, familyMargin: 0.03 });
const clean = { status: 'normal', reason: 'healthy_margin_-0.03' };
const repeat = (event, count) => Array.from({ length: count }, () => ({ ...event }));
function evaluate(events, gap = 950) {
  const tracker = createTraceTracker();
  events.forEach((event, i) => tracker.observe(event, i * gap));
  return tracker.getTrace();
}

describe('intermittent trace decision (synthetic window evidence, not audio accuracy)', () => {
  it('never reassures from short, rejected or unavailable-reference sessions', () => {
    for (const accepted of [0, 1, 2]) expect(hasUsableSessionEvidence({ accepted, rejections: 0 })).toBe(false);
    expect(hasUsableSessionEvidence({ accepted: 4, rejections: 5 })).toBe(false);
    expect(hasUsableSessionEvidence({ accepted: 10, rejections: 0, referenceFailure: true })).toBe(false);
    expect(hasUsableSessionEvidence({ accepted: 3, rejections: 0 })).toBe(true);
    expect(hasUsableSessionEvidence({ accepted: 0, rejections: 0, hasFingerprint: true })).toBe(true);
  });
  it('retains a named weak trace surrounded by healthy windows', () => {
    expect(evaluate([...repeat(clean, 40), ...repeat(near(), 8), ...repeat(clean, 40)])?.faultType).toBe('bearing');
  });
  it('combines candidate and near evidence for the same family', () => {
    expect(evaluate([...repeat(near(), 4), ...repeat(strong(), 4)])?.faultType).toBe('bearing');
  });
  it('requires at least seven of eight windows', () => {
    expect(evaluate([...repeat(near(), 6), clean, clean])).toBeNull();
    expect(evaluate([...repeat(near(), 7), clean])?.evidenceWindows).toBe(7);
    expect(evaluate(repeat(near(), 7))).toBeNull();
  });
  it('rejects silence, clean audio, isolated hits and ambiguous labels', () => {
    expect(evaluate(repeat(clean, 130))).toBeNull();
    expect(evaluate([...repeat(clean, 60), strong(), ...repeat(clean, 60)])).toBeNull();
    expect(evaluate(repeat(near('bearing', { familyMargin: 0.001 }), 50))).toBeNull();
    expect(evaluate([...repeat(near(), 4), ...repeat(near('pump'), 4)])).toBeNull();
  });
  it('does not combine evidence across invalid or rejected windows', () => {
    for (const interruption of [
      { status: 'normal', reason: 'rejected_silence' },
      { status: 'normal', reason: 'rejected_domain_Speech' },
      { status: 'error' },
    ]) expect(evaluate([...repeat(near(), 4), interruption, ...repeat(near(), 4)])).toBeNull();
    expect(evaluate(repeat(near(), 12), 1900)).toBeNull();
  });
  it('declines conflicting named traces within a recording', () => {
    expect(evaluate([...repeat(near(), 8), ...repeat(clean, 10), ...repeat(near('pump'), 8)])).toBeNull();
  });
  it('fails closed for invalid margins and out-of-order timestamps', () => {
    for (const margin of [NaN, Infinity, -0.1, 0.019]) {
      expect(evaluate(repeat(near('bearing', { nearMargin: margin }), 8))).toBeNull();
    }
    expect(evaluate(repeat(near(), 8), 0)).toBeNull();
  });
  it('reports a deterministic exact-label confusion matrix', () => {
    const cases = [
      ['bearing', repeat(near(), 8)], ['pump', repeat(near('pump'), 8)],
      ['bearing', [...repeat(clean, 30), ...repeat(strong(), 4), ...repeat(near(), 4), ...repeat(clean, 30)]],
      ['none', repeat(clean, 60)], ['none', [...repeat(near(), 6), clean, clean]],
      ['none', repeat(near('bearing', { familyMargin: 0 }), 30)],
    ];
    const matrix = {};
    for (const [expected, events] of cases) {
      const actual = evaluate(events)?.faultType || 'none';
      matrix[expected] ||= {};
      matrix[expected][actual] = (matrix[expected][actual] || 0) + 1;
      expect(actual).toBe(expected);
    }
    console.info('Synthetic decision confusion matrix (not field accuracy):', JSON.stringify(matrix));
  });
});

describe('spoken results', () => {
  let voice;
  beforeAll(async () => {
    vi.stubGlobal('window', { speechSynthesis: { getVoices: () => [], cancel: vi.fn(), speak: vi.fn() } });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
    voice = await import('../src/lib/voiceFeedback');
  });
  it('uses the requested caution and mechanic-check wording for traces', () => {
    const message = voice.buildScanMessage([{ type: 'Alternator bearing fault', isPossibleOnly: true }], 'en-US');
    expect(message).toContain(traceStatement('Alternator bearing fault'));
    expect(message).not.toContain('Issue detected');
    expect(message).not.toContain('%');
  });
  it('does not call a no-match recording proof of health', () => {
    expect(voice.buildScanMessage([], 'en-US')).toContain('does not confirm');
    expect(voice.buildScanMessage([], 'en-US')).not.toContain('sounds healthy');
  });
  it('keeps strong and possible findings distinct', () => {
    const message = voice.buildScanMessage([
      { type: 'Piston fault' }, { type: 'Belt noise', isPossibleOnly: true },
    ], 'en-US');
    expect(message).toContain('Issue detected: Piston fault.');
    expect(message).toContain('There could be a trace of Belt noise.');
  });
  it('delivers the trace through speech synthesis', () => {
    voice.speakScanResult([{ type: 'Bearing fault', isPossibleOnly: true }], 'en-US');
    expect(window.speechSynthesis.speak.mock.calls.at(-1)[0].text).toContain(traceStatement('Bearing fault'));
  });
});
