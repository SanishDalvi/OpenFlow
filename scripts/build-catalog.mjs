import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../content/", import.meta.url));
const output = fileURLToPath(new URL("../generated/", import.meta.url));
const original = JSON.parse(readFileSync(new URL("./original-order.json", import.meta.url), "utf8"));
const tracks = {
  dsa: ["dsa", "DSA"],
  aptitude: ["aptitude", "Aptitude"],
  "cs-fundamentals": ["cs", "CS fundamentals"],
};
const banks = { dsa: [], aptitude: [], cs: [] };
const assessments = [];
const seen = new Set();
for (const file of readdirSync(source, { recursive: true, withFileTypes: true })) {
  if (file.isDirectory()) continue;
  const path = join(file.parentPath, file.name);
  if (!file.isFile() || !file.name.endsWith(".json")) throw Error("Unexpected file: " + path);
  const exercise = JSON.parse(readFileSync(path, "utf8"));
  const { id, topic, track } = exercise;
  const folder = Object.keys(tracks).find(key => tracks[key][1] === track);
  if (!folder || typeof topic !== "string" || typeof id !== "string" ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 160 || id === "constructor") {
    throw Error("Invalid track, topic or exercise ID in " + path);
  }
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug || path !== join(source, folder, slug, id + ".json")) {
    throw Error("Expected content/" + [folder, slug, id + ".json"].join("/") + ", got " + path);
  }
  if (seen.has(id)) throw Error("Duplicate exercise ID: " + id);
  seen.add(id);
  const visibility = exercise.visibility;
  if (!["practice", "assessment"].includes(visibility)) throw Error("Invalid visibility: " + id);
  if (!["Easy", "Medium", "Hard"].includes(exercise.level)) throw Error("Invalid level: " + id);
  if (visibility === "assessment") {
    if ("code" in exercise || "referenceSql" in exercise ||
        !Array.isArray(exercise.options) || exercise.options.length !== 4 ||
        exercise.options.some(option => typeof option !== "string" || !option.trim()) ||
        new Set(exercise.options.map(option => option.trim())).size !== 4 ||
        !Number.isInteger(exercise.answer) || exercise.answer < 0 || exercise.answer > 3 ||
        ["title", "prompt", "explanation"].some(key => typeof exercise[key] !== "string" || !exercise[key].trim())) {
      throw Error("Invalid assessment question: " + id);
    }
    assessments.push(exercise);
  } else {
    banks[tracks[folder][0]].push(exercise);
  }
}

// Preserve the pre-migration sequence. New files need no shared ordering edits.
for (const [name, bank] of Object.entries(banks)) {
  const rank = new Map(original[name].map((id, i) => [id, i]));
  bank.sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (bank.length < 3) throw Error("Insufficient exercises in " + name);
}
assessments.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
for (const [name, ids] of Object.entries(original)) {
  const current = new Set(banks[name].map(q => q.id));
  if (ids.some(id => !current.has(id))) throw Error("Missing original practice ID in " + name);
}
mkdirSync(output, { recursive: true });
for (const [name, bank] of Object.entries({ ...banks, assessment: assessments })) {
  writeFileSync(join(output, name + ".json"), JSON.stringify(bank, null, 2) + "\n");
  console.log(name, bank.length);
}
