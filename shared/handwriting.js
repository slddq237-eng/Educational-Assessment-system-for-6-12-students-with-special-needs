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
     4. 結尾往左上收的一段（2026-12-23）：收筆（日、目、白的橫折）有沒有寫都算對；鉤（月、刀、小、可）沒勾算筆形不對。見下面 HOOK 那一段。
   判斷不出：寫成別的字、部件被換掉（只知道哪個部件沒寫對）。

   Handwriting.score(字, 學生的筆畫, 寬鬆度)：學生的筆畫＝[[[x,y],…],…]（0～512，和格子一樣大）；寬鬆度 "loose"／"mid"／"strict"（預設 mid）。
     這個字沒有軌跡資料回傳 null（writing-v3.md 3-3：程式不能判斷，等老師看）。回傳：
     correct      寫對了沒（1-1：筆形和位置都對、沒有少寫多寫；筆順、方向不算）
     pct          {total 綜合, stroke 筆畫, order 筆順, struct 結構}，0～100 的整數（第 3 節；多寫時分母用學生寫的筆數）
     hearts       愛心 0～5（4-2：每 20% 一顆，有寫就至少一顆，沒寫 0）
     errors       錯誤類型（1-2，可複選）：少寫一筆、多寫一筆、筆形不對、順序不對、方向相反、位置偏移、沒寫
     badParts     沒寫對的部件是部件表第一層的第幾塊（0 起算；這個字沒有第一層筆畫範圍時是 null）
     missing      少寫的是標準字的第幾筆（0 起算）；per：學生每一筆的結果 {j 配到第幾筆（-1＝多寫）, pos, shape, dir, order, ok, hook（false＝筆形對但少了鉤）}
     T            學生座標換到標準字座標的縮放和平移（畫對照圖用：x' = ax*x + bx）
   Handwriting.hearts(百分比)：換成愛心數；Handwriting.TOL：三級寬鬆度的門檻；Handwriting.TOL_NAME：寬、中、嚴
   Handwriting.check(字, 第k筆, 學生這一筆, 前面寫對的筆, 寬鬆度, {fixed})：寫一筆就檢查（2026-12-21，描寫練習、筆順練習用）。
     學生這一筆＝[[x,y],…]；前面寫對的筆＝[{k 標準第幾筆, pts 學生寫的點}]；fixed：描寫時字就畫在格子裡，不移動對齊。
     回傳 {ok 這一筆是不是寫對了第 k 筆（位置、筆形、方向都要對）, error 順序不對／方向相反／筆形不對／位置偏移, wrote 順序不對時寫成第幾筆（0 起算，-1＝不像任何一筆）}；沒有軌跡回傳 null。
     對齊：描寫不移動；筆順練習的第一筆用格子本身（長度先縮放成和標準一樣，位置放寬），之後用前面寫對的筆算縮放和平移。
   Handwriting.frame(字, 第k筆, 前面寫對的筆)：筆順練習的提示要畫在哪裡（2026-12-21）。回傳學生座標換到標準字座標的 T（和 score 的 T 一樣），
     提示用反過來的換法畫，就會跟著學生的字的大小、位置，同一塊部件寫對 2 筆以上時跟著這塊部件；還沒有寫對的筆時回傳 null（畫在標準位置）。
   Handwriting.cover(字, 學生的筆畫, 寬鬆度)：字形吻合（2026-12-18；試寫頁給老師比較，2026-12-30 起線上書寫沒選「看筆畫和筆順」時，學生看到的對錯和愛心用這個），不影響 score 的寫對和紀錄。
     不管寫了幾筆、先寫哪一筆，對齊後看每一筆標準筆畫有幾成被學生的筆跡蓋到、學生的筆跡有幾成離標準字太遠（多出來的）；
     兩筆一筆寫完（連筆）也算寫到。看不出筆順、方向，也分不出差一點點的形近字（例如末和未、己和已）。
     回傳 {pct 字形吻合度 0～100, correct 每一筆都蓋到八成以上而且多出來的不到一成, per 每一筆蓋到幾成 0～1, missing 沒蓋到八成的是第幾筆（0 起算）, extra 多出來的比例 0～1, T 對齊（同 score 的 T）}；沒有軌跡回傳 null
   Handwriting.unjoin(字, 學生的筆畫, 寬鬆度)：連筆切開再比（2026-12-30，線上書寫沒選「看筆畫和筆順」時和 cover 一起用）。
     寫的筆數比標準少時，把沒寫對的筆在轉折的地方切開，再用 score 比；字寫得抖、cover 對不上時，這個比較認得出來。回傳和 score 一樣（用切開後的筆算），不影響 score 本身和紀錄。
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

  /* ---------- 結尾往左上收的那一段：收筆和鉤（2026-12-23 維護者決定；分析見 docs/design/writing-hooks.md） ----------
     教育部軌跡有 1427 筆結尾往左上收一段（往下寫了至少 40 以後，往上、不往右的那幾個點，長度至少 15；座標 0～512）。
     看標準字外形上這一段的後半有沒有被同一個字的別的筆蓋住：蓋住＝收筆（日、目、白、四的橫折，毛筆的收筆，不用勾），
     沒蓋住＝鉤（月、刀、小、可、寸，要勾）。收筆：有沒有寫都算對（和拿掉這一段的軌跡比，兩種取比較像的）。
     鉤：學生那一筆寫到最下面以後要往回勾，夠長、方向接近標準的鉤（HOOK，寬、中、嚴都檢查），沒勾算「筆形不對」（不加錯誤類型，不改作答紀錄格式）。
     只改比對方式、不改教育部的資料（授權只同意軌跡比對，docs/materials/stroke-data.md）。
     判斷蓋住要用筆畫外形（Strokes.each）和瀏覽器的 canvas；外形還沒下載時先不分類（照原本的比法，下次再試）。 */
  const HOOK = {loose: {len: .25, ang: 80}, mid: {len: .35, ang: 70}, strict: {len: .45, ang: 60}};   /* 學生的鉤至少有標準鉤的幾成長、方向差幾度以內（試驗值，學校實測後再調） */
  const TAIL_END = {固: [1], 圈: [1], 國: [1], 廂: [8], 奮: [12], 蕾: [13], 黯: [18], 碑: [7]};   /* 沒被蓋住、其實是收筆的橫折（大口框、目、田、日；第幾筆 0 起算） */
  const tailCache = new Map();
  let tailCtx = null;
  function tailStart(p){
    if(p.length < 3) return -1;
    let m = p.length - 1;
    while(m > 0 && p[m][1] < p[m - 1][1] && p[m][0] <= p[m - 1][0] + 3) m--;
    if(m === p.length - 1 || m < 1 || p[m][1] - p[Math.max(0, m - 2)][1] < 40 || lenOf(p.slice(m)) < 15) return -1;
    return m;
  }
  /* 每一筆：null（沒有往左上收的一段）、{end, cut 拿掉收筆的軌跡}、{hook, h 標準的鉤（轉彎處到筆尾）} */
  function tails(c, std){
    if(tailCache.has(c)) return tailCache.get(c);
    const outl = typeof Strokes.each === "function" && Strokes.each(c);
    if(!outl || outl.length !== std.length || typeof document === "undefined" || typeof Path2D === "undefined") return std.map(() => null);
    if(!tailCtx) tailCtx = document.createElement("canvas").getContext("2d");
    const paths = outl.map(d => new Path2D(d));
    const out = std.map((p, j) => {
      const m = tailStart(p); if(m < 0) return null;
      const tail = p.slice(m), pts = [];
      for(let i = 1; i < tail.length; i++) for(let k = 1; k <= 4; k++) pts.push([tail[i - 1][0] + (tail[i][0] - tail[i - 1][0]) * k / 4, tail[i - 1][1] + (tail[i][1] - tail[i - 1][1]) * k / 4]);
      const far = pts.slice(Math.floor(pts.length / 2));
      const cov = far.filter(([x, y]) => paths.some((P, i) => i !== j && tailCtx.isPointInPath(P, x, y))).length / far.length;
      if(cov >= .5 || (TAIL_END[c] || []).includes(j)) return {end: true, cut: p.slice(0, m + 1)};
      return {hook: true, h: [p[p.length - 1][0] - p[m][0], p[p.length - 1][1] - p[m][1]]};
    });
    tailCache.set(c, out);
    return out;
  }
  /* 學生這一筆有沒有勾：照標準的方向擺好（倒著寫的反過來），最後 4 成重新取 17 個點，從筆尾往回找「往鉤的方向走」（和標準的鉤差 60 度以內）的那一段，
     就是學生的鉤；要夠長、整段方向接近標準的鉤。用最下面的點當轉彎處會出錯（例如「危」最後一筆往右再往上勾，2026-12-23 試算） */
  function hookOk(s, p, tl, tol){
    const H = HOOK[tol] || HOOK.mid, e = p[0], z = s.length - 1, lh = Math.hypot(...tl.h);
    if(Math.hypot(s[0][0] - e[0], s[0][1] - e[1]) > Math.hypot(s[z][0] - e[0], s[z][1] - e[1])) s = s.slice().reverse();
    const L = lenOf(s); let acc = 0, i0 = 0;
    for(let i = z; i > 0; i--){ acc += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if(acc >= .4 * L){ i0 = i - 1; break; } }
    const a = resample(s.slice(i0), 17), along = (x, y) => (x[0] * y[0] + x[1] * y[1]) / ((Math.hypot(...x) * Math.hypot(...y)) || 1);
    let q = a.length - 1;
    while(q > 0 && along([a[q][0] - a[q - 1][0], a[q][1] - a[q - 1][1]], tl.h) >= .5) q--;
    const u = [a[a.length - 1][0] - a[q][0], a[a.length - 1][1] - a[q][1]], lu = Math.hypot(...u);
    return lu >= H.len * lh && Math.acos(Math.max(-1, Math.min(1, along(u, tl.h)))) * 180 / Math.PI <= H.ang;
  }
  /* 比一筆（加上收筆、鉤）：hook＝false 表示筆形對但少了鉤 */
  function judge(s, std, j, tl, size, t, tol){
    const r = compare(s, std[j], size, t);
    if(!tl) return r;
    if(tl.end){
      if(r.pos && r.shape) return r;
      const r2 = compare(s, tl.cut, size, t);
      return r2.pos && r2.shape ? r2 : r;
    }
    if(r.shape && !hookOk(s, std[j], tl, tol)) Object.assign(r, {shape: false, hook: false});
    return r;
  }

  function score(c, strokes, tol = "mid"){
    const std = typeof Strokes !== "undefined" && Strokes.track(c);
    if(!std) return null;
    const t = TOL[tol] || TOL.mid, n = std.length;
    strokes = (strokes || []).filter(s => s && s.length);
    const m = strokes.length;
    if(!m) return {c, tol, n, m, correct: false, pct: {total: 0, stroke: 0, order: 0, struct: 0}, hearts: 0, errors: ["沒寫"], badParts: null, missing: [...Array(n).keys()], per: [], T: null};
    const gb = bboxOf(std.flat()), size = Math.max(gb[2] - gb[0], gb[3] - gb[1]);
    const stdR = std.map(e => resample(e)), stdB = stdR.map(bends), stdShort = std.map(e => lenOf(e) < .12 * size);   /* 先算好，每種對齊都用 */
    const TL = tails(c, std);   /* 收筆、鉤（2026-12-23） */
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
      const per = S.map((s, i) => match[i] >= 0 ? Object.assign({j: match[i]}, judge(s, std, match[i], TL[match[i]], size, t, tol)) : {j: -1, pos: false, shape: false, dir: "ok"});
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

  /* ---------- 寫一筆就檢查（2026-12-21，描寫練習、筆順練習；說明見最上面 Handwriting.check） ---------- */
  /* 等比例縮放＋平移（前面寫對的筆不到 3 筆時用：筆太少，長寬分開算會不準） */
  function fitUniform(pairs){
    const n = pairs.length, mp = [0, 0], mq = [0, 0];
    for(const [p, q] of pairs){ mp[0] += p[0] / n; mp[1] += p[1] / n; mq[0] += q[0] / n; mq[1] += q[1] / n; }
    let num = 0, den = 0;
    for(const [p, q] of pairs){ num += (p[0] - mp[0]) * (q[0] - mq[0]) + (p[1] - mp[1]) * (q[1] - mq[1]); den += (p[0] - mp[0]) ** 2 + (p[1] - mp[1]) ** 2; }
    const s = Math.min(2.5, Math.max(.4, den > 1e-6 ? num / den : 1));
    return {ax: s, ay: s, bx: mq[0] - s * mp[0], by: mq[1] - s * mp[1]};
  }
  /* 用前面寫對的筆算學生的字怎麼換到標準字（寫對 1～2 筆只縮放、移動，3 筆以上長寬分開算） */
  function fitDone(std, done){
    const pairs = [];
    for(const d of done){
      const a = resample(d.pts), b = resample(std[d.k]), bb = meanDist(a, b) <= meanDist(a.slice().reverse(), b) ? b : b.slice().reverse();
      a.forEach((p, i) => pairs.push([p, bb[i]]));
    }
    return done.length >= 3 ? fitByPairs(pairs) : fitUniform(pairs);
  }
  function check(c, k, pts, done = [], tol = "mid", opt = {}){
    const std = typeof Strokes !== "undefined" && Strokes.track(c);
    if(!std || k < 0 || k >= std.length || !pts || !pts.length) return null;
    const gb = bboxOf(std.flat()), size = Math.max(gb[2] - gb[0], gb[3] - gb[1]);
    let t = TOL[tol] || TOL.mid, T = {ax: 1, bx: 0, ay: 1, by: 0};
    if(!opt.fixed && done.length){
      T = fitDone(std, done);
    } else if(!opt.fixed){
      /* 第一筆：還不知道學生的字寫多大，先把這一筆的長度縮放成和標準一樣（最多 2 倍），位置用格子本身、用寬鬆的門檻 */
      const L = lenOf(pts), s = Math.min(2, Math.max(.5, L > 1 ? lenOf(std[k]) / L : 1)), m = centroid(pts);
      T = {ax: s, ay: s, bx: m[0] - s * m[0], by: m[1] - s * m[1]};
      t = Object.assign({}, t, {pos: Math.max(t.pos, TOL.loose.pos)});
    }
    const s = pts.map(p => apply(T, p)), want = judge(s, std, k, tails(c, std)[k], size, t, tol), fit = want.pos && want.shape;   /* 收筆、鉤（2026-12-23） */
    /* 這一筆和標準第 j 筆差多少（位置＋走向，方向不管） */
    const a = resample(s), ab = bends(a), abr = bends(a.slice().reverse());
    const cost = j => { const b = resample(std[j]); return Math.min(meanDist(a, b), meanDist(a.slice().reverse(), b)) / size + (lenOf(std[j]) < .12 * size ? 0 : .5 * Math.min(angDiff(ab, bends(b)), angDiff(abr, bends(b))) / 180); };
    /* 還沒寫的另一筆裡，筆形、位置都對而且最像的那一筆 */
    const doneK = new Set(done.map(d => d.k));
    let wrote = -1, best = Infinity;
    for(let j = 0; j < std.length; j++){
      if(j === k || doneK.has(j)) continue;
      const r = compare(s, std[j], size, t);
      if(!r.pos || !r.shape) continue;
      const d = cost(j);
      if(d < best){ best = d; wrote = j; }
    }
    /* 第 k 筆也對得上，但明顯更像另一筆（例如兩條很近的平行短橫、氵的兩點寫錯順序）也算順序不對；
       筆順練習的第一筆還不知道學生的字寫多大、寫在哪裡，要更明顯（0.5 倍）才算 */
    const first = !opt.fixed && !done.length, clearly = wrote >= 0 && best < (first ? .5 : .6) * cost(k) && cost(k) >= .04;
    if(fit && want.dir === "ok") return clearly ? {ok: false, error: "順序不對", wrote} : {ok: true, error: null, wrote: -1};
    /* 筆順練習的第一筆只有位置不對（字寫得小又偏）：先放過，除非明顯更像另一筆（2026-12-21 試算：
       字寫滿格子三分之二以上時，第一筆照標準寫幾乎不會被冤枉，先寫第二筆約 97% 抓得到） */
    if(first && want.shape && want.dir === "ok" && !clearly) return {ok: true, error: null, wrote: -1};
    /* 錯在哪裡：第 k 筆位置、筆形對但倒著寫＝方向相反（先看這個，倒過來常常剛好像另一筆）；像另一筆＝順序不對 */
    /* 第一筆要判錯、又沒找到寫成哪一筆時：上面是照第 k 筆的長度縮放，長短差很多的筆（例如「口」先寫橫折）會對不上，
       改成每一筆各自照那一筆的長度縮放再找一次（2026-12-21 修：原本會標成「筆形不對」）。只影響錯在哪裡，不影響判對判錯 */
    if(first && wrote < 0 && !(fit && want.dir === "reverse")){
      const L = lenOf(pts), m = centroid(pts);
      for(let j = 0; j < std.length; j++){
        if(j === k) continue;
        const sj = Math.min(2, Math.max(.5, L > 1 ? lenOf(std[j]) / L : 1)), q = pts.map(p => [m[0] + sj * (p[0] - m[0]), m[1] + sj * (p[1] - m[1])]);
        const r = compare(q, std[j], size, t);
        if(!r.pos || !r.shape) continue;
        const b = resample(std[j]), qa = resample(q), d = Math.min(meanDist(qa, b), meanDist(qa.slice().reverse(), b)) / size;
        if(d < best){ best = d; wrote = j; }
      }
    }
    const error = fit && want.dir === "reverse" ? "方向相反" : wrote >= 0 ? "順序不對" : !want.shape ? "筆形不對" : "位置偏移";
    return {ok: false, error, wrote: error === "順序不對" ? wrote : -1};
  }
  /* 提示畫在哪裡（2026-12-21，筆順練習）：學生的字可能寫得比較小、偏一邊，或某一塊部件寫偏了；提示照標準位置畫，
     照著寫反而對不上、結構更歪（維護者試用發現）。所以照前面寫對的筆，算出學生的字怎麼換到標準字（T），提示用反過來的換法畫：
     同一塊部件（部件表第一層）已經寫對 2 筆以上，照這塊部件算（和照整個字算差太多就不用）；不然照整個字算。
     照整個字算的換法和 check 判斷用的一樣，所以照著提示寫一定對得上（只有點也一樣，2026-12-21 試算）；判斷寫對寫錯不受影響。還沒有寫對的筆回傳 null（畫在標準位置）。 */
  function frame(c, k, done = []){
    const std = typeof Strokes !== "undefined" && Strokes.track(c);
    if(!std || !done.length) return null;
    const gb = bboxOf(std.flat()), size = Math.max(gb[2] - gb[0], gb[3] - gb[1]);
    const len = ds => ds.reduce((x, d) => x + lenOf(std[d.k]), 0);
    const G = fitDone(std, done);
    const g = ((typeof Strokes.ranges === "function" && Strokes.ranges(c, 1)) || []).find(r => r.includes(k));
    const mine = g ? done.filter(d => g.includes(d.k)) : [];
    if(mine.length >= 2 && mine.length < done.length && len(mine) >= .15 * size){
      const L = fitDone(std, mine), pb = bboxOf(g.map(j => std[j]).flat()), pc = [(pb[0] + pb[2]) / 2, (pb[1] + pb[3]) / 2];
      const inv = X => [(pc[0] - X.bx) / X.ax, (pc[1] - X.by) / X.ay], a = inv(G), b = inv(L);
      if(Math.abs(L.ax / G.ax - 1) < .35 && Math.abs(L.ay / G.ay - 1) < .35 && Math.hypot(a[0] - b[0], a[1] - b[1]) * G.ax < .2 * size) return L;
    }
    return G;
  }

  /* ---------- 字形吻合（2026-12-18 試驗；說明見最上面 Handwriting.cover） ---------- */
  /* r：離標準筆畫多近算「蓋到」（字的大小的比例）；a：走向差幾度以內（橫的筆跡蓋不到豎的筆畫；點和很短的筆不看走向） */
  const COVER = {loose: {r: .12, a: 55}, mid: {r: .09, a: 45}, strict: {r: .06, a: 35}};
  const COVER_OK = .8, EXTRA_OK = .1;   /* 每一筆要蓋到八成；多出來的筆跡不能超過一成 */
  /* 沿著筆畫每隔 step 取一個點，記下這一小段的走向（0～180 度，不分從哪一頭寫）和是不是很短的筆 */
  function dense(pts, step, short, j = -1){
    const out = [];
    for(let i = 1; i < pts.length; i++){
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if(!L) continue;
      const ang = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI) + 180) % 180, k = Math.max(1, Math.ceil(L / step));
      for(let u = out.length ? 1 : 0; u <= k; u++) out.push({x: a[0] + (b[0] - a[0]) * u / k, y: a[1] + (b[1] - a[1]) * u / k, a: ang, s: short, j});
    }
    return out.length ? out : [{x: pts[0][0], y: pts[0][1], a: 0, s: true, j}];
  }
  function grid(points, cell){
    const g = new Map();
    for(const p of points){ const k = Math.floor(p.x / cell) + "," + Math.floor(p.y / cell); if(!g.has(k)) g.set(k, []); g.get(k).push(p); }
    return {g, cell};
  }
  /* 附近 9 格裡，距離 cell 以內、走向也接近的最近一點；沒有就 null（給 j 時只找屬於第 j 筆的點） */
  function nearest(G, p, maxA, j){
    const cx = Math.floor(p.x / G.cell), cy = Math.floor(p.y / G.cell); let best = G.cell, bp = null;
    for(let dx = -1; dx <= 1; dx++) for(let dy = -1; dy <= 1; dy++) for(const q of G.g.get((cx + dx) + "," + (cy + dy)) || []){
      if(j !== undefined && q.j !== j) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if(d > best) continue;
      if(!p.s && !q.s){ let da = Math.abs(p.a - q.a); if(da > 90) da = 180 - da; if(da > maxA) continue; }
      best = d; bp = q;
    }
    return bp;
  }
  function cover(c, strokes, tol = "mid"){
    const std = typeof Strokes !== "undefined" && Strokes.track(c);
    if(!std) return null;
    const n = std.length, ct = COVER[tol] || COVER.mid;
    strokes = (strokes || []).filter(s => s && s.length);
    if(!strokes.length) return {c, tol, pct: 0, correct: false, per: std.map(() => 0), missing: [...Array(n).keys()], extra: 0};
    const gb = bboxOf(std.flat()), size = Math.max(gb[2] - gb[0], gb[3] - gb[1]), r = ct.r * size;
    const SD = std.map((s, j) => dense(s, size / 60, lenOf(s) < .12 * size, j)), all = SD.flat();
    const G1 = grid(all, r), G2 = grid(all, 2 * r), total = all.length;
    const ib = bboxOf(strokes.flat()), isz = Math.max(ib[2] - ib[0], ib[3] - ib[1], 15);
    const ink = strokes.flatMap(s => dense(s, isz / 60, lenOf(s) < .12 * isz));
    const move = (T, p) => { const [x, y] = apply(T, [p.x, p.y]); return {x, y, a: p.a, s: p.s}; };
    /* 學生的每個點先算給離它最近（走向也接近）的那一筆標準筆畫，只能蓋到那一筆：少寫的橫線不會被旁邊的橫線「代打」 */
    function judge(T){
      const P = ink.map(p => { const q = move(T, p), m = nearest(G1, q, ct.a); q.j = m ? m.j : -1; return q; }), IG = grid(P, r);
      const per = SD.map((d, j) => d.filter(p => nearest(IG, p, ct.a, j)).length / d.length);
      const extra = P.filter(p => p.j < 0).length / P.length;
      return {T, per, extra, ok: per.filter(v => v >= COVER_OK).length, fill: SD.reduce((x, d, j) => x + per[j] * d.length, 0) / total};
    }
    const better = (a, b) => !b || a.ok > b.ok || (a.ok === b.ok && a.fill * (1 - a.extra) > b.fill * (1 - b.extra) + 1e-9);
    /* 用「學生每個點配最近、走向接近的標準點」微調對齊三次 */
    function refine(T){
      for(let k = 0; k < 3; k++){
        const pairs = [];
        for(let i = 0; i < ink.length; i += 2){ const q = nearest(G2, move(T, ink[i]), ct.a); if(q) pairs.push([[ink[i].x, ink[i].y], [q.x, q.y]]); }
        if(pairs.length < 10) break;
        const T1 = fitByPairs(pairs);
        if(Math.abs(T1.ax / T.ax - 1) > .25 || Math.abs(T1.ay / T.ay - 1) > .25) break;
        T = T1;
      }
      return judge(T);
    }
    /* 對齊從哪個外框開始：和 score 一樣也試少了某一筆、某一塊部件的外框；每一種先粗看，最好的兩種再微調 */
    const boxes = [gb], seen = new Set([gb.map(Math.round).join()]);
    const tryBox = js => { const rest = std.filter((_, j) => !js.has(j)); if(!rest.length) return;
      const b = bboxOf(rest.flat()), key = b.map(Math.round).join(); if(!seen.has(key)){ seen.add(key); boxes.push(b); } };
    if(n > 1) for(let j = 0; j < n; j++) tryBox(new Set([j]));
    for(const g of (typeof Strokes.ranges === "function" && Strokes.ranges(c, 1)) || []) tryBox(new Set(g));
    const rough = boxes.map(b => judge(fitByBox(b, strokes.flat()))).sort((a, b) => better(a, b) ? -1 : better(b, a) ? 1 : 0);
    let best = null;
    for(const a of rough.slice(0, 2)){ const x = refine(a.T); if(better(x, best)) best = x; if(better(a, best)) best = a; }
    const missing = best.per.map((v, j) => v < COVER_OK ? j : -1).filter(j => j >= 0);
    return {c, tol, pct: Math.round(100 * best.fill * (1 - best.extra)), correct: !missing.length && best.extra <= EXTRA_OK, per: best.per, missing, extra: best.extra, T: best.T};
  }

  /* ---------- 連筆切開再比（2026-12-30；說明見最上面 Handwriting.unjoin） ---------- */
  /* 轉折的地方（筆跡每隔一小段取一點，前後走向差 40 度以上，最多 6 個，照轉得多大挑） */
  function corners(pts){
    const n = Math.max(12, Math.min(60, Math.round(lenOf(pts) / 9))), a = resample(pts, n), w = Math.max(2, Math.round(n / 14)), turn = Array(n).fill(0);
    for(let i = w; i < n - w; i++){
      const u = Math.atan2(a[i][1] - a[i - w][1], a[i][0] - a[i - w][0]), v = Math.atan2(a[i + w][1] - a[i][1], a[i + w][0] - a[i][0]);
      let d = Math.abs(u - v) * 180 / Math.PI; if(d > 180) d = 360 - d; turn[i] = d;
    }
    const top = [];
    for(const i of turn.map((_, i) => i).filter(i => turn[i] > 40).sort((x, y) => turn[y] - turn[x])) if(top.length < 6 && top.every(k => Math.abs(k - i) > w)) top.push(i);
    return {a, at: top.sort((x, y) => x - y)};
  }
  function unjoin(c, strokes, tol = "mid"){
    /* cut：從連筆切出來的一段。每一輪挑切了以後寫對最多筆的切法，切了沒有變好就停；
       從 x 切開，y 在 x 後面時中間那一段先留著（可能是一筆，也可能只是連過去的線） */
    let ss = (strokes || []).filter(s => s && s.length).map(p => ({p})), r = score(c, ss.map(s => s.p), tol);
    if(!r || r.correct || ss.length >= r.n) return r;
    const good = x => x.per.filter(p => p.ok).length;
    for(;;){
      let best = null;
      r.per.forEach((q, i) => {
        if(q.ok) return;
        const {a, at} = corners(ss[i].p);
        at.forEach((x, k) => [x, ...at.slice(k + 1)].forEach(y => {
          const cut = [a.slice(0, x + 1), ...(y > x ? [a.slice(x, y + 1)] : []), a.slice(y)].map(p => ({p, cut: true}));
          const s2 = [...ss.slice(0, i), ...cut, ...ss.slice(i + 1)], r2 = score(c, s2.map(s => s.p), tol);
          if(!best || good(r2) > good(best.r2)) best = {r2, s2};
        }));
      });
      if(!best || good(best.r2) <= good(r)) break;
      r = best.r2; ss = best.s2;
    }
    /* 切出來但配不到標準筆畫的一段＝連過去的線，拿掉；學生原本多寫的筆不拿掉 */
    const keep = ss.filter((s, i) => !(s.cut && r.per[i].j < 0));
    return keep.length < ss.length ? score(c, keep.map(s => s.p), tol) : r;
  }

  return {score, check, frame, cover, unjoin, hearts, TOL, TOL_NAME, HOOK};
})();
