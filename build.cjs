// Compile the offline edition. Only distribute the source or rendered analysis.
const fs = require("fs");
process.chdir(__dirname);
require("./app/model.js");
const data = require("./app/matches.json");
const best = (s) => s.indexOf(Math.max(...s));
const dist = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
const summary = data.plays.map((p, i) => {
  let s = rankPass(p),
    ai = best(s),
    t = p.actual,
    ok = t === ai;
  let pts = p.mates.map((m) => [m.x, m.y]),
    d = pts.map((q) => dist(q, p.ball)),
    near = d.indexOf(Math.min(...d));
  let gap = Math.min(
    ...pts
      .concat([p.ball])
      .map((q, j) =>
        Math.min(
          ...[...pts, p.ball, ...p.rivals].map((z, k) =>
            k === j ? 1e3 : dist(q, z),
          ),
        ),
      ),
  );
  let [x, y] = p.ball,
    [a, b] = pts[ai];
  let changes = [];
  for (let j = 0; j < p.rivals.length; j++)
    for (let r of [0.55, 0.42, 0.64, 0.32, 0.74]) {
      let to = [x + (a - x) * r, y + (b - y) * r],
        from = p.rivals[j],
        move = dist(from, to);
      if (
        move < 3 ||
        move > 19 ||
        dist(to, p.ball) < 4 ||
        dist(to, pts[ai]) < 4 ||
        [...pts, ...p.rivals.filter((_, k) => k !== j)].some(
          (q) => dist(q, to) < 3.9,
        )
      )
        continue;
      let z = rankPass({
          ...p,
          rivals: p.rivals.map((u, k) => (j === k ? to : u)),
        }),
        v = best(z);
      if (ai !== v)
        changes.push({
          idx: j,
          to,
          from,
          after: v,
          drop: s[ai] - z[ai],
          score: s[ai] - z[ai] + z[v] - 0.012 * move,
        });
    }
  let change = changes.sort((a, b) => b.score - a.score)[0];
  return {
    i,
    id: p.id,
    opp: p.opponent,
    time: p.minute + ":" + p.second,
    name: p.passer,
    t,
    ai,
    ok,
    near,
    n: pts.length,
    gap,
    s: s[ai],
    actual: s[t],
    change,
  };
});
const pts = (k) =>
  (k.opp === "Portugal" ? 1 : 0) +
  0.19 * Math.min(6, k.gap) -
  0.15 * Math.abs(5 - k.n) +
  0.25 * (k.near !== k.ai);
const by = (f) => [...summary].sort((a, b) => f(b) - f(a));
let opens = by((k) => pts(k) + (k.change?.score || 0) + k.s).filter(
    (x) => x.ok && x.change && x.change.drop > 0.19,
  ),
  misses = by((k) => pts(k) + k.s).filter((x) => !x.ok);
const used = new Set(),
  take = (arr) => {
    let x = arr.find((k) => !used.has(k.id));
    used.add(x.id);
    return x;
  };
let list = [take(opens), take(misses)];
for (let n = 0; n < 3; n++)
  list.push(
    take(
      by(
        (k) =>
          pts(k) -
          (k.opp === "Portugal" ? 1.8 : 0) -
          Math.abs(0.5 - k.s) +
          0.2 * (k.n === 5),
      ),
    ),
  );
if (process.argv.includes("--list"))
  console.table(
    [...opens.slice(0, 6), ...misses.slice(0, 5)].map(
      ({ i, opp, time, name, t, ai, near, n, gap, s, change }) => ({
        i,
        opp,
        time,
        name,
        t,
        ai,
        near,
        n,
        gap: gap.toFixed(1),
        s: s.toFixed(2),
        drop: change?.drop.toFixed(2),
      }),
    ),
  );
// Keep the handpicked story stable if the source order changes.
const storyIds = [
  "fe34671e-24ac-44f9-af30-0facc157209f",
  "2a1afcdf-b6bb-4b96-a878-b558ccee444d",
  "bea155c7-cbc7-4e00-b127-6606c4451ebd",
  "80cf7df3-e6e9-4202-b168-597c68232d89",
  "441dbd33-1e2b-467a-932b-aecd2a8f437d",
];
const curated = storyIds.map((id) => summary.find((x) => x.id === id));
if (curated.every(Boolean)) list = curated;
if (process.argv[2] === "--choose")
  list = process.argv.slice(3).map((i) => summary[Number(i)]);
const featured = list.map((k) => k.id);
let story = { featured, move: list[0].change };
fs.writeFileSync("app/story.json", JSON.stringify(story, null, 2));
const read = (f) => fs.readFileSync("app/" + f, "utf8").trim();
let html = read("template.html")
  .replace(
    /<script src="(.*?)"><\/script>/g,
    (_, f) => "<script>" + read(f) + "</script>",
  )
  .replace(
    "/*DATA*/",
    () =>
      "const DATA=" +
      JSON.stringify(data).replaceAll("<", "\\u003c") +
      ",FEATURE=" +
      JSON.stringify(featured) +
      ",MOVE=" +
      JSON.stringify(story.move) +
      ";",
  )
  .replace(
    /(display.ttf|bold.ttf|normal.ttf|statsbomb.png)/g,
    (f) =>
      "data:" +
      (f.endsWith("png") ? "image/png" : "font/ttf") +
      ";base64," +
      fs.readFileSync("app/" + f).toString("base64"),
  )
  .replace(
    "</head>",
    "<!-- " +
      read("OFL-Barlow.txt") +
      "\n" +
      read("OFL-Condensed.txt") +
      " --></head>",
  );
fs.writeFileSync("Play NextPass.html", html);
console.log(
  list.map((k) => k.i),
  story.move,
);
