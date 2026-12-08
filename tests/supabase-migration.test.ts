import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_MIGRATION = path.resolve(
  process.cwd(),
  'supabase/migrations/20261208_citizen_health_integration.sql'
);
const CAPSTONE_MIGRATION =
  '/opt/lampp/htdocs/capstone/database/migrations/2026_12_08_citizen_health_integration.sql';

const REQUIRED_TABLES = [
  'patients',
  'appointments',
  'permits',
  'service_requests',
  'children',
  'surveillance_intel_queue',
];

test('migration adds citizen_user_id column and index to all 6 health tables without loosening anon RLS', () => {
  const sql = fs.readFileSync(REPO_MIGRATION, 'utf8');

  for (const table of REQUIRED_TABLES) {
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table}\\s+ADD COLUMN IF NOT EXISTS citizen_user_id BIGINT`, 'i'),
      `Missing citizen_user_id column migration for public.${table}`
    );
    assert.match(
      sql,
      new RegExp(`CREATE INDEX IF NOT EXISTS idx_${table}_citizen_user_id\\s+ON public\\.${table}\\s*\\(citizen_user_id\\)`, 'i'),
      `Missing citizen_user_id index for public.${table}`
    );
  }

  assert.doesNotMatch(sql, /\bTO\s+anon\b/i, 'Migration must not add anon RLS policies to sensitive health tables');
  assert.doesNotMatch(sql, /DISABLE ROW LEVEL SECURITY/i, 'Migration must never disable RLS');
});

test('capstone migration file stays identical to CitizenApp migration file', () => {
  const repoSql = fs.readFileSync(REPO_MIGRATION, 'utf8');
  const capstoneSql = fs.readFileSync(CAPSTONE_MIGRATION, 'utf8');
  assert.equal(capstoneSql, repoSql);
});
