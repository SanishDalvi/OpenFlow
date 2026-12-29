# OpenFlow maintenance

## Dependency updates

Dependabot checks npm and GitHub Actions on Mondays at 09:00 India time.
Patch and minor updates share a PR per ecosystem. Major updates stay separate.
Version update PRs are capped at three for npm and two for Actions. Review each
group's changelog and lockfile changes. If a group fails, isolate the failing
dependency before accepting the others.

## Reviewing a pull request

1. Open the latest Checks run. Review the contributor report and verify the
   proposed merge against current main. A skipped or stale check is inconclusive.
2. For exercise changes, check the solution, distractors, examples and teaching
   value. For interface changes, check the preview on narrow and wide screens.
3. Inspect dependency changes, authentication, database permissions and workflow
   changes manually. Separate deployment authorization issues from code failures.
4. Confirm the right issue and contributor before applying program labels.
   Dependency bot PRs are maintenance work and do not earn program points.
5. After merging, check the new main commit's verification job and deployment.
   If either fails, investigate before merging further changes.

These files do not grant automatic merge permission or configure branch protection.

## Runtime and verification

The application uses Node.js 26, documented in `.nvmrc` and `package.json`.
CI reads the same version file and production should use the same major version.
Keep the lockfile, runtime configuration and documentation aligned when upgrading.
Run all Node test suites (`node --test tests/*.test.mjs`) and the existing Python,
typecheck, build and browser checks before shipping a change.

The required database-access job starts a fresh Supabase database, compares the
exact migration versions, synchronizes the current trusted catalogue, and runs
`scripts/run-db-tests.sh`. The PostgreSQL/PostgREST workflow exercises the full
ordered migration chain, legacy-progress upgrade and direct API writes.
The shared post-migration suite includes daily missions and their revision,
ownership and payload-shape checks. All SQL fixtures run only in disposable
databases, never against production or a persistent learner database.

## Database migration ledger

Apply new migrations in ascending filename order. A fresh database can apply
every repository migration. For an existing database, inspect its ledger first:

```sql
select version, name from supabase_migrations.schema_migrations order by version;
```

The version is the numeric filename prefix. A migration applied through another
tool or the SQL editor may have a different ledger version or no recorded
version even if the schema already contains its changes. A matching count or name
alone does not prove that the SQL is equivalent.

If versions differ, stop before automated schema deployment. Compare the recorded
migration SQL and actual schema with the repository revision in a disposable
clone or staging environment. Back up the live database, verify the proposed
ledger reconciliation and obtain maintainer approval before any repair. Never
blindly replay an existing migration, delete ledger entries or run a database
push against a mismatched history. Keep the historical migration files immutable;
use reviewed forward migrations for actual schema changes.

Catalogue updates are a separate, additive synchronization step. Follow the
[production release gate](practice-answer-validation.md#production-release-gate)
for the exact trusted release commit. Do not bypass the guard or use privileged
credentials in CI.
