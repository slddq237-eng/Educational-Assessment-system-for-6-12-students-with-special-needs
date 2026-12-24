/* =========================================================
   線上書寫試寫頁的「寫一筆就檢查」練習 window.Practice（2026-12-21；規則見 docs/plans/writing-v3.md 第 6 節）
   兩種模式：
     描寫練習（trace）：格子裡有淡淡的字，照著描；描對的那一筆填成黑色。字就在格子裡，不移動對齊，寬鬆度自動嚴一級。
     筆順練習（order）：格子空白；第一筆用格子本身判斷位置，之後照前面寫對的筆對齊。
   每寫完一筆就用 Handwriting.check 檢查是不是「下一筆」（位置、筆形、方向都要對）：
     寫對：留下來，換下一筆。寫錯：紅色 ✘，那一筆不算；正確的那一筆亮成橘色，小圓點從起筆沿著筆畫走一次，再停在起筆。
     同一筆錯 3 次以後，那一筆一直亮著讓他照著描（5-3）。提示「亮下一筆」：每一筆寫之前都淡淡亮出來（5-1）。
     筆順練習的提示跟著學生的字畫（2026-12-21，Handwriting.frame）：字寫得小、偏一邊，或某一塊部件寫偏了，提示也跟著，
     不然照著標準位置的提示寫，反而對不上、結構更歪。描寫練習字就在格子裡，提示照標準位置。
   寫完：一次就寫對的筆數 ÷ 總筆數換成愛心（每 20% 一顆，5-4）。不存任何東西。
   「老師：剛剛那一筆其實是對的」：程式誤判時老師按，那一筆改成寫對（不算錯），記下來給 Claude 調整判斷。
   用到 write-check.html 頁面程式的名稱（$、cur、log、choose、setStatus、showResult、renderOut、tolNow、ptsAttr、NS、
   HEART、toolText、inkText、sec），都是按下去才呼叫，所以這個檔案可以先載入。
   ========================================================= */
