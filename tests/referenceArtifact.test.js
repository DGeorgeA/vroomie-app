import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, afterEach } from 'vitest';
const artifact = JSON.parse(readFileSync(new URL('../public/fingerprints_v9.json', import.meta.url), 'utf8'));
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
async function load(data) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => data }));
  return (await import('../src/lib/datasetLoader')).loadReferenceSet();
}
describe('shipped reference integrity', () => {
  it('loads the actual shipped fault and anchor population', async () => {
    const references = await load(artifact);
    expect(references.faults.length).toBe(artifact.faults.length);
    expect(references.anchors.every(a => a.emb.length === 1024)).toBe(true);
  });
  it('rejects an artifact without healthy anchors', async () => {
    await expect(load({ ...artifact, anchors: artifact.anchors.filter(a => a.kind !== 'healthy') })).rejects.toThrow();
  });
  it('rejects malformed quantization', async () => {
    const data = structuredClone(artifact);
    data.faults[0].q.b64 = 'AAAA';
    await expect(load(data)).rejects.toThrow('1024 dimensions');
  });
});
