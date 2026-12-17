import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { databaseUrlWithDatabase, quoteIdentifier } from '../../../lib/postgres-ops.mjs';
import { additiveObjects, forwardOnly, newObjects } from '../forward-only.mjs';
import { situationMigration } from '../situation-checks.mjs';

async function source(name) {
  return (await readFile(new URL('../../../../prisma/migrations/' + name + '/migration.sql', import.meta.url), 'utf8')).replaceAll('\r\n','\n');
}
const sql = await source(situationMigration);
const migration = { name: situationMigration, checksum: createHash('sha256').update(sql).digest('hex') };
const plan = (text = sql, added = [migration]) =>
  forwardOnly({ candidate_sha: 'fixture' }, { migrations: [] }, { migrations: added }, async () => text);

test('only the exact situation migration can replace the three checks', async () => {
  assert.throws(() => additiveObjects(sql));
  const checks = await plan();
  assert.deepEqual(checks.map(c => c.table), ['WaitlistEntry', 'ReferralAccessInvite', 'WorkspaceMarketingPreference']);
  for (const check of checks) {
    assert.equal(check.before.match(/::text/g).length, 5);
    assert.equal(check.after.match(/::text/g).length, 21);
  }
  await assert.rejects(plan(sql + '\nSELECT 1;'));
  await assert.rejects(plan(sql, [{ ...migration, checksum: 'other' }]));
  await assert.rejects(plan(sql, [{ ...migration, name: 'other' }]));
  await assert.rejects(plan(sql, [migration, migration]));
  await assert.rejects(newObjects({query: async () => ({rowCount:0})}, checks, true));
  await assert.rejects(newObjects({query: async () => ({rowCount:1,rows:[{expression:'true'}]})}, checks, false));
});

test('PostgreSQL verifies all three validated checks and rejects drift and partial state',
  { skip: !process.env.RELEASE_TEST_ADMIN_URL }, async () => {
    const url = process.env.RELEASE_TEST_ADMIN_URL;
    assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
    const name = 'jitm_design_situation_' + randomUUID().replaceAll('-','');
    const admin = new Client({connectionString:url});
    await admin.connect();
    try {
      await admin.query('CREATE DATABASE ' + quoteIdentifier(name));
      const db = new Client({connectionString:databaseUrlWithDatabase(url,name)});
      try {
        await db.connect();
        await db.query('CREATE TABLE "Workspace" ("id" TEXT PRIMARY KEY); CREATE TABLE "WaitlistEntry" (); CREATE TABLE "ReferralAccessInvite" ();');
        await db.query(await source('20260910120000_marketing_scenario_continuity'));
        const checks = await plan();
        await newObjects(db,checks,false);
        await assert.rejects(newObjects(db,checks,true));
        await db.query(sql);
        await newObjects(db,checks,true);
        await assert.rejects(newObjects(db,checks,false));
        const last = checks[2];
        await db.query(`ALTER TABLE "WorkspaceMarketingPreference" DROP CONSTRAINT "${last.name}",
          ADD CONSTRAINT "${last.name}" CHECK (${last.after}) NOT VALID`);
        await assert.rejects(newObjects(db,checks,true));
        await db.query(`ALTER TABLE "WorkspaceMarketingPreference" VALIDATE CONSTRAINT "${last.name}"`);
        await newObjects(db,checks,true);
        await db.query(`ALTER TABLE "WorkspaceMarketingPreference" DROP CONSTRAINT "${last.name}",
          ADD CONSTRAINT "${last.name}" CHECK (${last.before})`);
        await assert.rejects(newObjects(db,checks,true));
        await assert.rejects(newObjects(db,checks,false));
      } finally {
        await db.end();
        await admin.query('DROP DATABASE ' + quoteIdentifier(name));
      }
    } finally { await admin.end(); }
  });
