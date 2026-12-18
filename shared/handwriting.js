/* =========================================================
   線上書寫計分 window.Handwriting（2026-12-18 加；寫字第 3 版，規則見 docs/plans/writing-v3.md、docs/decisions/2026-12-18-writing-v3-records.md）
   只做計算、不碰畫面、不存任何東西。方法來自維護者的原型「筆畫計分測試」（claude.ai，2026-11-02），座標改成 0～512。
   標準答案是教育部的書寫軌跡（Strokes.track，shared/stroke-track.js），所以要先載入 strokes-api.js，並等 Strokes.loadTrack() 好了才能算。

   怎麼判斷（writing-v3.md 第 1 節）：
     1. 學生寫的字先依外框對齊到標準字（只縮放、平移，長寬比限制在 0.7～1.4），再用配得比較好的筆畫重新對齊一次。
        少寫了最外圍的一筆或一個部件時外框會變小，所以也試「假設少了某一筆、某一塊部件」的外框，挑寫對最多筆的那一種（2026-12-18 修）。
     2. 學生的每一筆配一筆最像的標準筆畫（越像越先配）；配不到的標準筆畫＝少寫，配不到的學生筆畫＝多寫。
     3. 配好的每一對比：位置（起點、終點離多遠）、筆形（扣掉位置後的形狀、每一小段的走向）、方向（起點到終點的角度）。
        太短的筆畫（點）不看方向和筆形的走向。
   判斷不出：寫成別的字、部件被換掉（只知道哪個部件沒寫對）。

   Handwriting.score(字, 學生的筆畫, 寬鬆度)：學生的筆畫＝[[[x,y],…],…]（0～512，和格子一樣大）；寬鬆度 "loose"／"mid"／"strict"（預設 mid）。
     這個字沒有軌跡資料回傳 null（writing-v3.md 3-3：程式不能判斷，等老師看）。回傳：
     correct      寫對了沒（1-1：筆形和位置都對、沒有少寫多寫；筆順、方向不算）
     pct          {total 綜合, stroke 筆畫, order 筆順, struct 結構}，0～100 的整數（第 3 節；多寫時分母用學生寫的筆數）
     hearts       愛心 0～5（4-2：每 20% 一顆，有寫就至少一顆，沒寫 0）
     errors       錯誤類型（1-2，可複選）：少寫一筆、多寫一筆、筆形不對、順序不對、方向相反、位置偏移、沒寫
     badParts     沒寫對的部件是部件表第一層的第幾塊（0 起算；這個字沒有第一層筆畫範圍時是 null）
     missing      少寫的是標準字的第幾筆（0 起算）；per：學生每一筆的結果 {j 配到第幾筆（-1＝多寫）, pos, shape, dir, order, ok}
     T            學生座標換到標準字座標的縮放和平移（畫對照圖用：x' = ax*x + bx）
   Handwriting.hearts(百分比)：換成愛心數；Handwriting.TOL：三級寬鬆度的門檻；Handwriting.TOL_NAME：寬、中、嚴
   ========================================================= */