window.Practice = (() => {
  const MODE_NAME = {trace: "描寫練習", order: "筆順練習"};
  const TOL_UP = {loose: "mid", mid: "strict", strict: "strict"};   /* 描寫自動嚴一級（6-2） */
  const STUCK = 3;   /* 同一筆錯幾次以後一直亮著（5-3） */
  const std = () => Strokes.each(cur.c) || [];
  const tracks = () => Strokes.track(cur.c) || [];
  let anim = 0;

  /* 練習方式的說明和提示選項 */
  function modeUI(){
    const m = document.querySelector("input[name=mode]:checked").value, t = tolNow();
    $("#hintOpt").hidden = m === "free";
    $("#modeNote").hidden = m === "free";
    $("#modeNote").textContent = m === "trace"
      ? `描寫練習：照著淡淡的字描，每描一筆就檢查（要照筆順、描在字上），描對的那一筆會變成黑色。寬鬆度自動嚴一級（現在用「${Handwriting.TOL_NAME[TOL_UP[t]]}」）。`
      : m === "order" ? "筆順練習：每寫一筆就檢查是不是下一筆。寫錯會跳紅色 ✘，那一筆不算，正確的那一筆會亮起來，重寫一次；同一筆錯 3 次以後會一直亮著讓他描。" : "";
  }
  document.querySelectorAll("input[name=tol]").forEach(r => r.addEventListener("change", () => modeUI()));

  function start(){
    const n = tracks().length;
    Object.assign(cur, {k: 0, acc: [], errs: Array.from({length: n}, () => []), alarms: [], busy: false, lastBad: null, blocked: !n,
      tolUsed: cur.mode === "trace" ? TOL_UP[tolNow()] : tolNow(), preHint: document.querySelector("input[name=phint]:checked").value === "next"});
    if(cur.preHint) cur.hints.pre = true;
    $("#ghost").innerHTML = cur.mode === "trace" ? std().map(d => `<path d="${d}"/>`).join("") : "";
    $("#fill").innerHTML = $("#fx").innerHTML = "";
    $("#oopsP").hidden = true;
    showPre();
  }
  /* 第 k 筆的提示畫在哪裡：筆順練習照前面寫對的筆，算出學生的字怎麼換到標準字（T），提示用反過來的換法畫。
     回傳 {path 這一筆的外形（包在換位置的 <g> 裡）, tr 這一筆的軌跡點（小圓點走的路線，已經換好）} */
  function place(k, cls = ""){
    const d = std()[k], tr = tracks()[k], T = cur.mode === "order" && Handwriting.frame(cur.c, k, cur.acc);
    const path = `<path${cls ? ` class="${cls}"` : ""} d="${d}"/>`;
    if(!T) return {path, tr};
    const m = [1 / T.ax, 0, 0, 1 / T.ay, -T.bx / T.ax, -T.by / T.ay].map(v => +v.toFixed(4)).join(" ");
    return {path: `<g transform="matrix(${m})">${path}</g>`, tr: tr.map(([x, y]) => [(x - T.bx) / T.ax, (y - T.by) / T.ay])};
  }
  /* 寫之前要亮什麼：錯 3 次以上的那一筆一直亮著（加起筆點）；選了「亮下一筆」就淡淡亮出下一筆 */
  function showPre(){
    cancelAnimationFrame(anim);
    $("#hint").innerHTML = "";
    if(cur.blocked || cur.k >= std().length) return;
    if(cur.errs[cur.k].length >= STUCK){ const p = place(cur.k); $("#hint").innerHTML = `${p.path}<circle r="14" cx="${p.tr[0][0]}" cy="${p.tr[0][1]}"/>`; }
    else if(cur.preHint) $("#hint").innerHTML = place(cur.k, "pre").path;
  }
  /* 提示那一筆：亮成橘色，小圓點從起筆沿著筆畫走一次（看得出往哪裡寫），再回到起筆停著 */
  function showHint(){
    const k = cur.k;
    if(!tracks()[k]) return;
    const p = place(k), tr = p.tr;
    $("#hint").innerHTML = `${p.path}<circle r="14" cx="${tr[0][0]}" cy="${tr[0][1]}"/>`;
    const dot = $("#hint circle"), seg = [0];
    for(let i = 1; i < tr.length; i++) seg.push(seg[i - 1] + Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][1] - tr[i - 1][1]));
    const L = seg[seg.length - 1], dur = 500 + L * 1.5, t0 = performance.now();
    cancelAnimationFrame(anim);
    const step = now => {
      const d = Math.min(1, (now - t0) / dur) * L;
      let i = 1; while(i < seg.length - 1 && seg[i] < d) i++;
      const r = seg[i] > seg[i - 1] ? (d - seg[i - 1]) / (seg[i] - seg[i - 1]) : 0;
      dot.setAttribute("cx", tr[i - 1][0] + (tr[i][0] - tr[i - 1][0]) * r);
      dot.setAttribute("cy", tr[i - 1][1] + (tr[i][1] - tr[i - 1][1]) * r);
      if(d < L) anim = requestAnimationFrame(step);
      else anim = requestAnimationFrame(() => setTimeout(() => { dot.setAttribute("cx", tr[0][0]); dot.setAttribute("cy", tr[0][1]); }, 300));
    };
    anim = requestAnimationFrame(step);
  }
  /* 開始寫下一筆：剛剛錯的提示收起來（錯不到 3 次要靠自己記），只留「亮下一筆」 */
  function down(){
    $("#oopsP").hidden = true;
    cur.lastBad = null;
    showPre();
  }
  /* 寫完一筆 */
  function stroke(pts, el){
    /* 只點一下（筆跡不到格子的 1.5%）多半是不小心碰到，不算一筆、也不跳 ✘ */
    if(pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0) < 8){ el.remove(); showPre(); return; }
    const r = Handwriting.check(cur.c, cur.k, pts, cur.acc, cur.tolUsed, {fixed: cur.mode === "trace"});
    if(!r){ el.remove(); return; }
    if(r.ok){ accept(pts, el); return; }
    cur.errs[cur.k].push({error: r.error, wrote: r.wrote, pts});
    cur.lastBad = {k: cur.k, pts};
    cur.busy = true;
    el.classList.add("bad");
    /* 紅色 ✘ 畫在這一筆的中間 */
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    $("#fx").innerHTML = `<g><line x1="${cx - 50}" y1="${cy - 50}" x2="${cx + 50}" y2="${cy + 50}"/><line x1="${cx + 50}" y1="${cy - 50}" x2="${cx - 50}" y2="${cy + 50}"/></g>`;
    setStatus();
    setTimeout(() => {
      el.remove(); $("#fx").innerHTML = "";
      cur.busy = false;
      if(cur.lastBad) $("#oopsP").hidden = false;
      showHint(); setStatus();
    }, 800);
  }
  function accept(pts, el){
    const k = cur.k;
    cur.acc.push({k, pts});
    cur.strokes.push(pts);
    /* 描寫：標準筆畫淡入、筆跡再淡出，不要一瞬間換掉（同 write-play.js 的 accept，2026-12-24） */
    if(cur.mode === "trace"){ $("#fill").insertAdjacentHTML("beforeend", `<path d="${std()[k]}"/>`); if(el){ el.classList.add("out"); setTimeout(() => el.remove(), 450); } }
    else if(!el){ el = document.createElementNS(NS, "polyline"); el.setAttribute("points", ptsAttr(pts)); $("#ink").appendChild(el); }
    cur.k++; cur.lastBad = null;
    $("#oopsP").hidden = true; $("#fx").innerHTML = "";
    if(cur.k >= tracks().length) finish();
    else { showPre(); setStatus(); }
  }
  /* 老師改判：剛剛那一筆其實是對的（不算錯、收下來） */
  function oops(){
    if(!cur || !cur.lastBad || cur.busy) return;
    const b = cur.lastBad, e = cur.errs[b.k].pop();
    cur.alarms.push({k: b.k, error: e.error, pts: b.pts});
    accept(b.pts, null);
  }
  function undo(){
    if(cur.busy || cur.res || !cur.acc.length) return;
    const last = cur.acc.pop();
    cur.strokes.pop(); cur.k = last.k;
    const g = cur.mode === "trace" ? $("#fill") : $("#ink");
    if(g.lastChild) g.lastChild.remove();
    if(cur.mode === "trace") $("#ink").innerHTML = "";   /* 還在淡出的筆跡一起擦掉 */
    $("#oopsP").hidden = true;
    showPre(); setStatus();
  }
  function hintNext(){
    if(cur.busy || cur.res || cur.blocked) return;
    cur.hints.next++;
    showHint();
  }
  function finish(){
    cancelAnimationFrame(anim);
    $("#hint").innerHTML = "";
    cur.doneAt = performance.now();
    const n = tracks().length, first = cur.errs.filter(e => !e.length).length, pct = Math.round(100 * first / n);
    cur.res = {practice: true, n, first, pct, hearts: Handwriting.hearts(pct), wrong: cur.errs.reduce((x, e) => x + e.length, 0)};
    if(!log.includes(cur)) log.push(cur);
    setStatus(); showResult(); renderOut();
    $("#result").scrollIntoView({behavior: "smooth", block: "nearest"});
  }
  function status(){
    $("#done").hidden = $("#traceLbl").hidden = true;
    for(const id of ["undo", "clear", "next1"]) $("#" + id).disabled = !!cur.res || cur.blocked;
    const n = tracks().length, name = MODE_NAME[cur.mode];
    $("#status").textContent = cur.blocked ? `「${cur.c}」沒有教育部書寫軌跡，不能用${name}，請改用「自己寫」。`
      : cur.res ? `「${cur.c}」${name}完成了。`
      : cur.busy ? "這一筆不對，再寫一次。"
      : `「${cur.c}」${name}：寫第 ${cur.k + 1} 筆（共 ${n} 筆）${cur.errs[cur.k].length >= STUCK ? "，照著亮的地方寫" : ""}` +
        /* 筆順練習第一筆只能靠格子判斷位置，字寫太小、偏一邊容易誤判（見 writing-v3.md 第 6 節） */
        `${cur.mode === "order" && cur.k === 0 && !cur.preHint && cur.errs[0].length < STUCK ? "。字寫大一點，寫滿格子" : ""}。`;
  }
  /* 錯在哪裡的文字：第 3 筆 2 次（順序不對→寫成第 5 筆、方向相反） */
  const errText = errs => errs.map((e, k) => e.length ? `第 ${k + 1} 筆 ${e.length} 次（${e.map(x => x.error + (x.wrote >= 0 ? `→寫成第 ${x.wrote + 1} 筆` : "")).join("、")}）` : "").filter(Boolean).join("；");
  /* 結果：學生看到愛心和「一次就寫對幾筆」；標準字上寫錯過的筆是紅色 */
  function show(){
    const r = cur.res, s = std();
    $("#result").hidden = false;
    $("#verdict").textContent = r.first === r.n ? "完成了！每一筆都一次就寫對！" : `完成了！一次就寫對 ${r.first} 筆，共 ${r.n} 筆`;
    $("#hearts").innerHTML = Array.from({length: 5}, (_, i) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="${i < r.hearts ? "on" : "off"}" d="${HEART}"/></svg>`).join("");
    $("#hearts").setAttribute("aria-label", `${r.hearts} 顆愛心`);
    $("#stdSvg").innerHTML = s.map((d, j) => `<path d="${d}" class="${cur.errs[j].length ? "bad" : ""}"/>`).join("");
    /* 你寫的：描寫原位；筆順練習用整個字對齊到標準字 */
    const T = cur.mode === "order" && (Handwriting.score(cur.c, cur.strokes) || {}).T, tf = p => T ? [T.ax * p[0] + T.bx, T.ay * p[1] + T.by] : p;
    $("#mineSvg").innerHTML = s.map(d => `<path d="${d}"/>`).join("") + cur.acc.map(a => `<polyline class="${cur.errs[a.k].length ? "bad" : "ok"}" points="${ptsAttr(a.pts.map(tf))}"/>`).join("");
    $("#legend").hidden = false;
    $("#legend").innerHTML = '<i style="background:#2e8b3d"></i>一次就寫對<i style="background:#c0392b"></i>寫錯過（重寫才對）';
    $("#anim").disabled = !s.length;
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    const hints = [cur.preHint ? "亮下一筆" : "", cur.hints.next ? `提示下一筆 ${cur.hints.next} 次` : ""].filter(Boolean).join("、") || "沒有";
    $("#tbl").innerHTML = row("練習方式", MODE_NAME[cur.mode]) + row("一次就寫對", `${r.first} 筆／共 ${r.n} 筆（${r.pct}%）`) + row("愛心", `${r.hearts} 顆`) +
      row("寫錯次數", `${r.wrong} 次`) + row("寫錯的筆", errText(cur.errs) || "沒有") +
      row("老師改判", cur.alarms.length ? `${cur.alarms.length} 次（${cur.alarms.map(a => `第 ${a.k + 1} 筆原本判${a.error}`).join("、")}）` : "沒有") +
      row("寬鬆度", Handwriting.TOL_NAME[cur.tolUsed] + (cur.mode === "trace" ? "（描寫自動嚴一級）" : "")) + row("提示", hints) +
      row("書寫工具", toolText()) + row("開始寫秒數", cur.firstAt === null ? "—" : sec(cur.firstAt - cur.shownAt)) + row("寫完秒數", sec(cur.doneAt - cur.shownAt));
    /* 三種寬鬆度、字形吻合、老師判斷是「自己寫」用的，練習不顯示 */
    $("#tolTbl").hidden = $("#tolTbl").previousElementSibling.hidden = $("#tolTbl").nextElementSibling.hidden = true;
    $(".judge").hidden = true;
    $("#howBody").innerHTML = Explain.practice(cur);
  }
  /* 結果文字 */
  function tally(list){
    const by = m => list.filter(x => x.mode === m).length, wrong = list.reduce((x, y) => x + y.res.wrong, 0), al = list.reduce((x, y) => x + y.alarms.length, 0);
    return `練習了 ${list.length} 個字（描寫 ${by("trace")}、筆順 ${by("order")}），跳紅色 ✘ 共 ${wrong + al} 次，其中老師改判「其實是對的」${al} 次。`;
  }
  function lines(x, withInk){
    const tools = [...x.tools].map(t => TOOL_NAME[t] || t).join("、") || "—";
    const out = [`- ${x.c}（${MODE_NAME[x.mode]}，${Handwriting.TOL_NAME[x.tolUsed]}${x.preHint ? "，亮下一筆" : ""}）：一次就寫對 ${x.res.first}/${x.res.n}｜寫錯 ${x.res.wrong} 次${x.res.wrong ? `：${errText(x.errs)}` : ""}` +
      `｜老師改判 ${x.alarms.length} 次${x.alarms.length ? `（${x.alarms.map(a => `第 ${a.k + 1} 筆原本判${a.error}`).join("、")}）` : ""}｜${tools}｜開始 ${x.firstAt === null ? "—" : sec(x.firstAt - x.shownAt)} 秒、寫完 ${sec(x.doneAt - x.shownAt)} 秒`];
    if(withInk){
      out.push(`  筆跡：${inkText(x.acc.slice().sort((a, b) => a.k - b.k).map(a => a.pts))}`);
      x.errs.forEach((e, k) => e.forEach(b => out.push(`  寫錯的筆跡（第 ${k + 1} 筆，${b.error}）：${inkText([b.pts])}`)));
      x.alarms.forEach(a => out.push(`  老師改判的筆跡（第 ${a.k + 1} 筆，原本判${a.error}）：${inkText([a.pts])}`));
    }
    return out;
  }
  document.getElementById("oops").onclick = oops;
  return {modeUI, start, down, stroke, oops, undo, hintNext, status, show, tally, lines};
})();
