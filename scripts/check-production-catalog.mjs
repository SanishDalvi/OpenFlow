import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function requiresCatalogCheck(env) {
  // Dedicated production-only switch protects the official deployment even
  // if Vercel's automatic system environment variables are disabled.
  // Guest-only deployments and contributor/CI previews keep working offline.
  return env.OPENFLOW_REQUIRE_CATALOG_SYNC === "1"
    || (env.VERCEL_ENV === "production"
      && Boolean(env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
}

export function buildExpectedCatalog(banks) {
  const rows = new Map();
  for (const bank of banks) {
    if (!Array.isArray(bank) || !bank.length) throw new Error("Invalid generated catalogue bank");
    for (const q of bank) {
      if (typeof q?.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(q.id)
          || q.id.length > 160 || q.id === "constructor" || rows.has(q.id)) {
        throw new Error("Invalid or duplicate exercise ID in generated catalogue");
      }
      const drill = typeof q.code === "string" || typeof q.referenceSql === "string";
      if (drill ? ("options" in q || "answer" in q) : !Array.isArray(q.options) || q.options.length !== 4) {
        throw new Error("Invalid answer kind for " + q.id);
      }
      const visibility = q.visibility ?? "practice";
      if (!["practice", "assessment"].includes(visibility) || (visibility === "assessment" && drill)) {
        throw new Error("Invalid visibility for " + q.id);
      }
      rows.set(q.id, visibility === "assessment" ? "assessment" : drill ? "drill" : "quiz");
    }
  }
  if (!rows.size) throw new Error("Empty generated catalogue");
  return Object.fromEntries(rows);
}

function publicKeyHeaders(key) {
  if (key.startsWith("sb_publishable_")) return { apikey: key };
  // A legacy JWT anon key is also allowed. Never send a service-role or
  // secret key to this check, even if accidentally placed in a public variable.
  try {
    const parts = key.split(".");
    if (parts.length === 3 && JSON.parse(Buffer.from(parts[1], "base64url").toString()).role === "anon") {
      return { apikey: key, Authorization: "Bearer " + key };
    }
  } catch { /* Reject malformed or privileged keys below. */ }
  throw new Error("Catalogue check requires a Supabase publishable or legacy anon key");
}

export async function verifyCatalogRelease(expected, env, fetchImpl = fetch) {
  if (!requiresCatalogCheck(env)) return false;
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error("Catalogue check requires the configured Supabase URL and publishable key");
  let endpoint;
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error();
    endpoint = new URL("/rest/v1/rpc/practice_catalog_release_ready", url);
  } catch {
    throw new Error("Catalogue check requires a valid HTTPS Supabase URL");
  }
  const headers = publicKeyHeaders(key);
  let result;
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ expected_catalog: expected }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error();
    result = await response.json();
  } catch {
    throw new Error("Could not verify the production catalogue. Check the database migration, API configuration and connection, then retry deployment.");
  }
  if (result !== true) {
    throw new Error("Production catalogue is not synchronized. Run scripts/build_practice_answer_catalog.py against this trusted revision, review and apply its SQL to the deployment database, then retry deployment.");
  }
  return true;
}

async function main() {
  if (!requiresCatalogCheck(process.env)) {
    console.log("Production catalogue check not required for this build.");
    return;
  }
  const banks = ["dsa", "aptitude", "cs", "assessment"].map(name =>
    JSON.parse(readFileSync(new URL("../generated/" + name + ".json", import.meta.url), "utf8")));
  const expected = buildExpectedCatalog(banks);
  await verifyCatalogRelease(expected, process.env);
  console.log("Verified production catalogue: " + Object.keys(expected).length + " exercise IDs and answer kinds.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
