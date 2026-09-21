import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { validateCatalog, validateStoragePath, selectReferences, verifyReferenceBytes,
  normalizeMechanicAudio, listReferenceObjects, fetchReferenceBytes } from '../scripts/lib/referenceCatalog.mjs';
const bytes = Buffer.from('reviewed recording');
const hash = createHash('sha256').update(bytes).digest('hex');
const approved = (changes = {}) => ({ storagePath: 'mechanic-uploads/bearing.wav', status: 'approved', sha256: hash,
  faultType: 'alternator_bearing_fault', label: 'Alternator bearing noise', severity: 'medium',
  verifiedBy: 'workshop-reviewer-1', verifiedAt: '2026-09-20T10:00:00Z', ...changes });
const catalog = entry => ({ schemaVersion: 1, entries: [entry] });
describe('mechanic reference intake', () => {
  it('requires explicit review and keeps pending uploads out of the model', () => {
    expect(validateCatalog(catalog(approved({ status: 'pending' })))).toEqual([]);
    expect(validateCatalog(catalog(approved()))[0].fault_type).toBe('alternator_bearing_fault');
  });
  it.each(['../bad.wav', '/bad.wav', 'x//bad.wav', 'x/%2e%2e/bad.wav', 'x\\bad.wav'])('rejects unsafe storage path %s', value => {
    expect(() => validateStoragePath(value)).toThrow();
  });
  it('rejects labels inferred from incomplete approval metadata', () => {
    expect(() => validateCatalog(catalog(approved({ verifiedBy: '' })))).toThrow();
    expect(() => validateCatalog(catalog(approved({ faultType: '' })))).toThrow();
    expect(() => validateCatalog(catalog(approved({ sha256: '' })))).toThrow();
  });
  it('keeps the explicitly excluded water-pump sample excluded', () => {
    expect(() => validateCatalog(catalog(approved({ storagePath: 'water_pump_failure_critical.wav' })))).toThrow();
  });
  it('discovers new audio but does not auto-approve it', () => {
    expect(selectReferences([{ name: 'mechanic-uploads/new.m4a' }], []).pending).toEqual(['mechanic-uploads/new.m4a']);
  });
  it('refuses missing approved or pinned recordings', () => {
    expect(() => selectReferences([], [], validateCatalog(catalog(approved())))).toThrow();
    expect(() => selectReferences([], [{ storagePath: 'existing.wav' }])).toThrow();
  });
  it('pins reviewed bytes so a later overwrite cannot change the approved sample', () => {
    const entry = validateCatalog(catalog(approved()))[0];
    expect(verifyReferenceBytes(bytes, entry)).toBe(hash);
    expect(() => verifyReferenceBytes(Buffer.from('replacement'), entry)).toThrow();
  });
  it('rejects the same recording approved under conflicting fault families', () => {
    expect(() => validateCatalog({ schemaVersion: 1, entries: [
      approved({ storagePath: 'mechanic-uploads/a.wav', faultType: 'alternator_bearing_fault' }),
      approved({ storagePath: 'mechanic-uploads/b.wav', faultType: 'piston_knock' }),
    ] })).toThrow('Conflicting fault labels');
  });
  it('uses bounded, shell-free conversion for mobile recordings', () => {
    const run = vi.fn(() => ({ status: 0, stdout: bytes }));
    expect(normalizeMechanicAudio(bytes, 'upload.m4a', run)).toBe(bytes);
    expect(run.mock.calls[0][2]).toMatchObject({ windowsHide: true, shell: false, timeout: 30000 });
    expect(() => normalizeMechanicAudio(bytes, 'upload.mp3', () => ({ error: new Error('missing') }))).toThrow('Install FFmpeg');
  });
  it('fails closed on a failed or malformed storage listing', async () => {
    await expect(listReferenceObjects('https://project.supabase.co', 'anon', async () => ({ ok: false, status: 403 }))).rejects.toThrow('403');
    await expect(listReferenceObjects('https://project.supabase.co', 'anon', async () => ({ ok: true, json: async () => ({ error: true }) }))).rejects.toThrow();
  });
  it('lists folders and paginates instead of missing later uploads', async () => {
    const request = vi.fn(async (_, options) => {
      const { prefix, offset } = JSON.parse(options.body);
      const data = prefix === 'mechanic' ? [{ name: 'sample.wav', id: 'a' }]
        : offset === 0 ? [{ name: 'mechanic', id: null }, ...Array.from({ length: 99 }, (_, i) => ({ name: `old-${i}.wav`, id: String(i) }))]
          : [{ name: 'last.wav', id: 'last' }];
      return { ok: true, json: async () => data };
    });
    const objects = await listReferenceObjects('https://project.supabase.co', 'anon', request);
    expect(objects).toHaveLength(101);
    expect(objects.some(o => o.name === 'mechanic/sample.wav')).toBe(true);
    expect(objects.some(o => o.name === 'last.wav')).toBe(true);
  });
  it('checks the hash again when downloading an approved recording', async () => {
    const entry = validateCatalog(catalog(approved()))[0];
    expect(await fetchReferenceBytes('https://project.supabase.co/files/', entry, async () => new Response(bytes))).toEqual(bytes);
    await expect(fetchReferenceBytes('https://project.supabase.co/files/', entry, async () => new Response('changed'))).rejects.toThrow();
  });
});
