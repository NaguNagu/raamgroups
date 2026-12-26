// Turns what the browser heard into a value each kind of field can accept.
// Every parser returns null when unsure, so a wrong price, stock quantity or
// phone number is never filled in from a guess.
export type VoiceKind =
  | "text"
  | "search"
  | "number"
  | "phone"
  | "whatsapp"
  | "digits"
  | "code"
  | "prefix"
  | "email"
  | "date";

const units: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};
const teens: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const tens: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fourty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const scales: Record<string, number> = {
  thousand: 1000,
  lakh: 100000,
  lakhs: 100000,
  lac: 100000,
  crore: 10000000,
  crores: 10000000,
};
// Single spoken digits are often heard as these words.
const soundsLike: Record<string, string> = {
  to: "two",
  too: "two",
  for: "four",
  won: "one",
  ate: "eight",
  tree: "three",
};
const filler = new Set(
  "a an and only rupee rupees rs inr percent kg kgs kilo kilos kilogram kilograms metre metres meter meters piece pieces roll rolls set sets bundle bundles pair pairs packet packets box boxes".split(
    " ",
  ),
);

function wholeNumber(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let last = "";
  let smallestScale = Infinity;
  for (const word of words) {
    if (word === "hundred") {
      if (last && last !== "unit") return null;
      current = (last ? current : 1) * 100;
      last = "hundred";
      continue;
    }
    if (word in scales) {
      if (last === "scale" || scales[word] >= smallestScale) return null;
      smallestScale = scales[word];
      total += (last ? current : 1) * scales[word];
      current = 0;
      last = "scale";
      continue;
    }
    const numeral = /^\d+$/.test(word);
    const value = numeral
      ? Number(word)
      : (units[word] ?? teens[word] ?? tens[word]);
    if (value === undefined) return null;
    if (!last || last === "scale") current = value;
    else if (last === "tens" && word in units && value > 0) current += value;
    else if (last === "hundred" && value < 100) current += value;
    // "two forty" is the everyday way to say 240.
    else if (last === "unit" && word in tens && current > 0)
      current = current * 100 + value;
    else return null;
    last = word in tens ? "tens" : value < 10 ? "unit" : "number";
  }
  return last ? total + current : null;
}

export function spokenNumber(said: string): number | null {
  let text = said
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[₹%]/g, " ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/-(?=[a-z])/g, " ")
    .replace(/[.,!?]+(?=\s|$)/g, "")
    .trim();
  const money = /^(.+?)\s*(?:rupees?|rs)\s+(?:and\s+)?(.+?)\s+pais[ae]$/.exec(
    text,
  );
  if (money) {
    const rupees = spokenNumber(money[1]);
    const paise = spokenNumber(money[2]);
    return rupees === null || paise === null || paise < 0 || paise > 99
      ? null
      : Math.round(rupees * 100 + paise) / 100;
  }
  let sign = 1;
  if (/^(minus|negative)\s|^-\s*\d/.test(text)) {
    sign = -1;
    text = text.replace(/^(minus|negative|-)\s*/, "");
  }
  let words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1 && soundsLike[words[0]])
    words = [soundsLike[words[0]]];
  let extra = 0;
  const half = words.indexOf("half");
  const quarter = words.indexOf("quarter");
  const part = half >= 0 ? half : quarter;
  if (part >= 0) {
    extra = half >= 0 ? 0.5 : 0.25;
    if (words.slice(part + 1).some((w) => !filler.has(w))) return null;
    words = words.slice(0, part);
  }
  words = words.filter((w) => !filler.has(w));
  if (!words.length) return extra ? sign * extra : null;
  if (words.length === 1 && /^\d*\.?\d+$/.test(words[0]))
    return sign * (Number(words[0]) + extra);
  const point = words.indexOf("point");
  if (point >= 0) {
    if (extra) return null;
    const digits = spokenDigits(words.slice(point + 1).join(" "));
    const whole = point ? wholeNumber(words.slice(0, point)) : 0;
    return !digits || whole === null
      ? null
      : sign * Number(`${whole}.${digits}`);
  }
  // "2.5 lakh"
  if (words.length === 2 && /^\d+\.\d+$/.test(words[0]) && words[1] in scales)
    return sign * Number((Number(words[0]) * scales[words[1]]).toFixed(2));
  const whole = wholeNumber(words);
  return whole === null ? null : sign * (whole + extra);
}

export function spokenDigits(said: string): string | null {
  const words = said
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ");
  let out = "";
  let repeat = 1;
  let afterTens = false;
  for (const word of words) {
    if (word === "double" || word === "triple") {
      repeat = word === "double" ? 2 : 3;
      afterTens = false;
      continue;
    }
    if (word === "plus") continue;
    const plain = soundsLike[word] || word;
    let digits: string;
    if (/^\d+$/.test(plain)) digits = plain;
    else if (plain === "o" || plain === "oh") digits = "0";
    else if (plain in units) digits = String(units[plain]);
    else if (plain in teens) digits = String(teens[plain]);
    else if (plain in tens) digits = String(tens[plain]);
    else return null;
    if (repeat > 1 && digits.length > 1) {
      // "double 88851" repeats only the first digit.
      digits = digits[0].repeat(repeat) + digits.slice(1);
    } else digits = digits.repeat(repeat);
    if (afterTens && plain in units && plain !== "zero" && repeat === 1)
      out = out.slice(0, -1) + digits;
    else out += digits;
    afterTens = plain in tens;
    repeat = 1;
  }
  return out || null;
}

function spokenPhone(said: string): string | null {
  const digits = spokenDigits(said);
  if (!digits) return null;
  const local =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return local.length === 10 ? local : null;
}

