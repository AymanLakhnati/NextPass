"use strict";
const $ = (id) => document.getElementById(id),
  cv = $("field"),
  c = cv.getContext("2d");
const { plays, metrics: m } = DATA,
  deck = $("set");
let chosen = [],
  round,
  p,
  s,
  cam,
  base,
  mode,
  hot,
  drag,
  ghost,
  you,
  points,
  aiPoints,
  start,
  original;
const convert = (x) => (x * 100).toFixed(1) + "%";
const footer = () => {
  $("mine").textContent = points;
  $("theirs").textContent = aiPoints;
};
const act = (text, fn, prime = true) => {
  let b = document.createElement("button");
  b.className = prime ? "primary" : "";
  b.textContent = text;
  b.onclick = fn;
  $("controls").append(b);
  return b;
};
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (1 + i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function clearFrame(play) {
  const project = camera(play, cv.width, cv.height).xy;
  const reds = [play.ball, ...positions(play)].map(project),
    whites = play.rivals.map(project);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  return reds.every(
    (a, i) =>
      reds.every((b, j) => i === j || d(a, b) >= 45) &&
      whites.every((b) => d(a, b) >= 21),
  );
}
function init() {
  let pool = plays
    .filter((k) => deck.value === "all" || k.matchId == deck.value)
    .filter(clearFrame);
  chosen =
    deck.value === "demo"
      ? FEATURE.map((id) => plays.find((k) => k.id === id))
      : shuffle(pool).slice(0, 5);
  points = aiPoints = round = 0;
  footer();
  loadPlay();
}
function loadPlay() {
  p = structuredClone(chosen[round]);
  original = rankPass(p);
  s = original;
  hot = drag = you = -1;
  ghost = null;
  cam = camera(p, cv.width, cv.height);
  base = turf(p, cam, cv.width, cv.height);
  $("meta").textContent =
    "World Cup 2022   /   Play " + (round + 1) + " of " + chosen.length;
  $("fixture").textContent = "Morocco vs " + p.opponent;
  $("stamp").textContent = clock(p);
  update("pick");
}
function choose(i) {
  if (mode !== "pick" || !p.mates[i]) return;
  you = i;
  hot = -1;
  update("ai");
}
function reveal() {
  if (mode !== "ai") return;
  points += Number(you === p.actual);
  aiPoints += Number(best(s) === p.actual);
  footer();
  update("result");
}
function resetLab() {
  p.rivals = structuredClone(chosen[round].rivals);
  ghost = null;
  drag = -1;
  s = original;
  rankings();
}
function rankings() {
  const lab = mode === "lab",
    ai = best(s),
    a = best(original);
  if (lab) {
    $("title").textContent =
      ai === a ? "AI still picks " + label(a) : "AI switches to " + label(ai);
    $("notes").textContent =
      "Original pick " +
      label(a) +
      "   /   " +
      pc(original[a]) +
      " → " +
      pc(s[a]) +
      " now. Scores reflect a hypothetical position.";
  }
  let order = s.map((_, i) => i).sort((a, b) => s[b] - s[a]);
  if (mode === "result") order = [...new Set([ai, p.actual, you, ...order])];
  $("ranks").innerHTML = order
    .slice(0, 3)
    .map(
      (i) =>
        '<div class="rank ' +
        (mode === "result" && i === p.actual
          ? "result"
          : i === ai
            ? "light"
            : "") +
        '">' +
        label(i) +
        '<i><span style="width:' +
        pc(s[i]) +
        '"></span></i><b>' +
        pc(s[i]) +
        "</b><small>" +
        (mode === "result" && i === p.actual
          ? "Pass"
          : i === ai
            ? "AI"
            : i === you && !lab
              ? "You"
              : "") +
        "</small></div>",
    )
    .join("");
}
function update(next) {
  mode = next;
  start = performance.now();
  let ai = best(s),
    lab = mode === "lab";
  cv.style.touchAction = lab ? "none" : "manipulation";
  cv.style.cursor = "default";
  $("controls").replaceChildren();
  $("notes").textContent = "";
  $("ranks").replaceChildren();
  $("key").textContent =
    mode === "pick"
      ? "Hatching outside camera view"
      : mode === "result"
        ? "Gold shows the recorded pass"
        : "Mint shows the AI pick";
  if (mode === "pick") {
    $("tag").textContent = "Morocco attack →";
    $("title").textContent = "Who gets the pass?";
    $("hint").textContent =
      p.passer +
      " has the ball. Pick a red teammate before the AI shows its choice.";
    let row = document.createElement("div");
    row.className = "choices";
    p.mates.forEach((_, i) => {
      let b = act(label(i), () => choose(i), false);
      b.onmouseenter = () => (hot = i);
      b.onmouseleave = () => (hot = -1);
      row.append(b);
    });
    $("controls").append(row);
    $("notes").textContent = "Press a letter or tap the pitch.";
  } else if (mode === "ai") {
    $("tag").textContent = "Your pick  /  " + label(you);
    $("title").textContent = "AI picks " + label(ai);
    $("hint").textContent =
      you === ai
        ? "You agree. Did the pass go there?"
        : "Two different reads. Who got it right?";
    rankings();
    $("notes").textContent =
      "Top three model scores, normalized across visible teammates.";
    act("Reveal the pass  →", reveal).focus({ preventScroll: true });
  } else if (mode === "result") {
    $("tag").textContent =
      "You  " +
      label(you) +
      "    /    AI  " +
      label(ai) +
      "    /    Pass  " +
      label(p.actual);
    $("title").textContent =
      you === p.actual
        ? ai === p.actual
          ? "Both correct"
          : "You beat the AI"
        : ai === p.actual
          ? "Point to the AI"
          : "Both missed";
    $("hint").textContent = p.passer + " passed to " + p.receiver + ".";
    rankings();
    $("notes").textContent =
      label(p.actual) +
      " is the closest teammate to the recorded endpoint. The letter is an estimate.";
    let last = round === chosen.length - 1;
    act(last ? "See final score  →" : "Next play  →", () => {
      if (last) update("end");
      else {
        round++;
        loadPlay();
      }
    });
    act("Move a defender", () => update("lab"), false);
  } else if (lab) {
    $("tag").textContent = "What if?   /   Simulation";
    $("hint").textContent =
      "Drag a white opponent. The model reranks the passing options as you move.";
    rankings();
    act("Reset positions", resetLab, false);
    act("Back to the pass", () => {
      resetLab();
      update("result");
    });
  } else {
    $("tag").textContent = "Final score";
    $("title").textContent = "You " + points + "  /  AI " + aiPoints;
    $("hint").textContent =
      points > aiPoints
        ? "You read more passes correctly."
        : points === aiPoints
          ? "Level after " + chosen.length + " plays."
          : "The model takes this round.";
    $("notes").textContent = "Try five random plays from the held-out matches.";
    act("Play five more", () => {
      deck.value = "all";
      init();
    });
    act("View model report", () => $("about").showModal(), false);
  }
}
function render(t) {
  field(c, base, cam, p, s, {
    time: t / 1000,
    mode: mode === "end" ? "result" : mode,
    you,
    hot,
    drag,
    ghost,
    progress: mode === "lab" ? 1 : clamp(0, 1, (t - start) / 520),
  });
  requestAnimationFrame(render);
}
function at(e) {
  const r = cv.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * cv.width) / r.width,
    ((e.clientY - r.top) * cv.height) / r.height,
  ];
}
function hit(e) {
  let [x, y] = at(e),
    pts = mode === "pick" ? positions(p) : p.rivals;
  let ds = pts.map(cam.xy).map(([u, v]) => Math.hypot(u - x, v - y)),
    d = Math.min(...ds);
  return d <= Math.max(33, (18 * cv.width) / cv.clientWidth)
    ? ds.indexOf(d)
    : -1;
}
cv.onpointerdown = (e) => {
  if (mode === "pick") choose(hit(e));
  else if (mode === "lab") {
    drag = hit(e);
    if (drag < 0) return;
    cv.setPointerCapture(e.pointerId);
    ghost = { from: [...p.rivals[drag]], idx: drag };
  }
};
cv.onpointermove = (e) => {
  if (mode === "pick") {
    hot = hit(e);
    cv.style.cursor = hot < 0 ? "default" : "pointer";
  }
  if (mode === "lab") {
    cv.style.cursor = drag >= 0 ? "grabbing" : hit(e) >= 0 ? "grab" : "default";
    if (drag >= 0) {
      p.rivals[drag] = cam.inv(at(e));
      s = rankPass(p);
      rankings();
    }
  }
};
cv.onpointerleave = () => (hot = -1);
cv.onlostpointercapture =
  cv.onpointerup =
  cv.onpointercancel =
    () => (drag = -1);
