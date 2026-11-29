import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const auditTool = path.join(projectRoot, 'tools/sndh-corpus-audit.mjs');
const words = (...values) => values.flatMap(value => [value >>> 8, value & 0xFF]);
const text = value => Array.from(value, character => character.charCodeAt(0));

function multiSubtuneFixture() {
    // Header end is 30, driver start 34. Init stores d0.w; play writes its
    // low byte to YM register zero, making the selected subtune observable.
    const initOffset = 34;
    const exitOffset = 42;
    const playOffset = 44;
    return Uint8Array.from([
        ...words(0x6000, initOffset - 2),
        ...words(0x6000, exitOffset - 6),
        ...words(0x6000, playOffset - 10),
        ...text('SNDH##03#!02TC50'), 0, 0,
        ...text('HDNS'),
        ...words(0x33C0, 0x0000, 0x0200, 0x4E75),
        ...words(0x4E75),
        ...words(0x13FC, 0x0000, 0x00FF, 0x8800),
        ...words(0x1039, 0x0000, 0x0201),
        ...words(0x13C0, 0x00FF, 0x8802, 0x4E75),
    ]);
}

function runAudit(corpus, options = []) {
    const result = spawnSync(process.execPath, [auditTool, '--corpus', corpus, ...options], {
        encoding: 'utf8',
        timeout: 30_000,
        maxBuffer: 16 * 1024 * 1024,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
}

test('SNDH-Korpus-Audit: Subtune-Auswahl und Gesamtgrenzen', async t => {
    const directory = mkdtempSync(path.join(tmpdir(), 'sndh-corpus-audit-'));
    const filename = path.join(directory, 'three-subtunes.sndh');
    writeFileSync(filename, multiSubtuneFixture());
    t.after(() => rmSync(directory, { recursive: true, force: true }));

    await t.test('Defaultmodus führt ausschließlich den deklarierten Default-Subtune aus', () => {
        const report = runAudit(filename, ['--plays', '1']);
        assert.equal(report.format, 'chiptunes-fantasy-sndh-corpus-audit-v2');
        assert.equal(report.options.allSubtunes, false);
        assert.deepEqual(report.files[0].selectedSubtunes, [2]);
        assert.equal(report.files[0].subtuneAudits.length, 1);
        assert.equal(report.files[0].subtuneAudits[0].registers[0], 2);
        assert.equal(report.summary.subtuneRunsAttempted, 1);
        assert.equal(report.summary.fullyExecuted, 1);
    });

    await t.test('Opt-in führt alle Subtunes in aufsteigender Reihenfolge aus', () => {
        const report = runAudit(filename, ['--plays', '1', '--all-subtunes', '1']);
        assert.deepEqual(report.files[0].selectedSubtunes, [1, 2, 3]);
        assert.deepEqual(report.files[0].subtuneAudits.map(audit => audit.subtune), [1, 2, 3]);
        assert.deepEqual(report.files[0].subtuneAudits.map(audit => audit.registers[0]), [1, 2, 3]);
        assert.equal(report.summary.subtuneRunsAttempted, 3);
        assert.equal(report.summary.fullyExecuted, 3);
        assert.equal(report.summary.filesFullyExecuted, 1);
    });

    await t.test('Subtune-Gesamtlimit erzeugt einen expliziten skipped-Datensatz', () => {
        const report = runAudit(filename, [
            '--plays', '1', '--all-subtunes', '1', '--max-subtune-runs', '2',
        ]);
        const audits = report.files[0].subtuneAudits;
        assert.equal(report.summary.subtuneRunsAttempted, 2);
        assert.equal(report.summary.subtuneRunsSkipped, 1);
        assert.equal(audits[2].skipped, true);
        assert.equal(audits[2].error.code, 'SUBTUNE_RUN_LIMIT');
        assert.deepEqual(report.skippedSubtunes.map(audit => audit.subtune), [3]);
        assert.equal(report.controlledRejections.length, 0);
    });

    await t.test('Globaler Cycle-Haushalt unterbricht und überspringt weitere Läufe', () => {
        const report = runAudit(filename, [
            '--plays', '1', '--all-subtunes', '1', '--max-total-cycles', '1',
        ]);
        const audits = report.files[0].subtuneAudits;
        assert.equal(report.summary.totalCycles, 1);
        assert.equal(report.summary.subtuneRunsAttempted, 1);
        assert.equal(audits[0].error.code, 'TOTAL_CYCLE_LIMIT');
        assert.equal(audits[0].exitCompleted, true);
        assert.deepEqual(audits.slice(1).map(audit => audit.error.code), ['TOTAL_CYCLE_LIMIT', 'TOTAL_CYCLE_LIMIT']);
        assert.equal(report.summary.subtuneRunsSkipped, 2);
        assert.equal(report.controlledRejections.length, 1);
    });

    await t.test('PCM-Gesamtlimit begrenzt Doppelrenderungen pro Subtune', () => {
        const report = runAudit(filename, [
            '--plays', '1', '--all-subtunes', '1', '--pcm-seconds', '0.001',
            '--sample-rate', '8000', '--max-pcm-runs', '1',
        ]);
        const audits = report.files[0].subtuneAudits;
        assert.equal(report.summary.pcmChecked, 1);
        assert.equal(report.summary.pcmSkipped, 2);
        assert.equal(audits[0].pcm.samples, 8);
        assert.equal(audits[0].pcm.deterministic, true);
        assert.deepEqual(audits.slice(1).map(audit => audit.pcm.skipped), ['PCM_RUN_LIMIT', 'PCM_RUN_LIMIT']);
    });

    await t.test('Parserfehlerposition und Audit-Werkzeughash sind im Bericht enthalten', () => {
        const invalid = multiSubtuneFixture();
        invalid.set(text('NOPE'), 16);
        const invalidFilename = path.join(directory, 'invalid-tag.sndh');
        writeFileSync(invalidFilename, invalid);
        const report = runAudit(invalidFilename, ['--plays', '1']);
        assert.equal(report.controlledRejections[0].error.code, 'UNKNOWN_TAG');
        assert.equal(report.controlledRejections[0].error.offset, 16);
        assert.match(report.sourceSha256['tools/sndh-corpus-audit.mjs'], /^[a-f0-9]{64}$/);
    });

    await t.test('Ungültige Schalter und Grenzen werden vor dem Audit abgelehnt', () => {
        for (const options of [
            ['--all-subtunes', 'yes'],
            ['--max-subtune-runs', '0'],
            ['--max-total-cycles', '0'],
            ['--max-pcm-runs', '-1'],
        ]) {
            const result = spawnSync(process.execPath, [auditTool, '--corpus', filename, ...options], {
                encoding: 'utf8',
                timeout: 30_000,
            });
            assert.notEqual(result.status, 0, options.join(' '));
            assert.match(result.stderr, /RangeError/);
        }
    });
});
