// World coordinates are StatsBomb units (120 x 80). One camera for all stages of a play.
const mint = "#89f8c1",
  gold = "#ffd066",
  ivory = "#f6f7ee",
  red = "#f83951",
  dim = "#9ab1bc";
const clamp = (a, b, v) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, v) => a + (b - a) * v;
const label = (i) => String.fromCharCode(65 + i),
  best = (s) => s.indexOf(Math.max(...s));
const clock = (p) =>
  [p.minute, p.second].map((x) => String(x).padStart(2, "0")).join(":");
const positions = (p) => p.mates.map((m) => [m.x, m.y]);
const pc = (x) => Math.round(100 * x) + "%";
function camera(p, w, h, full = false) {
  // Never frame the camera around the outcome.
  let pts = full
    ? [
        [0, 0],
        [120, 80],
      ]
    : [...positions(p), ...p.rivals, p.ball];
  let xs = pts.map((k) => k[0]),
    ys = pts.map((k) => k[1]);
  let l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  const z = Math.min(
    (w - 100) / Math.max(45, r - l),
    (h - 100) / Math.max(32, b - t),
  );
  const x0 = clamp(Math.min(0, w - 120 * z) - 25, 25, (w - (l + r) * z) / 2);
  const y0 = clamp(Math.min(0, h - 80 * z) - 25, 25, (h - (t + b) * z) / 2);
  const X = clamp(42 - l * z, w - 42 - r * z, x0),
    Y = clamp(42 - t * z, h - 42 - b * z, y0);
  return {
    z,
    X,
    Y,
    xy: ([x, y]) => [X + x * z, Y + y * z],
    inv: ([x, y]) => [clamp(0, 120, (x - X) / z), clamp(0, 80, (y - Y) / z)],
  };
}
function circle(c, x, y, r, fill, stroke, width = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function print(
  c,
  s,
  x,
  y,
  size,
  color = ivory,
  font = "strongface",
  align = "left",
  max = 1400,
) {
  c.font = size + "px " + font;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(s, x, y, max);
}
function turf(p, cam, w, h) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d"),
    { X, Y, z } = cam;
  c.fillStyle = "#0b222b";
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(X, Y);
  c.scale(z, z);
  c.save();
  c.beginPath();
  c.rect(0, 0, 120, 80);
  c.clip();
  let g = c.createRadialGradient(...p.ball, 1, ...p.ball, 85);
  g.addColorStop(0, "#206657");
  g.addColorStop(1, "#0c3a39");
  c.fillStyle = g;
  c.fillRect(0, 0, 120, 80);
  c.fillStyle = "#e2ffef09";
  for (let x = 0; x < 120; x += 12) c.fillRect(x, 0, 6, 80);
  if (p.visible.length > 2) {
    c.beginPath();
    c.rect(0, 0, 120, 80);
    p.visible.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.clip("evenodd");
    c.fillStyle = "#02101c7a";
    c.fillRect(0, 0, 120, 80);
    c.strokeStyle = "#bdd4cf12";
    c.lineWidth = 1 / z;
    c.beginPath();
    for (let x = -80; x < 121; x += 11 / z) {
      c.moveTo(x, 80);
      c.lineTo(x + 80, 0);
    }
    c.stroke();
  }
  c.restore();
  c.strokeStyle = "#cff9e08a";
  c.lineWidth = 2 / z;
  c.strokeRect(0, 0, 120, 80);
  c.strokeRect(0, 0, 60, 80);
  circle(c, 60, 40, 10, null, c.strokeStyle, 2 / z);
  circle(c, 60, 40, 0.3, c.strokeStyle);
  for (let end = 0; end < 2; end++) {
    c.save();
    if (end) {
      c.translate(120, 0);
      c.scale(-1, 1);
    }
    c.strokeRect(0, 18, 18, 44);
    c.strokeRect(0, 30, 6, 20);
    c.strokeRect(-2, 36, 2, 8);
    circle(c, 12, 40, 0.3, c.strokeStyle);
    c.beginPath();
    c.arc(12, 40, 10, -0.9273, 0.9273);
    c.stroke();
    c.restore();
  }
  c.restore();
  // Seeded grass grain.
  let seed = 11991,
    im = c.getImageData(0, 0, w, h);
  for (let i = 0; i < im.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    let v = (seed / 4294967296 - 0.5) * 10;
    for (let k = 0; k < 3; k++) im.data[i + k] += v;
  }
  c.putImageData(im, 0, 0);
  return el;
}
function line(c, a, b, col, width, dash = [], u = 1) {
  let x = lerp(a[0], b[0], u),
    y = lerp(a[1], b[1], u);
  c.save();
  c.setLineDash(dash);
  c.lineWidth = width;
  c.lineCap = "round";
  c.strokeStyle = col;
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(x, y);
  c.stroke();
  c.restore();
  return [x, y];
}
function field(c, base, cam, p, s, opts = {}) {
  let {
    time = 0,
    mode = "pick",
    you = -1,
    hot = -1,
    drag = -1,
    progress = 1,
    ghost = null,
  } = opts;
  let { xy } = cam,
    ball = xy(p.ball),
    ps = positions(p).map(xy),
    ai = best(s),
    done = mode === "result",
    lab = mode === "lab";
  let showing = mode !== "pick",
    pulse = (time % 1.6) / 1.6;
  c.save();
  c.drawImage(base, 0, 0);
  c.beginPath();
  c.rect(0, 0, base.width, base.height);
  c.clip();
  if (lab && ghost) {
    circle(c, ...xy(ghost.from), 16, null, "#ffffff88", 2);
    line(c, xy(ghost.from), xy(p.rivals[ghost.idx]), "#ffffff88", 2, [4, 8]);
  }
  if (!showing && hot >= 0) line(c, ball, ps[hot], ivory, 3, [5, 9]);
  if (showing) {
    if (!done)
      ps.forEach((point, i) => {
        if (i !== ai) line(c, ball, point, "#c1fede72", 1 + s[i] * 12, [4, 9]);
      });
    if (!done || p.actual !== ai)
      line(c, ball, ps[ai], mint, 6, [12, 10], done ? 1 : progress);
    if (done) {
      c.save();
      c.shadowBlur = 16;
      c.shadowColor = gold;
      line(c, ball, xy(p.end), gold, 6, [], progress);
      c.restore();
    }
  }
  p.rivals.map(xy).forEach(([x, y], i) => {
    if (lab) {
      circle(c, x, y, 22, "#f9f9ff0c", drag === i ? gold : "#ffffff6a", 2);
    }
    circle(c, x, y + 4, 14, "#061b2899");
    circle(c, x, y, 14, "#f3f5ee", "#092535", 3);
    circle(c, x, y, 9, null, "#c6d3d2", 1.5);
  });
  ps.forEach(([x, y], i) => {
    let edge =
      done && p.actual === i
        ? gold
        : showing && i === ai
          ? mint
          : (!lab && i === you) || i === hot
            ? ivory
            : null;
    if (edge) {
      c.save();
      c.shadowColor = edge;
      c.shadowBlur = 14;
      circle(c, x, y, 30, "#081f28aa", edge, 4);
      c.restore();
    }
    circle(c, x, y + 4, 22, "#051e29bb");
    circle(c, x, y, 22, "#e82843", "#ff919c", 2);
    print(c, label(i), x, y - 1, 28, "white", "strongface", "center");
  });
  let [x, y] = ball;
  c.save();
  c.globalAlpha = 1 - pulse;
  circle(c, x, y, 25 + 24 * pulse, null, gold, 3);
  c.restore();
  circle(c, x, y, 23, "#bd1c39", gold, 4);
  let q = done
    ? [lerp(x, xy(p.end)[0], progress), lerp(y, xy(p.end)[1], progress)]
    : [x, y];
  if (done && progress > 0.8) circle(c, x, y, 8, gold);
  if (done && progress === 1) {
    if (Math.hypot(q[0] - ps[p.actual][0], q[1] - ps[p.actual][1]) > 20)
      circle(c, ...q, 6, gold);
    c.restore();
    return;
  }
  circle(c, ...q, 13, ivory, "#08131e", 2);
  circle(c, ...q, 5, "#10252c");
  for (let i = 0; i < 5; i++)
    circle(
      c,
      q[0] + Math.cos(i * 1.257) * 10,
      q[1] + Math.sin(i * 1.257) * 10,
      2.2,
      "#10252c",
    );
  c.restore();
}
