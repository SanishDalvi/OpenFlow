import test from "node:test";
import assert from "node:assert/strict";
import { buildExpectedCatalog, requiresCatalogCheck, verifyCatalogRelease } from "../scripts/check-production-catalog.mjs";

const quiz = { id: "quiz-one", options: ["a", "b", "c", "d"], answer: 0 };
const drill = { id: "drill-one", code: "def solve(): pass" };
const sql = { id: "sql-one", referenceSql: "select 1" };
const assessment = { ...quiz, id: "assessment-one", visibility: "assessment" };
const expected = { "quiz-one": "quiz", "drill-one": "drill", "sql-one": "drill", "assessment-one": "assessment" };
const env = {
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
};
const mock = value => async () => Response.json(value);

test("checks all generated banks and recognizes SQL drill and quiz kinds", () => {
  assert.deepEqual(buildExpectedCatalog([[quiz], [drill], [sql], [assessment]]), expected);
  assert.throws(() => buildExpectedCatalog([[quiz], [quiz]]), /duplicate/);
  assert.throws(() => buildExpectedCatalog([[{ ...drill, visibility: "assessment" }]]), /visibility/);
  assert.throws(() => buildExpectedCatalog([[]]), /bank/);
  assert.throws(() => buildExpectedCatalog([[{ id: "bad-kind" }]]), /answer kind/);
  assert.throws(() => buildExpectedCatalog([[{ ...drill, options: quiz.options }]]), /answer kind/);
});

test("only account-enabled production or an explicit forced build checks the database", async () => {
  assert.equal(requiresCatalogCheck({}), false);
  assert.equal(requiresCatalogCheck({ VERCEL_ENV: "production" }), false);
  assert.equal(requiresCatalogCheck({ ...env, VERCEL_ENV: "preview" }), false);
  assert.equal(requiresCatalogCheck({ ...env }), true);
  assert.equal(requiresCatalogCheck({ OPENFLOW_REQUIRE_CATALOG_SYNC: "1" }), true);
  assert.equal(await verifyCatalogRelease(expected, { ...env, VERCEL_ENV: "preview" },
    () => assert.fail("preview must not contact production")), false);
});

test("passes only for a genuine Boolean true and sends the exact ID-kind mapping", async () => {
  assert.equal(await verifyCatalogRelease(expected, env, async (url, request) => {
    assert.equal(String(url), "https://example.supabase.co/rest/v1/rpc/practice_catalog_release_ready");
    assert.deepEqual(JSON.parse(request.body), { expected_catalog: expected });
    assert.equal(request.headers.apikey, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    assert.equal(request.headers.Authorization, undefined);
    assert.equal(request.redirect, "error");
    assert.equal(request.cache, "no-store");
    return Response.json(true);
  }), true);
});

test("a missing ID, a kind mismatch, or unexpected response blocks production", async () => {
  for (const value of [false, null, "true", { ready: true }]) {
    await assert.rejects(verifyCatalogRelease(expected, env, mock(value)), /not synchronized/);
  }
  await assert.rejects(verifyCatalogRelease(expected, env, async () => new Response("unavailable", { status: 503 })), /Could not verify/);
  await assert.rejects(verifyCatalogRelease(expected, env, async () => { throw Error("timeout"); }), /Could not verify/);
  await assert.rejects(verifyCatalogRelease(expected, env, async () => new Response("malformed")), /Could not verify/);
});

test("missing config, insecure URLs and elevated keys fail closed before any request", async () => {
  const never = () => assert.fail("invalid config must not send requests");
  await assert.rejects(verifyCatalogRelease(expected, { OPENFLOW_REQUIRE_CATALOG_SYNC: "1" }, never), /configured/);
  await assert.rejects(verifyCatalogRelease(expected, { ...env, NEXT_PUBLIC_SUPABASE_URL: "http://example.com" }, never), /HTTPS/);
  await assert.rejects(verifyCatalogRelease(expected, { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test_only" }, never), /publishable/);
  const adminJwt = "header." + Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url") + ".signature";
  await assert.rejects(verifyCatalogRelease(expected, { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: adminJwt }, never), /publishable/);
});

test("legacy anonymous keys remain compatible", async () => {
  const legacy = "header." + Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url") + ".signature";
  await verifyCatalogRelease(expected, { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: legacy }, async (_url, request) => {
    assert.equal(request.headers.Authorization, "Bearer " + legacy);
    return Response.json(true);
  });
});
