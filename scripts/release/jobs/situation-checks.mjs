// The general parser must continue rejecting DROP and CHECK. This one reviewed
// transaction widens three existing lists and validates all three replacements.
import { createHash } from 'node:crypto';
import { need } from './receipt.mjs';

export const situationMigration = '20261214180000_allow_demo_situations';
const checksum = 'c5cfe3d4962b564c1cb174833d0e9904db04ed1fc8c9486149ee6b8d6f16bcbb';

export function situationChecks(migration, sql) {
  need(migration.name === situationMigration && migration.checksum === checksum);
  need(createHash('sha256').update(sql).digest('hex') === checksum);

  // Compare pg_get_expr's unformatted output exactly. If PostgreSQL changes its
  // rendering, require review instead of accepting an ambiguous expression.
  const choices = [...sql.matchAll(/ IN \(([^)]+)\)/g)];
  need(choices.length === 3 && choices.every(match => match[1] === choices[0][1]));
  const values = choices[0][1].split(',').map(v => v.trim() + '::text');
  need(values.length === 21);
  const checks = [];
  for (const table of ['WaitlistEntry', 'ReferralAccessInvite', 'WorkspaceMarketingPreference']) {
    const optional = table !== 'WorkspaceMarketingPreference';
    const name = table + (optional ? '_marketing_scenario_check' : '_scenario_check');
    const column = optional ? '"marketingScenario"' : 'scenario';
    const version = optional ? '"marketingScenarioVersion"' : 'version';
    function expression(after) {
      const array = (after ? values : values.slice(0, 5)).join(', ');
      const allowed = '(' + column + ' = ANY (ARRAY[' + array + ']))';
      const v1 = '(' + version + ' = 1)';
      const pair = after ? '(' + v1 + ' AND ' + allowed + ')' : '(' + allowed + ' AND ' + v1 + ')';
      return optional ? '((("marketingScenario" IS NULL) AND ("marketingScenarioVersion" IS NULL)) OR ' + pair + ')' : pair;
    }
    checks.push({ kind: 'situationCheck', table, name, before: expression(false), after: expression(true) });
  }
  return checks;
}

export async function verifySituationCheck(client, check, after) {
  const result = await client.query(`SELECT pg_get_expr(c.conbin,c.conrelid,false) AS expression
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid
    JOIN pg_namespace n ON n.oid=t.relnamespace
    WHERE n.nspname='public' AND t.relname=$1 AND c.conname=$2
      AND c.contype='c' AND c.convalidated AND c.conislocal AND NOT c.connoinherit`,
  [check.table, check.name]);
  need(result.rowCount === 1 && result.rows[0].expression === (after ? check.after : check.before));
}
