import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const MAX_REFERENCE_BYTES = 25 * 1024 * 1024;
const AUDIO_EXTENSION = /\.(wav|mp3|m4a|aac|ogg|webm|flac)$/i;
export const EXCLUDED_REFERENCE_PATHS = new Set(['water_pump_failure_critical.wav']);

export function validateStoragePath(value) {
  if (typeof value !== 'string' || !value || value.length > 240 ||
      /[\\%?#\x00-\x1f]/.test(value) || value.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Unsafe storage path');
  }
  return value;
}

export function validateCatalog(catalog) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.entries) || catalog.entries.length > 1000) {
    throw new Error('Unsupported reference catalog');
  }
  const seen = new Set();
  const shaToFault = new Map();
  return catalog.entries.filter(entry => entry.status === 'approved').map(entry => {
    const storagePath = validateStoragePath(entry.storagePath);
    if (!AUDIO_EXTENSION.test(storagePath) || seen.has(storagePath)) throw new Error(`Unsupported or duplicate reference: ${storagePath}`);
    if (EXCLUDED_REFERENCE_PATHS.has(storagePath)) throw new Error('Excluded synthetic water-pump sample cannot be approved');
    if (!/^[a-f0-9]{64}$/i.test(entry.sha256 || '') ||
        !/^[a-z][a-z0-9_]{1,79}$/.test(entry.faultType || '') ||
        typeof entry.label !== 'string' || !entry.label.trim() || entry.label.length > 120 ||
        /[\x00-\x1f]/.test(entry.label) || !['low', 'medium', 'high', 'critical'].includes(entry.severity) ||
        typeof entry.verifiedBy !== 'string' || !entry.verifiedBy.trim() ||
        !Number.isFinite(Date.parse(entry.verifiedAt))) throw new Error(`Incomplete mechanic review: ${storagePath}`);
    const sha = entry.sha256.toLowerCase();
    const previousFault = shaToFault.get(sha);
    if (previousFault && previousFault !== entry.faultType) throw new Error(`Conflicting fault labels for recording hash: ${storagePath}`);
    shaToFault.set(sha, entry.faultType);
    seen.add(storagePath);
    return { storagePath, sha256: sha, label: entry.label.trim(),
      fault_type: entry.faultType, severity: entry.severity, reviewed: true,
      verified_by: entry.verifiedBy, verified_at: entry.verifiedAt };
  });
}

export async function listReferenceObjects(projectUrl, key, fetchImpl = fetch) {
  const objects = [];
  async function walk(prefix = '', depth = 0) {
    if (depth > 5) throw new Error('Reference folder nesting exceeds limit');
    for (let offset = 0; ; offset += 100) {
      if (offset >= 10000 || objects.length > 10000) throw new Error('Reference inventory exceeds limit');
      const response = await fetchImpl(`${projectUrl}/storage/v1/object/list/anomaly-patterns`, {
        method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix, offset, limit: 100, sortBy: { column: 'name', order: 'asc' } }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error(`Reference listing failed: HTTP ${response.status}`);
      const page = await response.json();
      if (!Array.isArray(page)) throw new Error('Invalid storage listing');
      for (const object of page) {
        const name = validateStoragePath(prefix ? `${prefix}/${object.name}` : object.name);
        if (object.id === null) await walk(name, depth + 1);
        else objects.push({ ...object, name });
      }
      if (page.length < 100) break;
    }
  }
  await walk();
  return objects;
}

export function selectReferences(objects, baseline, approved = []) {
  const candidates = new Map(baseline.map(entry => [entry.storagePath, entry]));
  for (const entry of approved) candidates.set(entry.storagePath, entry);
  const available = new Set(objects.map(object => object.name));
  for (const entry of baseline) {
    if (entry.origin !== 'local' && !available.has(entry.storagePath)) throw new Error(`Pinned recording missing from storage: ${entry.storagePath}`);
  }
  for (const entry of approved) if (!available.has(entry.storagePath)) throw new Error(`Approved recording missing from storage: ${entry.storagePath}`);
  const selected = [], pending = [];
  for (const object of objects) {
    if (!AUDIO_EXTENSION.test(object.name) || EXCLUDED_REFERENCE_PATHS.has(object.name)) continue;
    const entry = candidates.get(object.name);
    if (entry) selected.push(entry);
    else pending.push(object.name);
  }
  return { selected, pending };
}

export function verifyReferenceBytes(bytes, entry) {
  if (!bytes.length || bytes.length > MAX_REFERENCE_BYTES) throw new Error('Recording must be between 1 byte and 25 MB');
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== entry.sha256) throw new Error(`Recording changed since review: ${entry.storagePath}`);
  return actual;
}

export async function fetchReferenceBytes(baseUrl, entry, fetchImpl = fetch) {
  const storagePath = validateStoragePath(entry.storagePath);
  const response = await fetchImpl(baseUrl + storagePath.split('/').map(encodeURIComponent).join('/'), { signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw new Error(`Recording fetch failed: HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > MAX_REFERENCE_BYTES) throw new Error('Recording exceeds 25 MB');
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > MAX_REFERENCE_BYTES) throw new Error('Recording exceeds 25 MB');
    chunks.push(Buffer.from(chunk));
  }
  const bytes = Buffer.concat(chunks);
  verifyReferenceBytes(bytes, entry);
  return bytes;
}

export function normalizeMechanicAudio(bytes, storagePath, run = spawnSync) {
  // Existing PCM WAVs retain the factory's current decoder/preprocessing.
  if (/\.wav$/i.test(storagePath) && bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE') {
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const size = bytes.readUInt32LE(offset + 4);
      if (offset + 8 + size > bytes.length) break;
      if (bytes.toString('ascii', offset, offset + 4) === 'fmt ' && size >= 16) {
        const format = bytes.readUInt16LE(offset + 8), bits = bytes.readUInt16LE(offset + 22);
        if ((format === 1 && [16, 32].includes(bits)) || (format === 3 && bits === 32)) return bytes;
        break;
      }
      offset += 8 + size + size % 2;
    }
  }
  const result = run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-t', '61', '-ac', '1', '-ar', '16000',
    '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1',
  ], { input: bytes, timeout: 30000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, shell: false });
  if (result.error || result.status !== 0 || !result.stdout?.length) {
    throw new Error('Audio conversion failed. Install FFmpeg or provide a PCM WAV recording; no reference was activated.');
  }
  return result.stdout;
}
