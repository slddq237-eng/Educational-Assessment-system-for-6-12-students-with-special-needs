/* =========================================================
   識字評量的線上書寫作答 window.WrPlay（寫字第 3 版練習版第 1 步，2026-12-21；docs/plans/writing-v3.md 第 7 節）
   設定第 1 步選了「線上書寫」（data.js 的 isWrOnline），按「開始」時才和 shared/handwriting.js 一起下載（play.js 的 wrLoad）。
   play.js 的 newItem 看到 G.wr 就交給 WrPlay.item：左邊是題目（同紙筆的 writing.js：看注音、聽音、看部件、看遮擋），
   中間是寫字的格子（字形尺：格子依字的結構分區上淡色，同考卷的 shared/ruler-cell.js；沒開或這個字沒有分區就畫十字格），旁邊是按鈕。
   四種模式（設定第 1 步，2026-12-23 維護者決定，docs/plans/writing-modes.md）：默寫（W1～W4，題目同上）和三種教學模式——
     描寫（W5，格子裡淡淡的字照著描，寬鬆度嚴一級）、抄寫（W6，範字放在格子旁邊）、
     遮擋書寫（W7，CCC＝Cover-Copy-Compare，2026-12-23 維護者選 11-1～11-4）：看範字 G.wr.look 秒 → 遮住 → 憑記憶寫 → 按「寫好了」打開比較（不標哪一筆錯）→
       寫錯了學生自己點要擦掉的筆、照著範字訂正（fix，不判斷）→ 蓋起來再寫一次（G.wr.retry 次，最少 1 次）；寫對就下一題。
       遮住時可以按「再看一次」，次數記在紀錄的「看範字次數」（wLook）；遮擋書寫沒有一筆一筆檢查；
     教學模式每一題先播語詞、出現語詞（這個字標顏色）和延伸造詞（writing.js 的 wrMoreWords），按「開始寫」才出現格子；寫完看標準字時再唸一次語詞。
   兩種檢查方式（G.wr.mode：第 4 步提示「一筆一筆檢查」有沒有勾，data.js 的 wrMode）：
     寫完再檢查（free）：寫完按「寫好了」，Handwriting.score 判斷；看標準字、對照自己寫的（錯的筆標紅色）和愛心（4-2，每 20% 一顆）。
       寫錯了照老師選的（7-2）：看答案就下一題，或看答案再寫一次（最多 1～3 次）。提示：描寫範字、提示下一筆（7-3）。
       沒有教育部書寫軌跡的字：程式不能判斷，寫完顯示「請老師看」，紀錄的程式判斷空白（records.md）。
     一筆一筆檢查（描寫是 trace，其他模式是 order）：寫一筆就檢查，規則同試寫頁的 write-practice.js（writing-v3.md 第 6 節）：
       寫錯跳紅色 ✘、那一筆不算、正確的那一筆亮起來；同一筆錯 3 次以後一直亮著；全部寫完看愛心（一次就寫對的筆數）。
       沒有書寫軌跡的字不能一筆一筆檢查，這一題改成寫完再檢查（紀錄的「檢查方式」記寫完再檢查）。
   一題做完交給 play.js 的 endItem 存紀錄，多出來的欄位由 WrPlay.rec 給（docs/design/records.md「寫字紀錄」）。
   闖關打怪獸（第 2 步，writing-v3.md 第 7 節）：選「主題遊戲」時，play.js 的 sceneStart 交給 WrPlay.gameStart、endItem 之後交給 WrPlay.beat（檔案最後一段）。
   用到 play.js、writing.js 的名稱：G、lapTime、drawBar、endItem、speak、promptOf、speakerSvg、speakerStyle、sfx、
   partTiles、tileHtml、wrZhuyinHtml、wrMaskZy、wrPickMi；闖關另用 showScene、showPartners、partnerKids、teamHtml、kidBy、kidShow、
   nextItem、finish、interleaveLists、splitKey、lessonName、SCENE_MS、SCENE_MISS、TABLET，都是出題時才呼叫。
   ========================================================= */
