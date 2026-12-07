#!/usr/bin/env node
import { expandCron, explainCron, nextRuns, parseCron } from "./core.js";

const VERSION = "1.0.0";

function usage(): string {
  return [
    `cron-for-agents ${VERSION}`,
    "",
    "Explain cron expressions in plain English and compute the next run times.",
    "",
    "Usage:",
    '  cron-for-agents explain "<expr>" [--json]',
    '  cron-for-agents next "<expr>" [--count n] [--from <ISO date>] [--json]',
    '  cron-for-agents validate "<expr>" [--json]',
    "",
    "Options:",
    "  --json     Print the result as JSON (for agents and CI).",
    "  --count    Number of next runs to compute (default 5, next only).",
    "  --from     ISO date to compute next runs from (default now, next only).",
    "  --version  Print the version.",
    "  --help     Print this help.",
    "",
    "Exit codes: 0 = success, 1 = invalid cron expression, 2 = usage error.",
  ].join("\n");
}

function main(argv: string[]): number {
  const args = argv.slice(2);
  if (args.includes("--version") || args.includes("-v")) {
    console.log(VERSION);
    return 0;
  }
  if (args.includes("--help") || args.includes("-h")) {
    console.log(usage());
    return 0;
  }
  const json = args.includes("--json");
  const filtered = args.filter((a) => a !== "--json");
  if (filtered.length === 0) {
    console.error(usage());
    return 2;
  }
  const [command, expr, ...rest] = filtered;
  if (command !== "explain" && command !== "next" && command !== "validate") {
    console.error(usage());
    return 2;
  }
  if (!expr) {
    console.error(usage());
    return 2;
  }

  if (command === "explain" || command === "validate") {
    if (rest.length > 0) {
      console.error(usage());
      return 2;
    }
    try {
      parseCron(expr);
    } catch (err) {
      console.error((err as Error).message);
      return 1;
    }
    const expanded = expandCron(expr);
    if (command === "validate") {
      if (json) {
        console.log(JSON.stringify({ expression: expr, expanded, valid: true }, null, 2));
      } else {
        console.log(`Valid: ${expanded}`);
      }
      return 0;
    }
    const explanation = explainCron(expr);
    if (json) {
      console.log(JSON.stringify({ expression: expr, expanded, explanation }, null, 2));
    } else {
      console.log(explanation);
    }
    return 0;
  }

  // next
  let count = 5;
  let from = new Date();
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--count") {
      const value = rest[i + 1];
      if (value === undefined) {
        console.error(usage());
        return 2;
      }
      count = Number(value);
      i++;
    } else if (arg.startsWith("--count=")) {
      count = Number(arg.slice("--count=".length));
    } else if (arg === "--from") {
      const value = rest[i + 1];
      if (value === undefined) {
        console.error(usage());
        return 2;
      }
      from = new Date(value);
      i++;
    } else if (arg.startsWith("--from=")) {
      from = new Date(arg.slice("--from=".length));
    } else {
      console.error(usage());
      return 2;
    }
  }
  if (!Number.isInteger(count) || count <= 0) {
    console.error(`invalid --count value: must be a positive integer`);
    return 2;
  }
  if (Number.isNaN(from.getTime())) {
    console.error(`invalid --from value: must be a valid ISO date`);
    return 2;
  }
  let runs: Date[];
  try {
    runs = nextRuns(expr, from, count);
  } catch (err) {
    console.error((err as Error).message);
    return 1;
  }
  const iso = runs.map((d) => d.toISOString());
  if (json) {
    console.log(JSON.stringify(iso, null, 2));
  } else {
    for (const s of iso) console.log(s);
  }
  return 0;
}

process.exit(main(process.argv));
