export const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

export interface ParsedCron {
  minute: number[];
  hour: number[];
  dayOfMonth: number[];
  month: number[];
  dayOfWeek: number[];
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const DOW_NAMES: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

const MONTH_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DOW_FULL = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];

const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function expandCron(expr: string): string {
  const trimmed = expr.trim();
  const expanded = MACROS[trimmed.toLowerCase()];
  return expanded ?? trimmed;
}

function resolveToken(
  token: string,
  fieldName: string,
  names: Record<string, number> | undefined,
): number {
  const lower = token.toLowerCase();
  if (names && lower in names) return names[lower];
  if (!/^-?\d+$/.test(token)) {
    throw new Error(`Invalid ${fieldName} value "${token}": not a number or known name`);
  }
  return Number(token);
}

function parseField(
  raw: string,
  fieldName: string,
  min: number,
  max: number,
  names?: Record<string, number>,
  normalizeSunday = false,
): number[] {
  const values = new Set<number>();
  const parts = raw.split(",");
  for (const part of parts) {
    if (part === "") {
      throw new Error(`Invalid ${fieldName} value "${raw}": empty list entry`);
    }
    const slash = part.split("/");
    if (slash.length > 2) {
      throw new Error(`Invalid ${fieldName} value "${part}": too many step separators`);
    }
    const base = slash[0];
    let step = 1;
    if (slash.length === 2) {
      if (!/^\d+$/.test(slash[1]) || Number(slash[1]) <= 0) {
        throw new Error(`Invalid ${fieldName} value "${part}": step must be a positive integer`);
      }
      step = Number(slash[1]);
    }
    let start: number;
    let end: number;
    if (base === "*") {
      start = min;
      end = max;
    } else if (base.includes("-")) {
      const rangeParts = base.split("-");
      // Handle negative numbers would produce extra parts; treat as invalid.
      if (rangeParts.length !== 2 || rangeParts[0] === "" || rangeParts[1] === "") {
        throw new Error(`Invalid ${fieldName} value "${part}": malformed range`);
      }
      start = resolveToken(rangeParts[0], fieldName, names);
      end = resolveToken(rangeParts[1], fieldName, names);
      if (start > end) {
        throw new Error(`Invalid ${fieldName} value "${part}": range start is greater than range end`);
      }
    } else {
      const single = resolveToken(base, fieldName, names);
      if (slash.length === 2) {
        start = single;
        end = max;
      } else {
        start = single;
        end = single;
      }
    }
    if (start < min || start > max) {
      throw new Error(`Invalid ${fieldName} value "${start}": out of range ${min}-${max}`);
    }
    if (end < min || end > max) {
      throw new Error(`Invalid ${fieldName} value "${end}": out of range ${min}-${max}`);
    }
    for (let v = start; v <= end; v += step) {
      let value = v;
      if (normalizeSunday && value === 7) value = 0;
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a - b);
}

export function parseCron(expr: string): ParsedCron {
  if (typeof expr !== "string" || expr.trim() === "") {
    throw new Error(`Invalid cron expression "${expr}": expression is empty`);
  }
  const expanded = expandCron(expr);
  const fields = expanded.trim().split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(
      `Invalid cron expression "${expr}": expected 5 fields (minute hour dayOfMonth month dayOfWeek), got ${fields.length}`,
    );
  }
  const [minuteRaw, hourRaw, domRaw, monthRaw, dowRaw] = fields;
  return {
    minute: parseField(minuteRaw, "minute", 0, 59),
    hour: parseField(hourRaw, "hour", 0, 23),
    dayOfMonth: parseField(domRaw, "dayOfMonth", 1, 31),
    month: parseField(monthRaw, "month", 1, 12, MONTH_NAMES),
    dayOfWeek: parseField(dowRaw, "dayOfWeek", 0, 7, DOW_NAMES, true),
  };
}