window.WrPlay = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const TOL_UP = {loose: "mid", mid: "strict", strict: "strict"};   /* 描寫自動嚴一級（6-2） */
  const STUCK = 3;   /* 同一筆錯幾次以後一直亮著（5-3） */
  const INK_N = 12;  /* 紀錄的筆跡每一筆取幾個點（records.md「筆跡」：一題約 1 千字） */
  const HEART = "M12 21s-7-4.6-9.5-9C.8 8.6 2.6 4.5 6.4 4.5c2.1 0 3.4 1.2 5.6 3.4 2.2-2.2 3.5-3.4 5.6-3.4 3.8 0 5.6 4.1 3.9 7.5C19 16.4 12 21 12 21z";
  const INTRO = {W1: "看注音，在格子裡寫出國字。", W2: "聽聽看，在格子裡寫出這個字。", W3: "看拆開的部件，在格子裡寫出組成的字。", W4: "看被遮住一部分的字，在格子裡寫出完整的字。",
    W5: "先聽聽看、看看這個字的語詞，按「開始寫」，再照著格子裡淡淡的字描。", W6: "先聽聽看、看看這個字的語詞，按「開始寫」，再看著旁邊的字，在格子裡寫。",
    W7: "先聽聽看、看看這個字的語詞，按「開始寫」；字會出現一下就遮住，記住它的樣子再寫，寫好了打開來比一比。"};
  const teach = () => isTeach(G.goal);
  const MODE_HOW = {
    free: "寫好了按「寫好了」，看看標準字和愛心。",
    trace: "照著淡淡的字，一筆一筆照筆順描；描錯會跳紅色 ✘，再描一次。",
    order: "一筆一筆照筆順寫；寫錯會跳紅色 ✘，正確的那一筆會亮起來，再寫一次。"
  };
  const intro = () => (INTRO[G.goal] || "") + MODE_HOW[G.wr.mode];
  const sec = ms => Math.round(ms / 100) / 10;
  const ptsAttr = pts => (pts.length === 1 ? [pts[0], [pts[0][0] + .5, pts[0][1] + .5]] : pts).map(p => p.join(",")).join(" ");
  const hearts = n => `<div class="wrhearts" role="img" aria-label="${n} 顆愛心">${Array.from({length: 5}, (_, i) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="${i < n ? "on" : "off"}" d="${HEART}"/></svg>`).join("")}</div>`;
  let cur = null, live = null, anim = 0, animT = 0;
  const std = () => Strokes.each(cur.c) || [];
  const tracks = () => Strokes.track(cur.c) || [];
  const $p = s => document.querySelector("#pBody " + s);

  /* ---------- 出一題 ---------- */
  function item(it){
    lapTime(it.kid);
    const b = splitKey(it.k)[0], w = G.wr;
    Object.assign(it, {b, w: it.w ?? wordOf(it.c, b)});
    if(G.goal === "W4" && it.mi === undefined) it.mi = wrPickMi(it.c);
    if(G.goal === "W3" && !it.tiles) it.tiles = shuffle(partTiles(it.c, G.useStrokes)).map(tileHtml).join("");
    const now = performance.now();
    cur = {c: it.c, it, mode: w.mode, strokes: [], tools: new Set(), shownAt: now, firstAt: null, tries: [], used: {trace: false, next: 0},
      res: null, k: 0, acc: [], errs: [], alarms: [], busy: false, lastBad: null, fixing: false, erase: false};
    if(cur.mode !== "free" && !tracks().length) cur.mode = "free";   /* 沒有書寫軌跡：這一題改成寫完再檢查 */
    cur.tol = cur.mode === "trace" || G.goal === "W5" ? TOL_UP[w.tol] : w.tol;   /* 描寫自動嚴一級 */
    cur.pre = cur.mode !== "free" && !!w.pre;
    cur.ruler = w.hints.includes("ruler") && G.goal !== "W5" && cur.mode !== "trace" && !!(typeof RulerCell !== "undefined" && RulerCell.blocks(cur.c, true));
    Object.assign(cur.used, {look: 0});
    cur.peek = G.goal === "W7";   /* 遮擋書寫：範字還沒遮住（這時候不能寫） */
    G.cur = {it, b, opts: [], wrong: 0, firstPick: null, firstSec: null, shown: [], hintPos: 0, teacher: 0, reads: new Set(), t0: now, tShown: now, done: false, wr: cur};
    drawBar(it);
    if(teach()) return stim(it);
    begin();
  }
  /* 開始寫：出現格子（教學模式在按「開始寫」以後）；開始寫秒數、寫完秒數從這時候算 */
  function begin(){
    const it = cur.it, now = performance.now();
    cur.shownAt = now; G.cur.tShown = now;
    $("#pBody").innerHTML = `<div class="wrq">${promptHtml(it)}<div class="wrmain">${padHtml()}${toolsHtml()}</div></div>`;
    bindPad(); bindTools(); paint();
    if(cur.mode !== "free") startStrokes();
    status();
    if(G.goal === "W2") speak(promptOf(it));   /* 聽音寫字一出題就唸 */
    if(G.goal === "W7") look();
  }
  /* 教學模式的刺激配對提示（10-2）：唸語詞（「考試的試」），出現語詞（這個字標顏色）和延伸造詞，學生按「開始寫」 */
  const wordHtml = (it, cls = "") => `<p class="wrstimw ${cls}" lang="zh-Hant">${it.w ? [...it.w].map(ch => ch === it.c ? `<b>${esc(ch)}</b>` : esc(ch)).join("") : `<b>${esc(it.c)}</b>`}</p>`;
  function stim(it){
    const more = wrMoreWords(it.c, it.w);
    $("#pBody").innerHTML = `<div class="wrstim">
      <div class="wrstimrow">${wordHtml(it)}<button class="speaker"${speakerStyle()} id="wpSay" aria-label="再聽一次">${speakerSvg()}</button></div>
      ${more.length ? `<p class="wrstimx">還可以說：${more.map(x => `<span>${esc(x)}</span>`).join("")}</p>` : ""}
      <button class="go" id="wpStart">開始寫</button></div>`;
    const say = () => speak(promptOf(it));
    $p("#wpSay").onclick = say;
    const go = $p("#wpStart");
    go.onclick = () => { if(cur.it === it){ go.disabled = true; begin(); } };
    say(); go.focus();
  }
  /* 範字：教育部筆畫畫的標準字（沒有筆畫的字用楷書字型） */
  const modelHtml = () => { const s = std(); return s.length ? `<svg class="std wrmodel" viewBox="0 0 512 512" aria-label="範字">${s.map(d => `<path d="${d}"/>`).join("")}</svg>` : `<span class="wrstdch wrmodel">${esc(cur.c)}</span>`; };
  /* 描寫（W5）：格子裡一直有淡淡的字（一筆一筆檢查時 startStrokes 會再畫一次）；沒有筆畫的字用楷書字型 */
  function paint(){
    if(G.goal !== "W5") return;
    const s = std(), g = $p("#wpGhost");
    if(g) g.innerHTML = s.length ? s.map(d => `<path d="${d}"/>`).join("") : `<text x="256" y="256" class="ghostch">${esc(cur.c)}</text>`;
  }
  /* 遮擋書寫（W7）：範字看 G.wr.look 秒就遮住，這時候才能寫；「再看一次」再看同樣秒數（記在用到的提示） */
  function look(){
    const c = cur, box = $p("#wpModel"); if(!box) return;
    c.peek = true; clearTimeout(c.peekT);
    box.innerHTML = modelHtml();
    status(`看清楚這個字，${G.wr.look} 秒後會遮住。`);
    c.peekT = setTimeout(() => {
      if(cur !== c || !G || !G.cur || G.cur.wr !== c) return;
      c.peek = false; cover();
      if(!c.used.look){ c.shownAt = performance.now(); G.cur.tShown = c.shownAt; }
      status();
    }, G.wr.look * 1000);
  }
  function cover(){
    const box = $p("#wpModel"); if(!box) return;
    box.innerHTML = `<div class="wrcover" aria-label="範字遮住了">？</div><button class="ghost" id="wpLook">再看一次</button>`;
    $p("#wpLook").onclick = () => { if(cur.res || live || cur.busy) return; cur.used.look++; look(); };
  }
  /* 題目（同紙筆 writing.js 的 wrShow）；看注音、聽音有喇叭（看部件、看遮擋唸出來就是答案，不放） */
  function promptHtml(it){
    const g = G.goal;
    const body = g === "W1" ? `<div class="wword zy">${wrZhuyinHtml(it)}</div>`
      : g === "W3" ? `<div class="pieces big" aria-label="拆開的部件">${it.tiles}</div>`
      : g === "W4" ? `<div class="wmaskq">${wrMaskZy(it, G.useStrokes, "big")}</div>`
      : g === "W6" ? `<div class="wrmodelbox">${modelHtml()}</div>${wordHtml(it, "small")}`
      : g === "W7" ? `<div class="wrmodelbox" id="wpModel">${cur.peek ? modelHtml() : ""}</div>${wordHtml(it, "small")}`
      : g === "W5" ? wordHtml(it) : "";
    const spk = g === "W1" || g === "W2" || teach() ? `<button class="speaker"${speakerStyle()} id="wpSpk" aria-label="${g === "W1" ? "唸題目" : "再聽一次"}">${speakerSvg()}</button>` : "";
    return `<div class="wrprompt">${body}${spk}</div>`;
  }
  function padHtml(){
    return `<div class="wrpadbox">${typeof RulerCell !== "undefined" ? RulerCell.html(cur.c, {ruler: cur.ruler}) : ""}
      <svg class="wrpad" id="wpPad" viewBox="0 0 512 512" aria-label="寫字的格子">
        <g class="ghost" id="wpGhost"></g><g class="fill" id="wpFill"></g><g class="hint" id="wpHint"></g><g class="ink" id="wpInk"></g><g class="fx" id="wpFx"></g>
      </svg></div>`;
  }
  function toolsHtml(){
    const h = G.wr.hints, free = cur.mode === "free";
    return `<div class="wrside"><div class="wrtools">
      ${free ? `<button class="go" id="wpDone">寫好了</button>` : ""}
      <button class="ghost" id="wpUndo">擦掉一筆</button>
      ${free ? `<button class="ghost" id="wpClear">全部擦掉</button>` : ""}
      ${free && h.includes("trace") && !teach() && std().length ? `<button class="ghost" id="wpTrace" aria-pressed="false">描寫範字</button>` : ""}
      ${h.includes("next") && (free ? std().length : tracks().length) ? `<button class="ghost" id="wpNext">提示下一筆</button>` : ""}
    </div><p class="wrstatus" id="wpStatus" aria-live="polite"></p></div>`;
  }
  function status(msg){
    const el = $p("#wpStatus"); if(!el) return;
    if(msg) return void (el.textContent = msg);
    const n = tracks().length;
    el.textContent = cur.mode === "free"
      ? (G.wr.mode !== "free" ? "這個字沒有筆順資料，自己寫，寫好了按「寫好了」。" : cur.tries.length ? `再寫一次（第 ${cur.tries.length + 1} 次）。寫好了按「寫好了」。` : "寫好了按「寫好了」。")
      : cur.busy ? "這一筆不對，再寫一次。" : `寫第 ${cur.k + 1} 筆（共 ${n} 筆）${cur.errs[cur.k] && cur.errs[cur.k].length >= STUCK ? "，照著亮的地方寫" : ""}。`;
  }

  /* ---------- 寫字：只認第一隻手指（或筆），用過觸控筆以後不收手指（手掌）；同試寫頁 write-check.html ---------- */
  function bindPad(){
    const pad = $p("#wpPad");
    const pt = e => { const r = pad.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 5120) / 10, Math.round((e.clientY - r.top) / r.height * 5120) / 10]; };
    pad.addEventListener("pointerdown", e => {
      if(!cur || cur.res || live || cur.busy || G.cur.done) return;
      if(cur.peek) return status("等字遮住了再寫。");   /* 遮擋書寫：範字還看得到 */
      if(e.pointerType === "mouse" && e.button !== 0) return;
      if(cur.erase){ e.preventDefault(); return eraseAt(pt(e)); }   /* 遮擋書寫訂正：點哪一筆就擦掉哪一筆 */
      if(e.pointerType === "touch" && cur.tools.has("pen")) return;
      e.preventDefault();
      try { pad.setPointerCapture(e.pointerId); } catch(err){}
      const el = document.createElementNS(NS, "polyline");
      $p("#wpInk").appendChild(el);
      live = {id: e.pointerId, pts: [pt(e)], el};
      el.setAttribute("points", ptsAttr(live.pts));
      cur.tools.add(e.pointerType || "mouse");
      if(cur.firstAt === null) cur.firstAt = performance.now();
      if(cur.mode !== "free"){ cur.lastBad = null; showPre(); }
      else $p("#wpHint").innerHTML = "";   /* 提示下一筆：開始寫就收起來 */
    });
    pad.addEventListener("pointermove", e => {
      if(!live || e.pointerId !== live.id) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];   /* 畫面更新之間的每一個點（寫得快時才不會變成折線） */
      for(const ev of evs.length ? evs : [e]){
        const p = pt(ev), q = live.pts[live.pts.length - 1];
        if(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1.5) live.pts.push(p);
      }
      live.el.setAttribute("points", ptsAttr(live.pts));
    });
    const end = e => {
      if(!live || e.pointerId !== live.id) return;
      const l = live; live = null;
      /* 只點一下（筆跡不到格子的 1.5%）多半是不小心碰到，不算一筆 */
      if(l.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - l.pts[i][0], q[1] - l.pts[i][1]), 0) < 8){ l.el.remove(); if(cur.mode !== "free") showPre(); return; }
      if(cur.mode !== "free") return stroke(l.pts, l.el);
      cur.strokes.push(l.pts);
    };
    pad.addEventListener("pointerup", end);
    pad.addEventListener("pointercancel", end);
    pad.addEventListener("contextmenu", e => e.preventDefault());
  }
  function bindTools(){
    const on = (id, f) => { const b = $p("#" + id); if(b) b.onclick = f; };
    on("wpSpk", () => speak(promptOf(cur.it)));
    on("wpDone", done);
    on("wpUndo", undo);
    on("wpClear", () => { if(cur.res || live) return; cur.strokes = []; $p("#wpInk").innerHTML = $p("#wpHint").innerHTML = ""; });
    on("wpTrace", () => {   /* 描寫範字：淡淡的標準字（再按一次收起來） */
      const b = $p("#wpTrace"), show = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", show); b.classList.toggle("on", show);
      if(show) cur.used.trace = true;
      $p("#wpGhost").innerHTML = show ? std().map(d => `<path d="${d}"/>`).join("") : "";
    });
    on("wpNext", hintNext);
  }
  function undo(){
    if(cur.res || live || cur.busy) return;
    if(cur.mode === "free"){ if(!cur.strokes.length) return; cur.strokes.pop(); $p("#wpInk").lastChild && $p("#wpInk").lastChild.remove(); return; }
    if(!cur.acc.length) return;
    const last = cur.acc.pop();
    cur.k = last.k;
    const g = cur.mode === "trace" ? $p("#wpFill") : $p("#wpInk");
    if(g.lastChild) g.lastChild.remove();
    showPre(); status();
  }
  /* 提示下一筆：自己寫照標準字，學生已經寫了幾筆就亮下一筆（橘色，開始寫就收起來）；描寫、筆順練習亮下一筆並走一次筆順 */
  function hintNext(){
    if(cur.res || cur.busy) return;
    cur.used.next++;
    if(cur.mode !== "free") return showHint();
    const s = std(); if(!s.length) return;
    $p("#wpHint").innerHTML = `<path d="${s[Math.min(cur.strokes.length, s.length - 1)]}"/>`;
  }

  /* ---------- 自己寫：按「寫好了」判斷 ---------- */
  function done(){
    if(cur.res || live || G.cur.done) return;
    if(!cur.strokes.length) return status("還沒有寫喔，寫好了再按「寫好了」。");
    const now = performance.now(), gc = G.cur;
    const r = tracks().length ? Handwriting.score(cur.c, cur.strokes, cur.tol) : null;
    const t = {strokes: cur.strokes, res: r, firstAt: cur.firstAt, doneAt: now};
    cur.tries.push(t);
    if(gc.firstSec === null) gc.firstSec = sec(now - gc.tShown);
    const ok = !r || r.correct;   /* 程式不能判斷：請老師看，這一題就結束 */
    if(r && !r.correct) gc.wrong++;
    const more = !ok && cur.tries.length <= G.wr.retry;
    cur.res = t;
    if(r) (r.correct ? sfx.right : sfx.wrong)();
    showResult(t, more, () => {
      if(more && G.goal === "W7") return fix();
      if(more){ cur.res = null; cur.strokes = []; cur.firstAt = null; reset(); return; }
      endItem(ok, ok ? sec(now - gc.tShown) : null, gc.wrong > 0);
    });
  }
  /* 再寫一次：格子清空，題目留著 */
  function reset(){
    const it = cur.it;
    $("#pBody").innerHTML = `<div class="wrq">${promptHtml(it)}<div class="wrmain">${padHtml()}${toolsHtml()}</div></div>`;
    bindPad(); bindTools(); paint(); if(G.goal === "W7") cover(); status();
  }
  /* 遮擋書寫的訂正（11-1）：範字打開，格子留著剛剛寫的；學生按「擦掉某一筆」再點那一筆擦掉，照著範字重寫（不判斷）；
     按「訂正好了」就蓋起來再寫一次（reset） */
  function fix(){
    const last = cur.tries[cur.tries.length - 1];
    Object.assign(cur, {res: null, fixing: true, erase: false, peek: false, strokes: last.strokes.map(st => st.slice())});
    $("#pBody").innerHTML = `<div class="wrq">${promptHtml(cur.it)}<div class="wrmain">${padHtml()}<div class="wrside"><div class="wrtools">
      <button class="go" id="wpFixed">訂正好了</button><button class="ghost" id="wpErase" aria-pressed="false">擦掉某一筆</button>
      </div><p class="wrstatus" id="wpStatus" aria-live="polite"></p></div></div></div>`;
    $p("#wpModel").innerHTML = modelHtml();
    bindPad(); bindTools(); drawInk();
    $p("#wpErase").onclick = () => setErase(!cur.erase);
    $p("#wpFixed").onclick = () => {
      if(live) return;
      Object.assign(cur, {fixing: false, erase: false, strokes: [], firstAt: null});
      reset(); status("蓋起來了，憑記憶再寫一次。寫好了按「寫好了」。");
    };
    status("和範字比一比。按「擦掉某一筆」，再點寫錯的那一筆，照著範字重寫；寫好了按「訂正好了」。");
  }
  const drawInk = () => { $p("#wpInk").innerHTML = cur.strokes.map(st => `<polyline points="${ptsAttr(st)}"/>`).join(""); };
  function setErase(on){
    cur.erase = on;
    const b = $p("#wpErase"); if(b){ b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); }
    if(on) status("點寫錯的那一筆，把它擦掉。");
  }
  /* 點的地方離哪一筆最近（格子的 7% 以內）就擦掉那一筆 */
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  function eraseAt(p){
    let best = -1, bd = 36;
    cur.strokes.forEach((st, i) => st.forEach((q, k) => { const d = segDist(p, st[Math.max(0, k - 1)], q); if(d < bd){ bd = d; best = i; } }));
    if(best < 0) return status("點在要擦掉的那一筆上。");
    cur.strokes.splice(best, 1); drawInk(); setErase(false);
    status("照著範字，把這一筆重寫。寫好了按「訂正好了」。");
  }
  /* 結果：學生看到對錯、愛心、標準字（沒寫對的筆紅色、少寫的筆橘色）和自己寫的（對齊到標準字，錯的筆紅色、多寫紫色）；
     遮擋書寫是「打開比較」（11-1）：不標哪一筆錯，學生自己比 */
  function showResult(t, more, next){
    const r = t.res, s = std(), c = cur.c, ccc = G.goal === "W7", ok = r && r.correct;
    const bad = new Set(r ? r.per.filter(p => p.j >= 0 && !p.ok).map(p => p.j) : []), miss = new Set(r ? r.missing : []);
    const T = r && r.T, tf = p => T ? [T.ax * p[0] + T.bx, T.ay * p[1] + T.by] : p;
    const mine = s.map(d => `<path d="${d}"/>`).join("") + t.strokes.map((st, i) => {
      const p = r && r.per[i], cls = ccc ? "plain" : !r ? "ok" : p.j < 0 ? "extra" : p.ok ? "ok" : "bad";
      return `<polyline class="${cls}" points="${ptsAttr(st.map(tf))}"/>`;
    }).join("");
    const verdict = !r ? "寫好了！請老師看看" : ok ? "寫對了！" : ccc ? (more ? "打開來比一比，哪裡不一樣？等一下訂正" : "打開來比一比，記住它的樣子") : more ? "看看標準字，再寫一次" : "看看標準字，記住它的樣子";
    const legend = !r || ok || ccc ? "" : `<p class="wrlegend"><i style="background:#c0392b"></i>沒寫對${miss.size ? '<i style="background:#f39c12"></i>少寫' : ""}${t.strokes.some((_, i) => r.per[i].j < 0) ? '<i style="background:#8e44ad"></i>多寫' : ""}</p>`;
    result(`<p class="wrverdict ${ok ? "ok" : r ? "no" : ""}">${verdict}</p>${r ? hearts(r.hearts) : ""}
      <div class="wrcmp">${stdFig(s, j => ok || ccc ? "" : miss.has(j) ? "miss" : bad.has(j) ? "bad" : "")}
        <figure><svg class="mine" viewBox="0 0 512 512">${mine}</svg><figcaption>你寫的</figcaption></figure></div>${legend}`,
      more ? (ccc ? "訂正" : "再寫一次") : "下一題", next);
  }
  const stdFig = (s, cls) => `<figure>${s.length ? `<svg class="std" viewBox="0 0 512 512">${s.map((d, j) => `<path d="${d}" class="${cls(j)}"/>`).join("")}</svg>` : `<span class="wrstdch">${esc(cur.c)}</span>`}<figcaption>標準字${s.length ? ` <button class="linkbtn" id="wpAnim">看筆順</button>` : ""}</figcaption></figure>`;
  function result(html, label, next){
    cancelAnimationFrame(anim); clearTimeout(cur.peekT);
    const main = $p(".wrmain");
    main.innerHTML = `<div class="wrres">${html}<button class="go" id="wpGo">${label}</button></div>`;
    if(teach()) speak(promptOf(cur.it));   /* 教學模式：寫完再唸一次語詞（10-2；語詞一直在左邊） */
    const mb = $p("#wpModel"); if(mb) mb.innerHTML = modelHtml();   /* 遮擋書寫：打開比較 */
    const go = $p("#wpGo");
    go.onclick = () => { go.disabled = true; clearInterval(animT); next(); };
    go.focus();
    const a = $p("#wpAnim"); if(a) a.onclick = playOrder;
  }
  /* 看筆順：標準字一筆一筆出現（藍色是正在寫的那一筆） */
  function playOrder(){
    const ps = [...document.querySelectorAll("#pBody .wrres svg.std path")];
    clearInterval(animT);
    ps.forEach(p => p.classList.add("hide"));
    let k = 0;
    animT = setInterval(() => {
      if(k > 0) ps[k - 1].classList.remove("now");
      if(k >= ps.length) return clearInterval(animT);
      ps[k].classList.remove("hide"); ps[k].classList.add("now"); k++;
    }, 600);
  }

  /* ---------- 描寫練習、筆順練習：寫一筆就檢查（同試寫頁 write-practice.js） ---------- */
  function startStrokes(){
    cur.errs = tracks().map(() => []);
    $p("#wpGhost").innerHTML = cur.mode === "trace" ? std().map(d => `<path d="${d}"/>`).join("") : "";
    showPre();
  }
  /* 第 k 筆的提示畫在哪裡：筆順練習照前面寫對的筆，提示跟著學生的字（Handwriting.frame，2026-12-21） */
  function place(k, cls = ""){
    const d = std()[k], tr = tracks()[k], T = cur.mode === "order" && Handwriting.frame(cur.c, k, cur.acc);
    const path = `<path${cls ? ` class="${cls}"` : ""} d="${d}"/>`;
    if(!T) return {path, tr};
    const m = [1 / T.ax, 0, 0, 1 / T.ay, -T.bx / T.ax, -T.by / T.ay].map(v => +v.toFixed(4)).join(" ");
    return {path: `<g transform="matrix(${m})">${path}</g>`, tr: tr.map(([x, y]) => [(x - T.bx) / T.ax, (y - T.by) / T.ay])};
  }
  /* 寫之前要亮什麼：錯 3 次以上的那一筆一直亮著（加起筆點）；老師開了「亮下一筆」就淡淡亮出下一筆 */
  function showPre(){
    cancelAnimationFrame(anim);
    const h = $p("#wpHint"); if(!h) return;
    h.innerHTML = "";
    if(cur.k >= std().length || !cur.errs[cur.k]) return;
    if(cur.errs[cur.k].length >= STUCK){ const p = place(cur.k); h.innerHTML = `${p.path}<circle r="14" cx="${p.tr[0][0]}" cy="${p.tr[0][1]}"/>`; }
    else if(cur.pre) h.innerHTML = place(cur.k, "pre").path;
  }
  /* 提示那一筆：亮成橘色，小圓點從起筆沿著筆畫走一次，再回到起筆停著 */
  function showHint(){
    const k = cur.k;
    if(!tracks()[k] || !std()[k]) return;
    const p = place(k), tr = p.tr;
    $p("#wpHint").innerHTML = `${p.path}<circle r="14" cx="${tr[0][0]}" cy="${tr[0][1]}"/>`;
    const dot = $p("#wpHint circle"), seg = [0];
    for(let i = 1; i < tr.length; i++) seg.push(seg[i - 1] + Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][1] - tr[i - 1][1]));
    const L = seg[seg.length - 1], dur = 500 + L * 1.5, t0 = performance.now();
    cancelAnimationFrame(anim);
    const step = now => {
      if(!dot.isConnected) return;
      const d = Math.min(1, (now - t0) / dur) * L;
      let i = 1; while(i < seg.length - 1 && seg[i] < d) i++;
      const r = seg[i] > seg[i - 1] ? (d - seg[i - 1]) / (seg[i] - seg[i - 1]) : 0;
      dot.setAttribute("cx", tr[i - 1][0] + (tr[i][0] - tr[i - 1][0]) * r);
      dot.setAttribute("cy", tr[i - 1][1] + (tr[i][1] - tr[i - 1][1]) * r);
      if(d < L) anim = requestAnimationFrame(step);
      else setTimeout(() => { dot.setAttribute("cx", tr[0][0]); dot.setAttribute("cy", tr[0][1]); }, 300);
    };
    anim = requestAnimationFrame(step);
  }
  function stroke(pts, el){
    const r = Handwriting.check(cur.c, cur.k, pts, cur.acc, cur.tol, {fixed: cur.mode === "trace"});
    if(!r){ el.remove(); return; }
    if(r.ok) return accept(pts, el);
    cur.errs[cur.k].push({error: r.error, wrote: r.wrote});
    G.cur.wrong++;
    cur.lastBad = {k: cur.k, pts};
    cur.busy = true;
    el.classList.add("bad");
    sfx.wrong();
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    $p("#wpFx").innerHTML = `<g><line x1="${cx - 50}" y1="${cy - 50}" x2="${cx + 50}" y2="${cy + 50}"/><line x1="${cx + 50}" y1="${cy - 50}" x2="${cx - 50}" y2="${cy + 50}"/></g>`;
    status();
    const c0 = cur;
    setTimeout(() => {
      if(cur !== c0 || !el.isConnected) return;
      el.remove(); $p("#wpFx").innerHTML = "";
      cur.busy = false;
      showHint(); status();
    }, 800);
  }
  function accept(pts, el){
    const k = cur.k;
    cur.acc.push({k, pts});
    if(cur.mode === "trace"){ el.remove(); $p("#wpFill").insertAdjacentHTML("beforeend", `<path d="${std()[k]}"/>`); }
    cur.k++; cur.lastBad = null;
    $p("#wpFx").innerHTML = "";
    if(cur.k >= tracks().length) return finishStrokes();
    showPre(); status();
  }
  function finishStrokes(){
    cancelAnimationFrame(anim);
    $p("#wpHint").innerHTML = "";
    const gc = G.cur, now = performance.now(), n = tracks().length, first = cur.errs.filter(e => !e.length).length, pct = Math.round(100 * first / n);
    cur.res = {n, first, pct, hearts: Handwriting.hearts(pct), doneAt: now};
    gc.firstSec = sec(now - gc.tShown);
    if(first === n) sfx.right();
    const s = std(), strokes = cur.acc.slice().sort((a, b) => a.k - b.k).map(a => a.pts);
    const T = cur.mode === "order" && (Handwriting.score(cur.c, strokes) || {}).T, tf = p => T ? [T.ax * p[0] + T.bx, T.ay * p[1] + T.by] : p;
    const mine = s.map(d => `<path d="${d}"/>`).join("") + cur.acc.map(a => `<polyline class="${cur.errs[a.k].length ? "bad" : "ok"}" points="${ptsAttr(a.pts.map(tf))}"/>`).join("");
    result(`<p class="wrverdict ok">${first === n ? "完成了！每一筆都一次就寫對！" : `完成了！一次就寫對 ${first} 筆，共 ${n} 筆`}</p>${hearts(cur.res.hearts)}
      <div class="wrcmp">${stdFig(s, j => cur.errs[j].length ? "bad" : "")}<figure><svg class="mine" viewBox="0 0 512 512">${mine}</svg><figcaption>你寫的</figcaption></figure></div>
      ${first === n ? "" : '<p class="wrlegend"><i style="background:#2e8b3d"></i>一次就寫對<i style="background:#c0392b"></i>寫錯過</p>'}`,
      "下一題", () => endItem(true, sec(now - gc.tShown), false));
  }

  /* ---------- 紀錄（play.js 的 endItem 把這些欄位加在最後面；欄位說明見 records.md「寫字紀錄」） ---------- */
  /* 筆跡：每一筆照長度平均取 INK_N 個點、座標取整數（0～512），寫法和軌跡檔一樣（"x y x y;x y …"） */
  function ink(strokes){
    return strokes.map(st => {
      const seg = [0];
      for(let i = 1; i < st.length; i++) seg.push(seg[i - 1] + Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]));
      const L = seg[seg.length - 1], out = [];
      for(let n = 0, i = 1; n < INK_N; n++){
        const d = L * n / (INK_N - 1);
        while(i < st.length - 1 && seg[i] < d) i++;
        const a = st[Math.max(0, i - 1)], b = st[i] || a, r = seg[i] > seg[i - 1] ? Math.min(1, (d - seg[i - 1]) / (seg[i] - seg[i - 1])) : 0;
        out.push(Math.round(a[0] + (b[0] - a[0]) * r) + " " + Math.round(a[1] + (b[1] - a[1]) * r));
      }
      return out.join(" ");
    }).join(";");
  }
  /* 沒寫對的部件：部件表第一層的名稱（筆畫範圍和部件數對得上才有名稱） */
  function partNames(c, ks){
    const L = Parts.layer(c, 1), rg = Strokes.ranges(c, 1);
    return ks.map(k => L && rg && L.parts.length === rg.length ? L.parts[k] : `第${k + 1}塊`);
  }
  function rec(gc){
    const x = gc.wr, free = x.mode === "free", t = x.tries[0], r = t && t.res;
    const used = [free ? "" : "check", x.used.trace ? "trace" : "", x.used.next ? "next" : "", x.used.look ? "look" : "", x.ruler ? "ruler" : "", x.pre ? "pre" : ""].filter(Boolean).map(hintName);
    const strokes = free ? (t ? t.strokes : []) : x.acc.slice().sort((a, b) => a.k - b.k).map(a => a.pts);
    const startAt = free ? t && t.firstAt : x.firstAt, doneAt = free ? t && t.doneAt : x.res && x.res.doneAt;
    return {
      choices: "", options: "", firstPick: "", errorType: "", layout: "pad",
      /* 第一次就答對：自己寫＝第一次按「寫好了」就寫對（程式不能判斷時空白）；描寫、筆順＝每一筆都一次就寫對（8-1） */
      firstCorrect: free ? (r ? r.correct : "") : x.errs.every(e => !e.length),
      wrongCount: gc.wrong, crossed: gc.wrong,
      hintLevel: "", hints: used.join("、"),
      wMode: x.mode,
      wOk: free && r ? r.correct : "", wTeacher: "",
      wErr: free ? (r ? r.errors.join(" ") : "") : [...new Set(x.errs.flat().map(e => e.error))].join(" "),
      wBadParts: free && r && r.badParts ? partNames(x.c, r.badParts).join(" ") : "",
      /* 四個百分率：自己寫是第一次按「寫好了」的；描寫、筆順只有綜合（一次就寫對的筆數 ÷ 總筆數，愛心從它換算） */
      wTotal: free ? (r ? r.pct.total : "") : x.res.pct, wStroke: free && r ? r.pct.stroke : "", wOrder: free && r ? r.pct.order : "", wStruct: free && r ? r.pct.struct : "",
      wTol: x.tol, wTool: [...x.tools].join(","),
      wStartSec: startAt ? sec(startAt - x.shownAt) : "", wDoneSec: doneAt ? sec(doneAt - x.shownAt) : "",
      wInk: ink(strokes),
      wLook: G.goal === "W7" ? x.used.look : ""   /* 遮擋書寫遮住以後學生按「再看一次」的次數（11-3；第一次看、打開比較、訂正不算） */
    };
  }

  /* ---------- 闖關打怪獸（寫字第 3 版練習版第 2 步，writing-v3.md 第 4、7 節；2026-12-21） ----------
     每位學生每幾個字一關（老師在第 4 步選，G.wr.lv：數字，預設 8；或 "lesson"＝全課生字，一課一關，題目照課次排在一起），
     最後剩不到半關的字併進前一關；每關一隻怪物，血量＝這一關的字數 × 5 顆愛心（data.js 的 WR_LEVELS）；
     大螢幕輪流有多位學生時大家合作打同一隻（每人各寫這一關的字）。每寫完一個字播一次場景（SCENE_MS），打掉這個字的愛心數（4-4 C）；
     一關寫完一律打倒（外星人剩的血、蛋糕高度照實際打到的），接著下一關；最後一關打倒後到結果畫面抽貼紙（同識字）。 */
  /* 這個字打掉幾顆愛心：自己寫取最好的一次（再寫一次寫得更好，打得更痛）；描寫、筆順練習是一次就寫對的筆畫比率換的愛心；
     程式不能判斷的字（沒有書寫軌跡）算 WR_NOTRACK_HEARTS 顆；什麼都沒寫 0 顆（播「再加油」） */
  function damage(gc){
    const x = gc.wr;
    if(x.mode !== "free") return x.res ? x.res.hearts : 0;
    const rs = x.tries.map(t => t.res);
    if(!rs.length) return 0;
    return rs.some(r => !r) ? WR_NOTRACK_HEARTS : Math.max(...rs.map(r => r.hearts));
  }
  const HIT = {ocean: "把大魚拉近了", space: "打中外星人", dino: "敲在恐龍蛋上", dessert: "疊上了蛋糕"};
  /* 全課生字：這一題是第幾課（照這次選的課次順序；只算有出題的課，從 0 算） */
  const lessonIdx = g => { const ks = [...new Set(g.queue.map(it => it.k))], order = g.lessons || [];
    ks.sort((a, b) => (order.indexOf(a) + 1 || 1e9) - (order.indexOf(b) + 1 || 1e9)); return it => ks.indexOf(it.k); };
  /* 分關：G.lv[第幾題]＝第幾關（從 0 算）。照字數：看這位學生寫到第幾個字，每 size 個字一關，最後剩不到半關（例如 8 個字一關剩 1～3 個）
     就併進前一關；全課生字：看這一題是第幾課。沿著題目順序不會變小，關卡一定連在一起 */
  function levels(g){
    const per = {}, seen = {}, size = g.wr && g.wr.lv, li = size === "lesson" ? lessonIdx(g) : null, n0 = +size || WR_LEVEL;
    g.queue.forEach(it => { per[it.kid] = (per[it.kid] || 0) + 1; });
    const count = n => { const full = Math.floor(n / n0), rem = n % n0; return Math.max(1, full + (rem && (!full || rem * 2 >= n0) ? 1 : 0)); };
    let lo = 0;
    g.lv = g.queue.map(it => { const j = seen[it.kid] = seen[it.kid] === undefined ? 0 : seen[it.kid] + 1;
      return lo = Math.max(lo, li ? li(it) : Math.min(Math.floor(j / n0), count(per[it.kid]) - 1)); });
    g.lvAll = g.lv[g.lv.length - 1] + 1;
  }
  /* 全課生字：每位學生的題目照課次排在一起（同一課裡的順序不變），多位學生再照原本的方式輪流 */
  function byLesson(g){
    const li = lessonIdx(g), lists = g.kids.map(c => g.queue.filter(it => it.kid === c).sort((a, b) => li(a) - li(b)));
    g.queue = lists.length > 1 && g.answer !== "oneround" ? interleaveLists(lists) : lists.flat();
  }
  const nameOf = code => { const k = kidBy(code); return k ? kidShow(k) : code; };
  /* 一關開始：換一隻新的怪物，停 SCENE_MS；平板的第 1 關不停（「是我，開始！」那一頁就是開始畫面，同識字） */
  function stage(g, l, then){
    const box = $("#pScene"), t = Themes.THEMES[g.theme], at = g.lv.indexOf(l), n = g.lv.filter(v => v === l).length, first = g.queue[at].kid;
    const mine = g.queue.filter((it, p) => g.lv[p] === l && it.kid === first).length;
    g.lvNow = l; g.lvHits = 0; g.blockHits = 0;
    box.innerHTML = `<div class="scenecap" id="sceneCap"></div><div class="scenehold"></div>`;
    g.scene = Scenes[g.theme](box.querySelector(".scenehold"), n * 5, g.prize, {write: true, left: n, stage: l < g.lvAll - 1});
    g.scene.setPlayer(first);
    $("#pProg").textContent = `第 ${l + 1} 關：寫完 ${mine} 個字就過關！`;
    if(TABLET && !l) return then();
    const ls = g.wr.lv === "lesson" ? splitKey(g.queue[at].k) : null;   /* 全課生字：寫出這一關是第幾課 */
    showScene(true, `第 ${l + 1} 關（共 ${g.lvAll} 關）${ls ? `・${lessonName(ls[0], ls[1])}` : ""}${g.game === "coop" ? "，大家一起：" : "："}${t.line}`, "", teamHtml(g, first));
    showPartners(partnerKids(g, first), "stand");
    setTimeout(() => { if(G === g && !g.over){ showScene(false); then(); } }, SCENE_MS);
  }
  function gameStart(then){
    const g = G;
    if(g.wr.lv === "lesson") byLesson(g);
    levels(g); g.hits = 0; g.doneN = 0;
    stage(g, 0, then);
  }
  /* 寫完一個字（play.js 的 endItem 已經把愛心加進 G.blockHits）：打怪物；這一關的最後一個字就打倒、到下一關或結束 */
  function beat(code){
    const g = G, l = g.lv[g.pos - 1], h = g.blockHits, cap = `${nameOf(code)}的 ${h} 顆愛心${HIT[g.theme]}！`;
    const left = g.lv.slice(g.pos).filter(v => v === l).length;
    g.blockHits = 0; g.lvHits += h;
    g.scene.setPlayer(code);
    if(!left) return win(g, code, l, h ? cap : "");
    if(h){ showScene(true, cap, code, teamHtml(g, code)); g.scene.hit(g.lvHits, left); }
    else { showScene(true, SCENE_MISS[g.theme], code, teamHtml(g, code)); g.scene.miss(left); }
    showPartners(partnerKids(g, code), h ? "hit" : "miss");
    setTimeout(() => { if(G === g && !g.over){ showScene(false); nextItem(); } }, SCENE_MS);
  }
  function win(g, code, l, cap){
    const last = l >= g.lvAll - 1, t = Themes.THEMES[g.theme];
    if(last) g.winning = true;
    showScene(true, last ? (g.game === "coop" ? t.coopWin : `${nameOf(code)} ${t.winBanner}`) : `${cap}第 ${l + 1} 關過關！`, g.game === "coop" ? "" : code, teamHtml(g, code));
    showPartners(partnerKids(g, code), "hit");
    const r = g.scene.win(g.lvHits);
    setTimeout(() => { if(G === g && !g.over) sfx.fanfare(); }, r.bannerAt);
    setTimeout(() => { if(G !== g || g.over) return; if(last) finish(); else stage(g, l + 1, nextItem); }, r.delay);
  }
  return {item, intro, rec, ink, damage, gameStart, beat, levels};   /* levels 給自動檢查（docs/scripts/write-online.js）看分關 */
})();
