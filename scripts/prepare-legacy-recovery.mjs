// Read-only against user history. Backups and validated candidates go into .state.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { zstdDecompressSync, zstdCompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
const runtime = resolve(process.env.CONTEXTBUDGET_TEST_RUNTIME || '.state/desktop-0.2.2-rc.5');
const load = name => import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai', name, 'lib/index.js')).href);
const { restoreReleasedV4Artifact } = await load('dsh-session-format-v3-to-v4');
const { Context } = await load('cordis');
const persistence = await load('dsh-session-persistence-jsonl');
const sourceRoot = resolve(process.argv[2]);
const output = resolve('.state/recovery/batch-' + Date.now());
const candidateRoot = join(output, 'sessions'); mkdirSync(candidateRoot, { recursive: true });
const reports = [];
for (const folder of readdirSync(sourceRoot, { withFileTypes: true }).filter(e => e.isDirectory())) {
  const original = join(sourceRoot, folder.name, 'session.v4.jsonl.zstd');
  let bytes;
  try { bytes = readFileSync(original); } catch { continue; }
  const rows = zstdDecompressSync(bytes).toString().trim().split('\n').map(JSON.parse);
  const { type, ...header } = rows[0], events = rows.slice(1), known = new Set(events.map(e => e.type));
  const report = { id: header.id, original, sha256: createHash('sha256').update(bytes).digest('hex') };
  try { restoreReleasedV4Artifact({ header, inheritedEventCount: 0, events }, known); report.status = 'healthy'; }
  catch (error) {
    report.originalError = error.message;
    let open = false;
    const bad = events.filter(e => {
      if (e.type === 'turn/start') open = true;
      if (e.type === 'turn/end') open = false;
      return !open && e.type === 'tool/result' && e.surfaceOp?.op === 'replace';
    });
    const bySeq = new Map(events.map(e => [e.seq, e]));
    const text = e => e?.data?.message?.content?.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const attributable = bad.length && bad.every(e => {
      let source = bySeq.get(e.surfaceOp.startSeq);
      const seen = new Set([e.seq]);
      while (source?.surfaceOp?.op === 'replace' && !seen.has(source.seq)) {
        seen.add(source.seq); source = bySeq.get(source.surfaceOp.startSeq);
      }
      return source?.type === 'tool/result' && source.data.message.source.callId === e.data.message.source.callId && (text(e)?.startsWith('[ContextBudget ') || text(e) === text(source));
    });
    if (!attributable) { report.status = 'needs-review'; reports.push(report); continue; }
    const badSeq = new Set(bad.map(e => e.seq));
    const repaired = events.map(e => badSeq.has(e.seq) ? {
      type: 'contextbudget/recovered-legacy-replacement', seq: e.seq, time: e.time, ignorable: true,
      data: { originalType: e.type, reason: 'Legacy ContextBudget replacement outside a turn; full original preserved in backup.' },
    } : e);
    restoreReleasedV4Artifact({ header, inheritedEventCount: 0, events: repaired }, known);
    const dir = join(candidateRoot, basename(sourceRoot), header.id); mkdirSync(dir, { recursive: true });
    report.backup = join(output, header.id + '.original.zstd'); writeFileSync(report.backup, bytes);
    report.candidate = join(dir, 'session.v4.jsonl.zstd');
    writeFileSync(report.candidate, Buffer.concat([
      zstdCompressSync(Buffer.from(JSON.stringify(rows[0]) + '\n')),
      zstdCompressSync(Buffer.from(repaired.map(JSON.stringify).join('\n') + '\n')),
    ]));
    report.repairedEvents = bad.length; report.status = 'candidate';
  }
  reports.push(report);
}
const ctx = new Context(), fiber = ctx.plugin(persistence, { root: candidateRoot, compression: 'zstd' }); await fiber.await();
try {
  for (const report of reports.filter(r => r.status === 'candidate')) {
    const handle = await ctx.sessionPersistence.open(report.id, 'read');
    try { const loaded = await handle.read(); report.events = loaded.events.length; report.status = 'validated'; }
    finally { await handle.close(); }
  }
} finally { await fiber.dispose(); }
const reportPath = join(output, 'report.json'); writeFileSync(reportPath, JSON.stringify(reports, null, 2));
console.log(JSON.stringify({ reportPath, sessions: reports.map(({ id, status, repairedEvents, events }) => ({ id, status, repairedEvents, events })) }, null, 2));