export function nextRuns(expr: string, from: Date, count: number): Date[] {
  const expanded = expandCron(expr);
  const parsed = parseCron(expr);
  const fields = expanded.trim().split(/\s+/);
  const domRestricted = fields[2] !== "*";
  const dowRestricted = fields[4] !== "*";

  const minuteSet = new Set(parsed.minute);
  const hourSet = new Set(parsed.hour);
  const domSet = new Set(parsed.dayOfMonth);
  const monthSet = new Set(parsed.month);
  const dowSet = new Set(parsed.dayOfWeek);

  const results: Date[] = [];
  const candidate = new Date(from.getTime());
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() + 1);

  const MAX_ITERATIONS = 4 * 366 * 24 * 60;
  let iterations = 0;
  while (results.length < count) {
    if (iterations > MAX_ITERATIONS) {
      throw new Error(
        `No run found for expression "${expr}" within 4 years after ${from.toISOString()}`,
      );
    }
    iterations++;
    const matchesDate = (() => {
      if (!monthSet.has(candidate.getMonth() + 1)) return false;
      const domMatch = domSet.has(candidate.getDate());
      const dowMatch = dowSet.has(candidate.getDay());
      if (domRestricted && dowRestricted) return domMatch || dowMatch;
      if (domRestricted) return domMatch;
      if (dowRestricted) return dowMatch;
      return true;
    })();
    if (
      matchesDate &&
      minuteSet.has(candidate.getMinutes()) &&
      hourSet.has(candidate.getHours())
    ) {
      results.push(new Date(candidate.getTime()));
    }
    candidate.setMinutes(candidate.getMinutes() + 1);
  }
  return results;
}

function formatList(values: number[]): string {
  if (values.length === 1) return String(values[0]);
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;
}

function isContiguous(values: number[]): boolean {
  for (let i = 1; i < values.length; i++) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return values.length > 1;
}

function isFullRange(values: number[], min: number, max: number): boolean {
  return values.length === max - min + 1 && values[0] === min && values[values.length - 1] === max;
}

export function explainCron(expr: string): string {
  const parsed = parseCron(expr);
  const segments: string[] = [];

  // Minute and hour combined into the opening segment.
  let minuteDesc: string;
  if (isFullRange(parsed.minute, 0, 59)) {
    minuteDesc = "Every minute";
  } else if (parsed.minute.length === 1) {
    minuteDesc = `At minute ${parsed.minute[0]}`;
  } else {
    minuteDesc = `At minutes ${formatList(parsed.minute)}`;
  }

  let hourDesc: string | null = null;
  if (isFullRange(parsed.hour, 0, 23)) {
    hourDesc = parsed.minute.length === 1 || !isFullRange(parsed.minute, 0, 59) ? "of every hour" : null;
    if (isFullRange(parsed.minute, 0, 59)) hourDesc = "of every hour";
  } else if (parsed.hour.length === 1) {
    hourDesc = `past hour ${parsed.hour[0]}`;
  } else if (isContiguous(parsed.hour)) {
    hourDesc = `past hours ${parsed.hour[0]} through ${parsed.hour[parsed.hour.length - 1]}`;
  } else {
    hourDesc = `past hours ${formatList(parsed.hour)}`;
  }

  segments.push(hourDesc ? `${minuteDesc} ${hourDesc}` : minuteDesc);

  const domFull = isFullRange(parsed.dayOfMonth, 1, 31);
  const dowFull = parsed.dayOfWeek.length === 7;

  if (!domFull) {
    if (parsed.dayOfMonth.length === 1) {
      segments.push(`on day ${parsed.dayOfMonth[0]} of the month`);
    } else if (isContiguous(parsed.dayOfMonth)) {
      segments.push(
        `on days ${parsed.dayOfMonth[0]} through ${parsed.dayOfMonth[parsed.dayOfMonth.length - 1]} of the month`,
      );
    } else {
      segments.push(`on days ${formatList(parsed.dayOfMonth)} of the month`);
    }
  }

  if (!isFullRange(parsed.month, 1, 12)) {
    if (parsed.month.length === 1) {
      segments.push(`in ${MONTH_FULL[parsed.month[0] - 1]}`);
    } else if (isContiguous(parsed.month)) {
      segments.push(
        `in ${MONTH_FULL[parsed.month[0] - 1]} through ${MONTH_FULL[parsed.month[parsed.month.length - 1] - 1]}`,
      );
    } else {
      const names = parsed.month.map((m) => MONTH_FULL[m - 1]);
      const joined =
        names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      segments.push(`in ${joined}`);
    }
  }

  if (!dowFull) {
    const dow = parsed.dayOfWeek;
    if (dow.length === 5 && dow.join(",") === "1,2,3,4,5") {
      segments.push("on weekdays (Mon-Fri)");
    } else if (dow.length === 2 && dow.join(",") === "0,6") {
      segments.push("on weekends");
    } else if (dow.length === 1) {
      segments.push(`on ${DOW_FULL[dow[0]]}`);
    } else if (isContiguous(dow)) {
      segments.push(`on ${DOW_FULL[dow[0]]} through ${DOW_FULL[dow[dow.length - 1]]}`);
    } else {
      segments.push(`on ${dow.map((d) => DOW_SHORT[d]).join(", ")}`);
    }
  }

  if (domFull && dowFull) {
    segments.push("every day");
  }

  const sentence = segments.join(", ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
}
