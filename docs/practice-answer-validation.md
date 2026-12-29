# Trusted practice-answer validation

The public, versioned JSON content bank is the source of exercise IDs and
answer kinds and visibility. Assessment-only MCQs register as the distinct `assessment` kind, not `quiz`. The web client treats DSA completions as JSON boolean `true`
and the four-option aptitude/CS quizzes as JSON integers 0–3. The database now
enforces the same distinction on INSERT, UPDATE and upsert (including calls
from `record_practice_quiz`), rather than relying on client-side filtering.

## Deploy

Use every migration in filename order, including
`202612230001_daily_mission.sql` after the practice reviews migration. Apply
`202612240001_practice_answer_validation.sql` to seed the existing catalogue
in a private schema and enable the validation trigger. This is additive: no
answer rows are changed or removed, and the owner-only RLS policy, grants
and existing CHECK constraints remain unchanged.

Apply `202612290001_assessment_catalog_visibility.sql` before syncing the unified
bank. It extends the private registry and rejects assessment IDs in practice
writes (including the quiz RPC). Existing practice IDs, saved answers and
older production build checks continue to work. The new production release
requires all assessment IDs to be synchronized as well.

For every later content deployment, generate the registry update from the
**trusted repository revision being deployed** (no manually edited lists):

```sh
python3 scripts/build_practice_answer_catalog.py > practice-answer-catalog.sql
```

Review the generated SQL, then apply as the database administrator before
deploying the matching web build (SQL editor or `psql -X -v ON_ERROR_STOP=1 -f
practice-answer-catalog.sql` against the operator-selected test database
first). The script is deterministic and transactional; rerunning is safe.
Published IDs and their answer kinds are immutable. A changed kind aborts
the transaction rather than silently breaking old clients. IDs are retained
to preserve old clients and progress; adding an exercise requires no change
to the historical migration. A new exercise unavailable in the registry is
rejected until the trusted sync runs. Browser credentials cannot modify the
registry.

Rows written before the migration, including invalid historical rows, are
left intact. Valid rows can still be updated, legacy invalid rows can be
deleted or corrected, and new writes of invalid values are rejected with
SQLSTATE 23514. The client already filters unexpected legacy answers.
This validates ID and type, not correctness of a learner's self-reported
drill completion or the quiz review's `p_correct` flag.

## Production release gate

After applying `20261228044224_practice_catalog_release_check.sql` to the
deployment database, production builds check the complete generated catalogue
against its live validation registry. The check passes only if every published
practice and assessment ID has the matching registered kind. Extra historical IDs are intentionally allowed.
The anonymous RPC returns a Boolean, has no write access, and does not expose
learner data or permit direct access to the private catalogue. Keep
`openflow_internal` and `openflow_release` outside the exposed API schemas.

The official Vercel project should set `OPENFLOW_REQUIRE_CATALOG_SYNC=1` in
**Production only**. Account-enabled Vercel production builds also check
automatically. Local and preview builds do not contact production; a maintainer
can explicitly run the read-only check:

```sh
# Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
# to the selected deployment; never use a service-role or secret key.
OPENFLOW_REQUIRE_CATALOG_SYNC=1 npm run check:catalog-release
```

For a new content release:

1. Check out the exact trusted commit approved for production and apply any new reviewed schema migration to the target database first.
2. Generate and review its additive registry SQL as described above.
3. Apply that SQL to the appropriate database as an administrator.
4. Run the read-only release check and deploy (or retry the blocked deployment).

If an automatic Vercel build runs before step 3, it deliberately fails instead
of publishing exercises that cannot save progress. The previous successful
production deployment remains available. After the sync, redeploy the same
trusted commit. A missing migration, wrong answer kind, missing URL/key,
network failure or unexpected response also blocks the build. Fix the cause
rather than bypassing the guard. No production credentials or database
mutation are required in CI or contributor PRs.

## Verify and roll back

The required database-access check verifies the exact applied migration versions, synchronizes
the current catalogue and runs ownership, achievement, study, daily mission, review
and release-gate SQL tests against a disposable Supabase database. The release-gate migration
only adds a read-only RPC; do not remove it while the production build guard
is enabled.

The database workflow creates a disposable PostgreSQL database and a
test-only signed-JWT PostgREST API. It exercises the migration inside a
rolled-back transaction before applying it, runs the catalog sync twice,
exercises existing achievement/review tests, and checks invalid direct
POST/PATCH/upsert and RPC requests, valid writes, guest denial, and owner
isolation. No real account, production credentials, or production data is
needed. Run the same steps from `.github/workflows/achievement-db.yml` on an
isolated test service; never point the HTTP test at a production endpoint.

For rollback, disable the new protection by removing only its trigger
and function, leaving both the answers and registry intact:

```sql
begin;
drop trigger if exists validate_practice_answer on public.practice_answers;
drop function if exists openflow_internal.validate_practice_answer();
commit;
```

The pre-existing RLS and CHECK still apply. Keep the registry until a
reviewed forward migration reinstates the validator; this rollback does not
remove any saved progress.