window.Handwriting = (() => {
  /* 門檻都是「字的大小」的比例，方向和走向是角度（和原型一樣；要調整改這裡，記得寬鬆度改了以前的分數也會不同） */
  const TOL = {
    loose: {pos: .25, shape: .15, dir: 75, bend: 45},
    mid: {pos: .18, shape: .10, dir: 55, bend: 35},
    strict: {pos: .12, shape: .07, dir: 35, bend: 25},
  };
  const TOL_NAME = {loose: "寬", mid: "中", strict: "嚴"};
  const N = 16;   /* 每一筆重新取幾個點來比 */

  /* ---------- 幾何小工具（照原型） ---------- */
  function resample(pts, n = N){
    if(pts.length < 2) return Array(n).fill(pts[0]);
    const seg = []; let L = 0;
    for(let i = 1; i < pts.length; i++){ const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
    if(L === 0) return Array(n).fill(pts[0]);
    const out = []; let i = 0, acc = 0;
    for(let k = 0; k < n; k++){
      const t = L * k / (n - 1);
      while(i < seg.length - 1 && acc + seg[i] < t){ acc += seg[i]; i++; }
      const r = seg[i] ? (t - acc) / seg[i] : 0;
      out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r]);
    }
    return out;
  }
  const lenOf = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  const meanDist = (a, b) => a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length;
  const centroid = a => [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length];
  function bboxOf(pts){ const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
  /* 筆形：把一筆切成幾小段，比每一小段的走向（橫、豎、折、鉤的差別在這裡） */
  function segAngles(a){ const out = []; for(let i = 1; i < a.length; i++) out.push(Math.atan2(a[i][1] - a[i - 1][1], a[i][0] - a[i - 1][0]) * 180 / Math.PI); return out; }
  const bends = a => segAngles(resample(a, 7));
  function angDiff(x, y){ let s = 0; for(let i = 0; i < x.length; i++){ let d = Math.abs(x[i] - y[i]) % 360; if(d > 180) d = 360 - d; s += d; } return s / x.length; }
  const bendDiff = (a, b) => angDiff(bends(a), bends(b));
  const apply = (T, p) => [T.ax * p[0] + T.bx, T.ay * p[1] + T.by];
  function clampRatio(T){
    const m = Math.sqrt(Math.abs(T.ax * T.ay)) || 1, r = Math.min(1.4, Math.max(.7, T.ay / T.ax));
    return {ax: m / Math.sqrt(r), ay: m * Math.sqrt(r)};
  }
  /* 依外框對齊（還不知道每一筆配哪一筆時用）；太扁或太窄的字（例如「一」）外框至少當作 15 */
  function fitByBox(gb, pts){
    const sb = bboxOf(pts), sw = Math.max(sb[2] - sb[0], 15), sh = Math.max(sb[3] - sb[1], 15);
    const T = clampRatio({ax: Math.max(gb[2] - gb[0], 15) / sw, ay: Math.max(gb[3] - gb[1], 15) / sh});
    T.bx = (gb[0] + gb[2]) / 2 - T.ax * (sb[0] + sb[2]) / 2; T.by = (gb[1] + gb[3]) / 2 - T.ay * (sb[1] + sb[3]) / 2;
    return T;
  }
  /* 最小平方法：用配得好的點找最貼合的縮放和平移（一筆寫歪不會拖累整個字） */
  function fitByPairs(pairs){
    const fit1 = (xs, ys) => {
      const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
      let sxy = 0, sxx = 0; for(let i = 0; i < n; i++){ sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
      return {a: sxx > 1e-6 ? sxy / sxx : 1, mx, my};
    };
    const fx = fit1(pairs.map(p => p[0][0]), pairs.map(p => p[1][0])), fy = fit1(pairs.map(p => p[0][1]), pairs.map(p => p[1][1]));
    const T = clampRatio({ax: Math.max(fx.a, .05), ay: Math.max(fy.a, .05)});
    T.bx = fx.my - T.ax * fx.mx; T.by = fy.my - T.ay * fy.mx;
    return T;
  }

  /* 比一筆：位置、筆形、方向。dir："ok"、"turn"（偏了 dir～135 度，算筆形不對）、"reverse"（超過 135 度，倒著寫，算筆順的方向相反） */
  function compare(sPts, ePts, size, t){
    const s = resample(sPts), e = resample(ePts), z = N - 1;
    const pos = (Math.hypot(s[0][0] - e[0][0], s[0][1] - e[0][1]) + Math.hypot(s[z][0] - e[z][0], s[z][1] - e[z][1])) / 2 / size;
    const posRev = (Math.hypot(s[z][0] - e[0][0], s[z][1] - e[0][1]) + Math.hypot(s[0][0] - e[z][0], s[0][1] - e[z][1])) / 2 / size;
    const cs = centroid(s), ce = centroid(e);
    const shifted = s.map(p => [p[0] - cs[0] + ce[0], p[1] - cs[1] + ce[1]]);
    const shape = Math.min(meanDist(shifted, e), meanDist(shifted.slice().reverse(), e)) / size;
    const vs = [s[z][0] - s[0][0], s[z][1] - s[0][1]], ve = [e[z][0] - e[0][0], e[z][1] - e[0][1]];
    const short = lenOf(ePts) < .12 * size;   /* 點、短筆：方向和走向不檢查 */
    const ang = Math.acos(Math.max(-1, Math.min(1, (vs[0] * ve[0] + vs[1] * ve[1]) / ((Math.hypot(...vs) * Math.hypot(...ve)) || 1)))) * 180 / Math.PI;
    const fwd = pos <= posRev, bend = short ? 0 : (fwd ? bendDiff(s, e) : bendDiff(s.slice().reverse(), e));
    const dir = short || ang < t.dir ? "ok" : ang > 135 ? "reverse" : "turn";
    return {pos: Math.min(pos, posRev) < t.pos, shape: shape < t.shape && bend < t.bend && dir !== "turn", dir};
  }

  /* 最長遞增子序列：照學生寫的順序，配到的標準筆畫編號有多少筆是「前後順序對的」（少寫一筆不會讓後面每一筆都算順序錯） */
  function inOrder(js){
    const n = js.length, len = Array(n).fill(1), prev = Array(n).fill(-1);
    for(let i = 0; i < n; i++) for(let k = 0; k < i; k++) if(js[k] < js[i] && len[k] + 1 > len[i]){ len[i] = len[k] + 1; prev[i] = k; }
    const keep = new Set(); let i = len.indexOf(Math.max(0, ...len));
    while(i >= 0){ keep.add(i); i = prev[i]; }
    return keep;
  }

  const hearts = p => p <= 0 ? 1 : Math.min(5, Math.ceil(p / 20));

  function score(c, strokes, tol = "mid"){
    const std = typeof Strokes !== "undefined" && Strokes.track(c);
    if(!std) return null;
    const t = TOL[tol] || TOL.mid, n = std.length;
    strokes = (strokes || []).filter(s => s && s.length);
    const m = strokes.length;
    if(!m) return {c, tol, n, m, correct: false, pct: {total: 0, stroke: 0, order: 0, struct: 0}, hearts: 0, errors: ["沒寫"], badParts: null, missing: [...Array(n).keys()], per: [], T: null};
    const gb = bboxOf(std.flat()), size = Math.max(gb[2] - gb[0], gb[3] - gb[1]);
    const stdR = std.map(e => resample(e)), stdB = stdR.map(bends), stdShort = std.map(e => lenOf(e) < .12 * size);   /* 先算好，每種對齊都用 */
    /* 對齊一次：從外框 box 開始，配對、用配得好的筆畫重新對齊、再配對一次 */
    function align(box){
      let T = fitByBox(box, strokes.flat()), match = null, costs = null;
      for(let round = 0; round < 2; round++){
        /* 每一筆找最像的標準筆畫，成本最小的先配；寫的順序和標準順序差越多成本加一點點，兩筆很像時優先照順序配 */
        const S = strokes.map(s => resample(s.map(p => apply(T, p))));
        costs = [];
        for(let i = 0; i < m; i++){
          const a = S[i], ar = a.slice().reverse(), ab = bends(a), arb = bends(ar);
          for(let j = 0; j < n; j++){
            const b = stdR[j], dist = Math.min(meanDist(a, b), meanDist(ar, b)) / size;
            const bd = stdShort[j] ? 0 : Math.min(angDiff(ab, stdB[j]), angDiff(arb, stdB[j])) / 180;
            costs.push({i, j, g: dist + .5 * bd, c: dist + .5 * bd + .02 * Math.abs(i - j)});   /* g：只看形狀和位置像不像（比較幾種對齊時用） */
          }
        }
        costs.sort((x, y) => x.c - y.c);
        const usedI = new Set(), usedJ = new Set(); match = new Array(m).fill(-1);
        for(const k of costs){ if(usedI.has(k.i) || usedJ.has(k.j)) continue; match[k.i] = k.j; usedI.add(k.i); usedJ.add(k.j); }
        /* 用配得好的筆畫重新對齊一次；變動太大就不採用 */
        if(round === 0){
          const good = new Set(costs.filter(k => match[k.i] === k.j && k.c < .12).map(k => k.i)), pairs = [];
          for(let i = 0; i < m; i++) if(good.has(i)){
            const a = resample(strokes[i]), b = stdR[match[i]], aT = a.map(p => apply(T, p));
            const bb = meanDist(aT, b) <= meanDist(aT.slice().reverse(), b) ? b : b.slice().reverse();
            a.forEach((p, k) => pairs.push([p, bb[k]]));
          }
          if(good.size >= Math.max(3, n / 2)){
            const T1 = fitByPairs(pairs), mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
            const inv = (X, p) => [(p[0] - X.bx) / X.ax, (p[1] - X.by) / X.ay];
            const c0 = apply(T1, inv(T, mid));
            if(Math.abs(T1.ax / T.ax - 1) < .2 && Math.abs(T1.ay / T.ay - 1) < .2 && Math.hypot(c0[0] - mid[0], c0[1] - mid[1]) < .1 * size) T = T1;
          }
        }
      }
      const S = strokes.map(s => s.map(p => apply(T, p)));
      const per = S.map((s, i) => match[i] >= 0 ? Object.assign({j: match[i]}, compare(s, std[match[i]], size, t)) : {j: -1, pos: false, shape: false, dir: "ok"});
      const cost = costs.filter(k => match[k.i] === k.j).reduce((x, k) => x + k.g, 0);
      return {T, per, ok: per.filter(r => r.pos && r.shape).length, cost};
    }
    /* 對齊從哪個外框開始（2026-12-18 修）：學生少寫了最外圍的一筆（例如「主」上面的點）或一整個部件，
       字的外框會變小，拿整個字的外框對齊會把字拉歪，寫對的筆被判錯、少寫的那一筆反而被別的筆補上。
       所以除了整個字的外框，也試「假設少了第 j 筆」「假設少了第一層第 k 塊部件」的外框（外框一樣的只試一次），
       挑寫對（筆形和位置都對）最多筆的；一樣多就挑形狀和位置最像的（不算寫的順序，不然少了一整塊部件時，
       例如「顛」只寫「頁」，會被當成寫在左邊的「真」），再一樣就用整個字的外框 */
    const boxes = [gb], seen = new Set([gb.map(Math.round).join()]);
    const tryBox = js => { const rest = std.filter((_, j) => !js.has(j)); if(!rest.length) return;
      const b = bboxOf(rest.flat()), key = b.map(Math.round).join(); if(!seen.has(key)){ seen.add(key); boxes.push(b); } };
    if(n > 1) for(let j = 0; j < n; j++) tryBox(new Set([j]));
    for(const g of (typeof Strokes.ranges === "function" && Strokes.ranges(c, 1)) || []) tryBox(new Set(g));
    let best = null;
    for(const box of boxes){
      const a = align(box);
      if(!best || a.ok > best.ok || (a.ok === best.ok && a.cost < best.cost - 1e-9)) best = a;
    }
    const {T, per} = best;
    const matchedIdx = per.map((r, i) => r.j >= 0 ? i : -1).filter(i => i >= 0);
    const keep = inOrder(matchedIdx.map(i => per[i].j)), okOrder = new Set(matchedIdx.filter((_, k) => keep.has(k)));
    per.forEach((r, i) => { r.order = r.j >= 0 && okOrder.has(i) && r.dir !== "reverse"; r.ok = r.j >= 0 && r.pos && r.shape; });
    const used = new Set(per.map(r => r.j)), missing = [...Array(n).keys()].filter(j => !used.has(j));
    const D = Math.max(n, m), cnt = f => per.filter(r => r.j >= 0 && f(r)).length, pc = k => Math.round(100 * k / D);
    const pct = {total: pc(cnt(r => r.ok)), stroke: pc(cnt(r => r.shape)), order: pc(cnt(r => r.order)), struct: pc(cnt(r => r.pos))};
    const errors = [];
    if(missing.length) errors.push("少寫一筆");
    if(m > n) errors.push("多寫一筆");
    if(per.some(r => r.j >= 0 && !r.shape)) errors.push("筆形不對");
    if(matchedIdx.some((i, k) => !keep.has(k))) errors.push("順序不對");
    if(per.some(r => r.dir === "reverse")) errors.push("方向相反");
    if(per.some(r => r.j >= 0 && !r.pos)) errors.push("位置偏移");
    /* 沒寫對的部件：這一塊有少寫的筆，或配到的學生筆畫筆形、位置不對 */
    const rg = Strokes.ranges(c, 1), okJ = new Set(per.filter(r => r.ok).map(r => r.j));
    const badParts = rg ? rg.map((g, k) => g.every(j => okJ.has(j)) ? -1 : k).filter(k => k >= 0) : null;
    const correct = m === n && !missing.length && per.every(r => r.ok);
    return {c, tol, n, m, correct, pct, hearts: hearts(pct.total), errors, badParts, missing, per, T};
  }

  return {score, hearts, TOL, TOL_NAME};
})();