document.addEventListener("keydown", (e) => {
  if (
    $("about").open ||
    (e.target === deck && e.key === " ") ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.repeat
  )
    return;
  if (mode === "pick" && /^[a-j]$/i.test(e.key))
    choose(e.key.toUpperCase().charCodeAt(0) - 65);
  if (e.key === " " && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    $("controls").querySelector(".primary")?.click();
  }
});
$("report").onclick = () => $("about").showModal();
$("close").onclick = () => $("about").close();
$("restart").onclick = deck.onchange = init;
for (let id of new Set(plays.map((x) => x.matchId))) {
  const k = plays.find((x) => x.matchId === id),
    twice = plays.some((x) => x.opponent === k.opponent && x.matchId !== id);
  deck.add(
    new Option(
      "vs " +
        k.opponent +
        (twice
          ? id ===
            Math.max(
              ...plays
                .filter((x) => x.opponent === k.opponent)
                .map((x) => x.matchId),
            )
            ? " (3rd place)"
            : " (group)"
          : ""),
      id,
    ),
  );
}
$("count").textContent =
  plays.length + " selected passes from " + m.testMatches + " Morocco matches";
$("method").innerHTML =
  "<p><strong>" +
  convert(m.top1) +
  " first choice</strong> vs " +
  convert(m.baseline) +
  " for choosing the nearest teammate to the passer. The target was in the top three " +
  convert(m.top3) +
  " of the time.</p>" +
  "<p>We trained a shared neural network on " +
  m.trainPasses.toLocaleString("en-US") +
  " passes from " +
  m.trainMatches +
  " other World Cup matches. It scores distance, angle, passing lanes and nearby players. Every prediction runs in your browser.</p>" +
  "<p><strong>Test set</strong>  /  " +
  m.testPasses +
  " selected Morocco completions across " +
  m.testMatches +
  " held-out matches. Each frame has at least four teammate options. Featured plays illustrate specific outcomes.</p>" +
  "<p>StatsBomb 360 gives positions at pass time. We infer the target from the nearest visible teammate within four coordinate units of the recorded endpoint, with at least two units of separation from the next closest distance. This favors short passes and players who move less.</p>" +
  "<p>Scores are relative model preferences. They do not measure pass quality or completion probability. Moving a defender tests the model only. The lines connect locations and do not trace the flight of the ball.</p>";
init();
document.fonts.ready.then(() => requestAnimationFrame(render));
