import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ loadReferenceSet: vi.fn(), loadGraphModel: vi.fn() }));
vi.mock('../src/lib/datasetLoader', () => ({ loadReferenceSet: mocks.loadReferenceSet }));
vi.mock('../src/lib/logger', () => ({ Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@tensorflow/tfjs', () => ({ loadGraphModel: mocks.loadGraphModel, tidy: fn => fn(), zeros: () => [] }));
import { YAMNET_CLASSES } from '../src/data/yamnet_classes';

const vector = (first, axis = 1) => {
  const result = new Float32Array(1024);
  result[0] = first;
  result[axis] = Math.sqrt(1 - first * first);
  return result;
};
let api, refs, scores, model;
beforeEach(async () => {
  vi.resetModules();
  refs = {
    faults: [
      { label: 'Bearing', fault_type: 'bearing', emb: vector(1) },
      { label: 'Pump', fault_type: 'pump', emb: vector(0, 2) },
    ],
    anchors: [{ kind: 'healthy', emb: vector(0.95) }],
  };
  model = { predict: vi.fn().mockReturnValue([]), dispose: vi.fn() };
  mocks.loadReferenceSet.mockImplementation(async () => refs);
  mocks.loadGraphModel.mockResolvedValue(model);
  scores = new Float32Array(YAMNET_CLASSES.length);
  scores[YAMNET_CLASSES.indexOf('Engine')] = 0.8;
  api = await import('../src/lib/mlEmbeddingEngine');
});

describe('production embedding matcher with controlled embeddings', () => {
  it('retains the strong-match decision and exact fault family', async () => {
    await api.initializeEmbeddingEngine();
    expect(api.findBestMatch(vector(1), scores)).toMatchObject({ status: 'candidate', faultType: 'bearing', anomaly: 'Bearing' });
  });
  it('exposes weak margin and family separation without promoting it to a candidate', async () => {
    refs.anchors[0].emb = vector(0.97);
    await api.initializeEmbeddingEngine();
    const result = api.findBestMatch(vector(1), scores);
    expect(result.status).toBe('normal');
    expect(result.nearFaultType).toBe('bearing');
    expect(result.nearMargin).toBeCloseTo(0.03);
    expect(result.familyMargin).toBeCloseTo(1);
  });
  it('exposes competing-family ambiguity to the trace filter', async () => {
    refs.anchors[0].emb = vector(0.97);
    refs.faults[1].emb = vector(0.99, 2);
    await api.initializeEmbeddingEngine();
    expect(api.findBestMatch(vector(1), scores).familyMargin).toBeLessThan(0.02);
  });
  it('does not bypass the domain gate when scores are missing', async () => {
    await api.initializeEmbeddingEngine();
    expect(api.findBestMatch(vector(1)).reason).toBe('rejected_domain_invalid_scores');
  });
  it('rejects malformed live embeddings', async () => {
    await api.initializeEmbeddingEngine();
    for (const embedding of [[], new Array(1024).fill(0), new Array(1024).fill(NaN)]) {
      expect(api.findBestMatch(embedding, scores).reason).toBe('rejected_invalid_embedding');
    }
  });
  it('requires anchors even if faults are available', async () => {
    refs.anchors = [];
    await api.initializeEmbeddingEngine();
    expect(api.isEngineReady()).toBe(false);
    expect(api.findBestMatch(vector(1), scores).reason).toBe('rejected_no_references');
  });
  it('shares initialization instead of racing two reference loads', async () => {
    await Promise.all([api.initializeEmbeddingEngine(), api.initializeEmbeddingEngine()]);
    expect(mocks.loadReferenceSet).toHaveBeenCalledOnce();
    expect(mocks.loadGraphModel).toHaveBeenCalledOnce();
  });
  it('disposes a failed warmup and retries instead of using a broken model', async () => {
    model.predict.mockImplementationOnce(() => { throw new Error('warmup failed'); });
    expect(await api.initializeEmbeddingEngine()).toBeNull();
    expect(model.dispose).toHaveBeenCalledOnce();
    expect(api.isEngineReady()).toBe(false);
    expect(await api.initializeEmbeddingEngine()).toBe(model);
    expect(api.isEngineReady()).toBe(true);
  });
});
