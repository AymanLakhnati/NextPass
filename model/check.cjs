// Verify score parity, permutation equivariance, held-out metrics and answer isolation.
const assert = require("node:assert/strict");
const { metrics, plays } = require("../app/matches.json");
require("../app/model.js");
const maxErr = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
const argmax = (xs) => xs.indexOf(Math.max(...xs));
let top1 = 0,
  top3 = 0,
  near = 0,
  err = 0,
  flips = 0;
const strict = { plays: 0, top1: 0, near: 0 };
assert.equal(plays.length, metrics.testPasses);
assert.equal(new Set(plays.map((p) => p.id)).size, plays.length);
assert.ok(metrics.trainIds.every((id) => !metrics.testIds.includes(id)));
for (const p of plays) {
  assert.equal(p.team, "Morocco");
  assert.ok(metrics.testIds.includes(p.matchId));
  const { ball, rivals } = p;
  const mates = p.mates.map(({ x, y, keeper }) => ({ x, y, keeper }));
  assert.ok(mates.length >= 4 && mates.length <= 10 && rivals.length > 0);
  for (const [x, y] of [
    ball,
    p.end,
    ...rivals,
    ...mates.map((m) => [m.x, m.y]),
  ])
    assert.ok(x >= 0 && x <= 120 && y >= 0 && y <= 80);
  const errors = mates.map((m) => Math.hypot(p.end[0] - m.x, p.end[1] - m.y));
  const sorted = errors.slice().sort((a, b) => a - b);
  assert.equal(errors[p.actual], sorted[0]);
  assert.ok(sorted[0] <= 4 && sorted[1] - sorted[0] >= 2);
  const scores = rankPass({ ball, mates, rivals });
  assert.ok(scores.every((s) => Number.isFinite(s) && s >= 0));
  assert.ok(Math.abs(scores.reduce((a, b) => a + b) - 1) < 1e-10);
  err = Math.max(
    err,
    maxErr(
      scores,
      p.mates.map((m) => m.score),
    ),
  );
  assert.deepEqual(
    scores,
    rankPass({ ...p, actual: -1, end: [0, 0], receiver: "" }),
  );
  const reverseScores = rankPass({
    ball,
    mates: mates.slice().reverse(),
    rivals,
  });
  assert.ok(maxErr(scores, reverseScores.reverse()) < 1e-10);
  const ranked = mates.map((m, i) => i).sort((i, j) => scores[j] - scores[i]);
  const closest = argmax(
    mates.map((m) => -Math.hypot(ball[0] - m.x, ball[1] - m.y)),
  );
  near += closest === p.actual;
  top1 += ranked[0] === p.actual;
  top3 += ranked.slice(0, 3).includes(p.actual);
  if (sorted[0] <= 2) {
    strict.plays++;
    strict.top1 += ranked[0] === p.actual;
    strict.near += closest === p.actual;
  }
  const leader = mates[ranked[0]];
  const changed = rankPass({
    ball,
    mates,
    rivals: [[leader.x, leader.y], ...rivals.slice(1)],
  });
  flips += argmax(changed) !== ranked[0];
}
assert.ok(err < 0.00001);
for (const [correct, key] of [
  [top1, "top1"],
  [top3, "top3"],
  [near, "baseline"],
])
  assert.ok(Math.abs(metrics[key] - correct / plays.length) < 0.000001);
assert.ok(flips > 0);
console.log({
  plays: plays.length,
  top1,
  top3,
  near,
  maxScoreError: err,
  flips,
  strict,
});