function spokenCode(said: string, dashes: boolean): string | null {
  const words = said
    .toLowerCase()
    .replace(/-/g, " dash ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ");
  let out = "";
  let repeat = 1;
  for (const word of words) {
    if (word === "double" || word === "triple") {
      repeat = word === "double" ? 2 : 3;
      continue;
    }
    if (word === "dash" || word === "hyphen") {
      if (dashes) out += "-";
      continue;
    }
    const value = word in units ? String(units[word]) : word;
    out += value[0]?.repeat(repeat) + value.slice(1);
    repeat = 1;
  }
  return out.toUpperCase() || null;
}

function spokenEmail(said: string): string | null {
  const email = said
    .toLowerCase()
    .replace(/\s+at the rate( of)?\s+/g, "@")
    .replace(/\s+at\s+/g, "@")
    .replace(/\s*\bdot\b\s*/g, ".")
    .replace(/\s*\bunderscore\b\s*/g, "_")
    .replace(/\s*\b(dash|hyphen)\b\s*/g, "-")
    .replace(/\s+/g, "")
    .replace(/\.$/, "");
  return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email) ? email : null;
}

const months = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
// `today` is an ISO date in the shop's time zone.
export function spokenDate(said: string, today: string): string | null {
  const text = said
    .toLowerCase()
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/\b(of|the)\b/g, " ")
    .replace(/[,.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const shift = { yesterday: -1, today: 0, tomorrow: 1 }[text];
  if (shift !== undefined) {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + shift);
    return date.toISOString().slice(0, 10);
  }
  const month = (word: string) =>
    word.length < 3 ? 0 : months.findIndex((m) => m.startsWith(word)) + 1;
  let day = 0;
  let mon = 0;
  let year = Number(today.slice(0, 4));
  let m;
  if ((m = /^(\d{1,2})[ /-](\d{1,2})[ /-](\d{4})$/.exec(text)))
    [day, mon, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = /^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/.exec(text)))
    [day, mon, year] = [Number(m[1]), month(m[2]), Number(m[3] || year)];
  else if ((m = /^([a-z]+) (\d{1,2})(?: (\d{4}))?$/.exec(text)))
    [day, mon, year] = [Number(m[2]), month(m[1]), Number(m[3] || year)];
  else return null;
  const iso = `${year}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const optionAliases: Record<string, string> = {
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  kgs: "kg",
  meter: "metre",
  meters: "metre",
  notpaid: "unpaid",
};
export type Choice = { value: string; label: string };
export function spokenChoice(said: string, choices: Choice[]): Choice | null {
  const wanted = plain(said);
  if (!wanted) return null;
  const names = [
    wanted,
    optionAliases[wanted],
    wanted.replace(/e?s$/, ""),
    wanted.replace(/s$/, ""),
  ];
  for (const name of names) {
    const exact = name && choices.find((c) => plain(c.label) === name);
    if (exact) return exact;
  }
  const number = spokenNumber(said);
  if (number !== null)
    return choices.find((c) => c.label.trim() === String(number)) || null;
  if (wanted.length < 3 || /\b(not?|un)\b/i.test(said)) return null;
  const partial = choices.filter((c) => plain(c.label).includes(wanted));
  return partial.length === 1 ? partial[0] : null;
}

// Matches a spoken product to the stock list, for example
// "yellow PP rope minus one" to "Yellow Pp Rope -1".
export function spokenProduct(said: string, names: string[]): string | null {
  const words = said
    .toLowerCase()
    .replace(/\b(minus|dash|hyphen)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((w) => (w in units ? String(units[w]) : w));
  const wanted = words.join("");
  if (!wanted) return null;
  const exact = names.filter((n) => plain(n) === wanted);
  if (exact.length) return exact[0];
  if (words.length < 2) return null;
  const near = names.filter((n) => {
    const parts = n.toLowerCase().split(/[^a-z0-9]+/);
    return words.every((w) => parts.includes(w));
  });
  return near.length === 1 ? near[0] : null;
}

export function spokenValue(
  said: string,
  kind: VoiceKind,
  today: string,
): string | null {
  const text = said.trim().replace(/\s+/g, " ").replace(/\.$/, "");
  if (!text) return null;
  switch (kind) {
    case "number": {
      const number = spokenNumber(text);
      return number === null ? null : String(number);
    }
    case "digits":
      return spokenDigits(text);
    case "phone":
      return spokenPhone(text);
    case "whatsapp": {
      const phone = spokenPhone(text);
      return phone && `91${phone}`;
    }
    case "code":
      return spokenCode(text, false);
    case "prefix":
      return spokenCode(text, true);
    case "email":
      return spokenEmail(text);
    case "date":
      return spokenDate(text, today);
    case "search":
      return text;
    default:
      return text[0].toUpperCase() + text.slice(1);
  }
}

// Stock items for the billing dropdown. Fewer than two letters shows the whole
// list; after that every typed word must appear, best matches first.
export function matchingItems<T extends { name: string }>(
  items: T[],
  typed: string,
): T[] {
  const query = typed.trim().toLowerCase();
  if (query.length < 2)
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  const words = query.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const joined = words.join("");
  const rank = (item: T) => {
    const name = item.name.toLowerCase();
    if (name.startsWith(query)) return 0;
    const parts = name.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 1;
    if (words.every((w) => name.includes(w))) return 2;
    return joined && parts.join("").includes(joined) ? 3 : -1;
  };
  return items
    .map((item) => ({ item, rank: rank(item) }))
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name))
    .map((x) => x.item);
}
