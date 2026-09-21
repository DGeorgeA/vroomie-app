import { describe, it, expect, vi } from 'vitest';
import { YAMNET_CLASSES } from '../src/data/yamnet_classes';
vi.mock('../src/lib/logger', () => ({ Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../src/lib/datasetLoader', () => ({ loadReferenceSet: vi.fn() }));
import { evaluateAudioDomain, findBestMatch } from '../src/lib/mlEmbeddingEngine';

describe('audio gate validity', () => {
  it.each([null, [], new Array(521).fill(NaN), new Array(521).fill(Infinity), new Array(521).fill(0), new Array(521).fill(-1)])(
    'rejects unusable classifier scores (%#)', scores => expect(evaluateAudioDomain(scores).accepted).toBe(false),
  );
  it('accepts engine scores but rejects dominant speech', () => {
    const engine = new Array(YAMNET_CLASSES.length).fill(0);
    engine[YAMNET_CLASSES.indexOf('Engine')] = 0.8;
    expect(evaluateAudioDomain(engine).accepted).toBe(true);
    const speech = new Array(YAMNET_CLASSES.length).fill(0);
    speech[YAMNET_CLASSES.indexOf('Speech')] = 0.8;
    expect(evaluateAudioDomain(speech).accepted).toBe(false);
  });
  it('returns an explicit rejection when references have not loaded', () => {
    expect(findBestMatch(new Array(1024).fill(0.1), null).reason).toBe('rejected_no_references');
  });
});
