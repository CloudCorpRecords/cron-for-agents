# cron-for-agents

**Cron expressions are write-only.** Someone hands you `*/15 9-17 * * 1-5` in a config file, a runbook, or an agent schedule, and you are left counting fields on your fingers. cron-for-agents explains any standard 5-field cron expression in plain English and computes the exact next run times, so agents and the humans who schedule them can verify a schedule before they trust it.

Zero dependencies. Macros like `@daily` and `@hourly` are supported, along with month and weekday names, lists, ranges, and steps.

```bash
npx -y @reneturcios/cron-for-agents explain "*/15 9-17 * * 1-5"
```

## Quickstart

```bash
# explain an expression in plain English
npx -y @reneturcios/cron-for-agents explain "*/15 9-17 * * 1-5"

# show the next 5 run times from now
npx -y @reneturcios/cron-for-agents next "0 9 * * *"

# check an expression is valid before you commit it
npx -y @reneturcios/cron-for-agents validate "30 9 * * 1-5"
```

## Subcommands

### explain

Prints one plain sentence describing the schedule. Macros are explained through their expansion.

```bash
npx -y @reneturcios/cron-for-agents explain "*/15 9-17 * * 1-5"
npx -y @reneturcios/cron-for-agents explain "30 9 * * 1-5" --json
```

Example output:

```
At minutes 0, 15, 30 and 45 past hours 9 through 17, on weekdays (Mon-Fri).
```

JSON output for agents:

```json
{
  "expression": "30 9 * * 1-5",
  "expanded": "30 9 * * 1-5",
  "explanation": "At minute 30 past hour 9, on weekdays (Mon-Fri)."
}
```

### next

Computes the next run times strictly after a starting point. Default count is 5 and the default starting point is now.

```bash
npx -y @reneturcios/cron-for-agents next "0 9 * * *" --count 3 --from 2026-12-07T10:00:00
npx -y @reneturcios/cron-for-agents next "@daily" --count 3 --json
```

Example output:

```
2026-12-08T09:00:00.000Z
2026-12-09T09:00:00.000Z
2026-12-10T09:00:00.000Z
```

Exact timestamps depend on the timezone of the machine running the command, because cron schedules are interpreted in local time. The JSON form returns the same times as an array of ISO strings.

### validate

Checks that an expression parses and that every field value is in range. Exit code 0 means valid, 1 means invalid with the failing field named on stderr, and 2 means a usage error.

```bash
npx -y @reneturcios/cron-for-agents validate "0 0 1 jan *"
# Valid: 0 0 1 jan *

npx -y @reneturcios/cron-for-agents validate "61 * * * *"
# Invalid minute value "61": out of range 0-59
```

## Supported syntax

- Fields: minute (0-59), hour (0-23), day of month (1-31), month (1-12 or jan-dec), day of week (0-7 or sun-sat, where both 0 and 7 mean Sunday).
- Wildcards (`*`), lists (`1,15,30`), ranges (`9-17`), and steps (`*/15`, `9-17/2`).
- Macros: `@yearly` and `@annually` (`0 0 1 1 *`), `@monthly` (`0 0 1 * *`), `@weekly` (`0 0 * * 0`), `@daily` and `@midnight` (`0 0 * * *`), `@hourly` (`0 * * * *`).

## A note on day of month and day of week

Standard cron uses OR semantics when both the day of month and the day of week fields are restricted. The expression `0 0 15 * 1` does not mean midnight on a Monday that is also the 15th. It fires at midnight on the 15th of every month and at midnight on every Monday. If only one of the two fields is restricted, only that field has to match. cron-for-agents follows this rule in `next`, and it is the most common source of surprise in hand-written schedules, so check it before you ship one.

## Why

Agents now write and edit schedules on behalf of humans: background jobs, watchdogs, reminders, and data pipelines. A single transposed field turns a weekday job into a weekend job or a monthly job into a daily one, and nothing notices until the wrong run happens. A plain English explanation plus a concrete list of next runs is the fastest review a human or another agent can do.

## Part of a suite

- [dep-replace](https://www.npmjs.com/package/@reneturcios/dep-replace) - scan your dependencies for known lighter replacements.
- [lockfile-explain](https://www.npmjs.com/package/@reneturcios/lockfile-explain) - what is actually inside your package-lock, in plain language.
- [env-doctor](https://www.npmjs.com/package/@reneturcios/env-doctor) - audit `.env` against `.env.example` and your code.

## License

MIT (c) Rene Turcios
