import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const rulesPath = path.resolve(process.cwd(), "src/lib/collisionRules.ts");
const source = fs.readFileSync(rulesPath, "utf8");

// Transpile TypeScript directly in-memory so the test always runs against the exact production rules!
const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const mod = { exports: {} };
const sandbox = {
  module: mod,
  exports: mod.exports,
  require: (id) => {
    if (id === "@/types/footprint") return {};
    return require(id);
  },
  console,
  Math,
  Number,
  Object,
  Infinity,
};

vm.runInNewContext(transpiled, sandbox, { filename: "collisionRules.js" });

const { runFullCollisionAudit } = mod.exports;
const report = runFullCollisionAudit();

console.log("=================================================================");
console.log("  GROW ISLAND 3D COLLISION VOLUME HARD-RULE AUDIT");
console.log("=================================================================");
console.log(`  Total 3D geometric checks : ${report.totalChecks}`);
console.log(`  Violations detected       : ${report.violations.length}`);
console.log(`  Min positive clearance    : ${report.minSafeClearance.toFixed(3)} units`);

if (!report.passed) {
  console.log("\n❌ HARD-RULE VIOLATIONS FOUND (deduplicated by rule + pair):");
  const seen = new Set();
  for (const v of report.violations) {
    const key = `${v.rule}|${v.entityA.replace(/\(p=.*?\)/, "")}|${v.entityB}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(
      `  • [${v.rule}] ${v.entityA} <-> ${v.entityB} (clearance = ${v.clearance.toFixed(3)}u) — ${v.detail}`
    );
  }
  console.log("\nAudit FAILED. Fix all negative-clearance overlaps before shipping.\n");
  process.exit(1);
} else {
  console.log("\n✅ ALL HARD RULES PASSED — ZERO 3D COLLISIONS ACROSS ALL 6 ISLAND ARCHETYPES!\n");
  process.exit(0);
}
