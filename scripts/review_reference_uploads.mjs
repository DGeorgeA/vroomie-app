import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { listReferenceObjects, selectReferences, validateCatalog } from './lib/referenceCatalog.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/reference-baseline.json'), 'utf8'));
const environment = dotenv.parse(fs.readFileSync(path.join(ROOT, '.env.production'), 'utf8'));
const url = process.env.SUPABASE_URL || environment.VITE_SUPABASE_URL || config.publicConnection.url;
const key = process.env.SUPABASE_ANON_KEY || environment.VITE_SUPABASE_ANON_KEY || config.publicConnection.anonKey;
const index = process.argv.indexOf('--catalog');
if (index >= 0 && !process.argv[index + 1]) throw new Error('Missing --catalog path');
const approved = index >= 0 ? validateCatalog(JSON.parse(fs.readFileSync(path.resolve(ROOT, process.argv[index + 1]), 'utf8'))) : [];
const objects = await listReferenceObjects(url, key);
const { selected, pending } = selectReferences(objects, config.entries, approved);
const report = { checkedAt: new Date().toISOString(), project: new URL(url).hostname,
  selected: selected.map(({ storagePath, reviewed }) => ({ storagePath, reviewed: !!reviewed })), pending,
  candidateCatalog: { schemaVersion: 1, entries: pending.map(storagePath => ({
    storagePath, status: 'pending', sha256: '', faultType: '', label: '', severity: 'medium', verifiedBy: '', verifiedAt: '',
  })) } };
fs.mkdirSync(path.join(ROOT, 'scratch'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'scratch/reference-upload-review.json'), JSON.stringify(report, null, 2));
console.log(`Existing/reviewed references: ${selected.length}; pending mechanic review: ${pending.length}.`);
console.log('Review written to scratch/reference-upload-review.json. No remote writes or model activation performed.');
