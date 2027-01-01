// Browser implementation of dataset.features and the shared PyTorch scorer.
// The training script inserts immutable weights here. No endpoint data is used.
((root) => {
  const layers = /* TRAINED_LAYERS */ [];
  function rankPass({ ball: [x, y], mates, rivals }) {
    const ds = mates.map(p => Math.hypot(p.x - x, p.y - y));
    const logits = mates.map(({x: a, y: b, keeper}, i) => {
      const dx = a-x, dy = b-y, d = Math.max(0.001, ds[i]);
      let lane = 16, mark = 16;
      for (const [u, v] of rivals) {
        const t = ((u-x)*dx + (v-y)*dy) / (d*d);
        if (t > 0.05 && t < 0.95)
          lane = Math.min(lane, Math.hypot(u-x-t*dx, v-y-t*dy));
        mark = Math.min(mark, Math.hypot(a-u, b-v));
      }
      const separation = Math.min(...mates.map((p,j) =>
        i === j ? Infinity : Math.hypot(a-p.x, b-p.y)));
      let values = [
        d/25, Math.log1p(d)/3, dx/d, Math.abs(dy)/d, dx/25, Math.abs(dy)/25,
        x/60-1, Math.abs(y-40)/40, a/60-1, Math.abs(b-40)/40,
        (Math.abs(y-40)-Math.abs(b-40))/25, Number(Boolean(keeper)),
        lane/8, Math.min(lane,3)/3, mark/8, Math.min(mark,4)/4,
        Math.min(separation,30)/15, ds.filter(r => r < d-0.001).length/mates.length,
        Math.min(...ds)/15, mates.length/10,
      ];
      layers.forEach(({w, b}, k) => {
        values = w.map((row, j) => {
          const z = row.reduce((v, weight, i) => v + weight*values[i], b[j]);
          return k === layers.length-1 || z >= 0 ? z : Math.expm1(z);
        });
      });
      return values[0];
    });
    const high = Math.max(...logits);
    const weights = logits.map(z => Math.exp(z-high));
    const total = weights.reduce((s, v) => s+v, 0);
    return weights.map(v => v/total);
  }
  root.rankPass = rankPass;
})(typeof window === "undefined" ? globalThis : window);
