// Pins what a visitor, a search engine and a printout get from the public pages. Plain node, no browser,
// so it runs in the merge gate (validate.yml). Added after the 23 Dec 2026 live site walk.
import fs from "node:fs";

const errors = [];
const read = (f) => fs.readFileSync(f, "utf8");
const index = read("index.html");
const standards = read("standards.html");
const notFound = read("404.html");
const app = read("app.js");
const DISCLAIMER = "Not legal, tax, accounting, or investment advice.";

// 1. Search and share basics on every indexed page, and an icon on every page (the site had none: /favicon.ico was a 404).
for (const [name, html] of [["index.html", index], ["standards.html", standards]]) {
  if (!/<meta name="description" content="[^"]{50,}"/.test(html)) errors.push(`${name}: no meta description of a usable length`);
  if (!/<link rel="canonical" href="https:\/\/venturedeals\.joinwestpeek\.com\//.test(html)) errors.push(`${name}: canonical is not the custom domain`);
}
for (const [name, html] of [["index.html", index], ["standards.html", standards], ["404.html", notFound]]) {
  if (!/<link rel="icon" href="\/assets\/wp-logo\.png"/.test(html)) errors.push(`${name}: no icon link`);
}
for (const p of ["og:title", "og:description", "og:url", "og:image"]) {
  if (!new RegExp(`<meta property="${p}" content="[^"]+"`).test(index)) errors.push(`index.html: no ${p}`);
}
if (!fs.existsSync("assets/wp-logo.png")) errors.push("assets/wp-logo.png is missing");

// 2. The decision-support disclaimer must be on the printed / PDF page, not only the screen footer (it is no-print).
const printed = index.match(/<p class="print-only[^"]*"[^>]*>([^<]*)<\/p>/g) || [];
if (!printed.some((p) => p.includes(DISCLAIMER))) errors.push("index.html: the printed page carries no decision-support disclaimer (print-only element)");
if (!index.includes(`<p>For scenario analysis and internal decision support. ${DISCLAIMER}</p>`)) errors.push("index.html: the screen footer disclaimer was changed or removed");

// 3. The CSV export carries the disclaimer, and text cells that start a spreadsheet formula are neutralised.
if (!/const EXPORT_DISCLAIMER = '[^']*Not legal, tax, accounting, or investment advice\.'/.test(app)) errors.push("app.js: EXPORT_DISCLAIMER missing or reworded");
if (!/\['Notice', EXPORT_DISCLAIMER\]/.test(app)) errors.push("app.js: the CSV export has no Notice row");
const m = app.match(/function csvSafe\(cell\) \{[\s\S]*?\n\}/);
if (!m) errors.push("app.js: csvSafe is missing");
else {
  const csvSafe = new Function(`${m[0]}; return csvSafe;`)();
  const cases = [
    ['=HYPERLINK("http://x","y")', `'=HYPERLINK("http://x","y")`],
    ["+1+1", "'+1+1"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["-cmd|' /C calc'!A0", "'-cmd|' /C calc'!A0"],
    ["\tcmd", "'\tcmd"],
    ["-5", "-5"],
    ["-$1,200.50", "-$1,200.50"],
    ["+12.5%", "+12.5%"],
    ["Fund A", "Fund A"],
    ["", ""],
    [null, ""],
    [undefined, ""],
    [0, "0"],
  ];
  for (const [input, want] of cases) {
    const got = csvSafe(input);
    if (got !== want) errors.push(`csvSafe(${JSON.stringify(input)}) = ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
}

// 5. Every number box has a name a screen reader can say (the allocation grid's 15 boxes had none, only a column header above).
{
  const inputs = [...index.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
  for (const tag of inputs) {
    const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
    if (!id || !/^alloc/.test(id)) continue;
    if (!/\baria-label="[^"]{5,}"/.test(tag)) errors.push(`#${id}: no aria-label (the grid header is not a name a screen reader reads)`);
  }
  if (inputs.filter((t) => /id="alloc/.test(t)).length < 15) errors.push("fewer than 15 allocation inputs found: the check would pass while seeing nothing");
}

if (errors.length) {
  console.error("site-walk check FAILED:\n- " + errors.join("\n- "));
  process.exit(1);
}
console.log("site-walk check passed");
