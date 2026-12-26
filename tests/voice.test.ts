import { test } from "node:test";
import assert from "node:assert/strict";
import {
  matchingItems,
  spokenChoice,
  spokenDate,
  spokenDigits,
  spokenNumber,
  spokenProduct,
  spokenValue,
} from "../lib/voice";
test("spoken numbers, prices and quantities", () => {
  const cases: [string, number | null][] = [
    ["240.50", 240.5],
    ["₹1,25,000", 125000],
    ["2.5 kg", 2.5],
    ["5kg", 5],
    ["to", 2],
    ["for", 4],
    ["two forty five", 245],
    ["two hundred and forty", 240],
    ["2 hundred", 200],
    ["one lakh twenty five thousand", 125000],
    ["2.5 lakh", 250000],
    ["two point five zero", 2.5],
    ["240 point 50", 240.5],
    ["two and a half kilos", 2.5],
    ["half", 0.5],
    ["240 rupees 50 paise", 240.5],
    ["two hundred rupees", 200],
    ["twenty-five", 25],
    ["minus 5", -5],
    ["zero", 0],
    ["240.", 240],
    ["five five", null],
    ["10 rope 20", null],
    ["500 grams", null],
    ["hello", null],
    ["", null],
  ];
  for (const [said, value] of cases)
    assert.equal(spokenNumber(said), value, said);
});
test("spoken phone numbers and codes", () => {
  const today = "2026-12-26";
  assert.equal(spokenDigits("nine eight four double eight"), "98488");
  assert.equal(spokenDigits("ninety eight 42"), "9842");
  const phone = (s: string) => spokenValue(s, "phone", today);
  assert.equal(phone("98428 88851"), "9842888851");
  assert.equal(phone("+91 98428 88851"), "9842888851");
  assert.equal(
    phone("nine eight four two triple eight eight five one"),
    "9842888851",
  );
  assert.equal(phone("98428"), null);
  assert.equal(spokenValue("98428 88851", "whatsapp", today), "919842888851");
  assert.equal(
    spokenValue("33 AAAAA 0000 a 1 Z 5", "code", today),
    "33AAAAA0000A1Z5",
  );
  assert.equal(spokenValue("SR dash two", "prefix", today), "SR-2");
  assert.equal(
    spokenValue("shop at the rate gmail dot com", "email", today),
    "shop@gmail.com",
  );
  assert.equal(spokenValue("hello", "email", today), null);
});
test("spoken dates use Indian day-first order", () => {
  const date = (s: string) => spokenDate(s, "2026-12-26");
  assert.equal(date("today"), "2026-12-26");
  assert.equal(date("Yesterday"), "2026-12-25");
  assert.equal(date("5th of January 2027"), "2027-01-05");
  assert.equal(date("December 3"), "2026-12-03");
  assert.equal(date("03/04/2026"), "2026-04-03");
  assert.equal(date("31 February"), null);
  assert.equal(date("next week"), null);
});
test("spoken choices never turn not paid into paid", () => {
  const list = (...labels: string[]) =>
    labels.map((label) => ({ label, value: label.toLowerCase() }));
  const status = list("Paid", "Unpaid");
  const pick = (s: string, c = status) => spokenChoice(s, c)?.label;
  assert.equal(pick("paid"), "Paid");
  assert.equal(pick("unpaid"), "Unpaid");
  assert.equal(pick("not paid"), "Unpaid");
  assert.equal(pick("not yet paid"), undefined);
  const units = list("kg", "metre", "piece", "box", "bundle");
  assert.equal(pick("kilogram", units), "kg");
  assert.equal(pick("pieces", units), "piece");
  assert.equal(pick("boxes", units), "box");
  assert.equal(pick("meters", units), "metre");
  assert.equal(pick("eighteen percent", list("0", "5", "18")), "18");
  assert.equal(pick("tamilnadu", list("Tamil Nadu", "Kerala")), "Tamil Nadu");
  assert.equal(pick("rope", list("Ropes", "Farm tools")), "Ropes");
});
test("spoken products match the stock list only when certain", () => {
  const names = ["Yellow Pp Rope -1", "Blue Pp Rope -1", "Aruva L Type"];
  assert.equal(spokenProduct("yellow PP rope minus one", names), names[0]);
  assert.equal(spokenProduct("yellow rope", names), names[0]);
  assert.equal(spokenProduct("pp rope", names), null);
  assert.equal(spokenProduct("new cotton rope", names), null);
});

test("item dropdown filters from two letters with best matches first", () => {
  const items = ["Blue Rope", "Rope Bag", "Aruva L Type", "Pp Rope -1"].map(
    (name) => ({ name }),
  );
  const names = (typed: string) =>
    matchingItems(items, typed).map((i) => i.name);
  assert.equal(names("").length, 4);
  assert.equal(names("r").length, 4);
  assert.deepEqual(names("ro"), ["Rope Bag", "Blue Rope", "Pp Rope -1"]);
  assert.deepEqual(names("rope blue"), ["Blue Rope"]);
  assert.deepEqual(names("pprope"), ["Pp Rope -1"]);
  assert.deepEqual(names("zz"), []);
});
