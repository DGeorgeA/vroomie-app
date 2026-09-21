import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const engine = vi.hoisted(() => ({ initializeEmbeddingEngine: vi.fn(), getAudioAnalysis: vi.fn(), findBestMatch: vi.fn() }));
vi.mock('../src/lib/mlEmbeddingEngine', () => engine);
vi.mock('../src/lib/constellationMatcher', () => ({ loadConstellationIndex: vi.fn().mockResolvedValue(false), createRollingMatcher: vi.fn(), isIndexReady: vi.fn() }));
vi.mock('../src/lib/normalityScorer', () => ({ loadNormalityModel: vi.fn().mockResolvedValue(false), scoreNormality: vi.fn(), isNormalityReady: () => false }));
vi.mock('../src/lib/logger', () => ({ Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
let tracks, stream, processor, api, clock;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  tracks = [{ stop: vi.fn(), getSettings: () => ({ sampleRate: 16000 }) }];
  stream = { getTracks: () => tracks, getAudioTracks: () => tracks };
  processor = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
  class AudioContext {
    sampleRate = 16000; state = 'running'; destination = {};
    createScriptProcessor() { return processor; }
    createMediaStreamSource() { return { connect: vi.fn(), disconnect: vi.fn() }; }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  clock = 0;
  vi.stubGlobal('performance', { now: () => (clock += 1000) });
  vi.stubGlobal('window', { AudioContext });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } });
  engine.initializeEmbeddingEngine.mockResolvedValue({});
  engine.getAudioAnalysis.mockResolvedValue({ embedding: [], meanScores: [] });
  engine.findBestMatch.mockReturnValue({ status: 'candidate', anomaly: 'Bearing fault' });
  api = await import('../src/lib/audioFeatureExtractor');
});
afterEach(() => { api.stopExtraction(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('recording cancellation', () => {
  it('does not open a microphone after stop during model loading', async () => {
    const pending = deferred();
    engine.initializeEmbeddingEngine.mockReturnValueOnce(pending.promise);
    const starting = api.startExtraction(vi.fn(), 'ml');
    api.stopExtraction();
    pending.resolve({});
    await starting;
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  });
  it('releases a microphone granted after cancellation', async () => {
    const pending = deferred();
    navigator.mediaDevices.getUserMedia.mockReturnValueOnce(pending.promise);
    const starting = api.startExtraction(vi.fn(), 'ml');
    await Promise.resolve();
    api.stopExtraction();
    pending.resolve(stream);
    await starting;
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect(api.getActiveMediaStream()).toBeNull();
  });
  it('drops inference from the previous session after stop/restart', async () => {
    const pending = deferred();
    engine.getAudioAnalysis.mockReturnValueOnce(pending.promise);
    const oldCallback = vi.fn();
    await api.startExtraction(oldCallback, 'ml');
    const event = { inputBuffer: { numberOfChannels: 1, getChannelData: () => new Float32Array(4096).fill(0.05) } };
    await processor.onaudioprocess(event);
    await processor.onaudioprocess(event);
    await processor.onaudioprocess(event);
    const inFlight = processor.onaudioprocess(event);
    api.stopExtraction();
    const newCallback = vi.fn();
    await api.startExtraction(newCallback, 'ml');
    pending.resolve({ embedding: [], meanScores: [] });
    await inFlight;
    expect(newCallback).not.toHaveBeenCalled();
    expect(oldCallback.mock.calls.every(([value]) => value._workerResult.status === 'buffering')).toBe(true);
  });
});
