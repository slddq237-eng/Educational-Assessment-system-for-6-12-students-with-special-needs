/* =========================================================
   識字評量的線上書寫作答 window.WrPlay（寫字第 3 版練習版第 1 步，2026-12-21；docs/plans/writing-v3.md 第 7 節）
   設定第 1 步選了「線上書寫」（data.js 的 isWrOnline），按「開始」時才和 shared/handwriting.js 一起下載（play.js 的 wrLoad）。
   play.js 的 newItem 看到 G.wr 就交給 WrPlay.item：左邊是題目（同紙筆的 writing.js：看注音、聽音、看部件、看遮擋），
   中間是寫字的格子（字形尺：格子依字的結構分區上淡色，同考卷的 shared/ruler-cell.js；沒開或這個字沒有分區就畫十字格），旁邊是按鈕。
   四種模式（設定第 1 步，2026-12-23 維護者決定，docs/plans/writing-modes.md）：默寫（W1～W4，題目同上）和三種教學模式——
     描寫（W5，格子裡淡淡的字照著描，寬鬆度嚴一級）、抄寫（W6，範字放在格子旁邊）、
     遮擋書寫（W7，CCC＝Cover-Copy-Compare，2026-12-23 維護者選 11-1～11-4）：看範字 G.wr.look 秒 → 遮住 → 憑記憶寫 → 按「寫好了」打開比較（和其他模式一樣標出沒寫對、少寫、多寫的筆）→
       寫錯了蓋起來再寫一次（G.wr.retry 次，最少 1 次）；寫對就下一題。看範字的時候格子上倒數 3、2、1（countHtml），不能寫。（2026-12-24 維護者決定拿掉「訂正」）
       遮住時可以按「再看一次」，次數記在紀錄的「看範字次數」（wLook）；遮擋書寫沒有一筆一筆檢查；
     教學模式每一題先播語詞、出現語詞（這個字標顏色）和延伸造詞（writing.js 的 wrMoreWords），按「開始寫」才出現格子；寫的時候格子左邊不放語詞，只留喇叭（2026-12-23 維護者決定：遮擋書寫遮住後語詞會洩漏答案）；
       寫完看標準字時再唸一次語詞、語詞出現在左邊。
   兩種檢查方式（G.wr.mode：第 4 步提示「一筆一筆檢查」有沒有勾，data.js 的 wrMode）：
     寫完再檢查（free）：寫完按「寫好了」，Handwriting.score 判斷；看標準字、對照自己寫的（錯的筆標紅色）和愛心（4-2，每 20% 一顆）。
       學生看到的對錯、愛心照第 4 步「看筆畫和筆順」有沒有選（G.wr.full，2026-12-30 維護者決定）：由 shown 決定，紀錄一律用 Handwriting.score 的結果。
       寫錯了照老師選的（7-2）：看答案就下一題，或看答案再寫一次（最多 1～3 次）。提示：提示下一筆（7-3）；默寫沒有描寫範字（2026-12-24 拿掉，要描就用描寫模式）。
       沒有教育部書寫軌跡的字：程式不能判斷，寫完顯示「請老師看」，紀錄的程式判斷空白（records.md）。
     一筆一筆檢查（描寫是 trace，其他模式是 order）：寫一筆就檢查，規則同試寫頁的 write-practice.js（writing-v3.md 第 6 節）：
       寫錯跳紅色 ✘、那一筆不算、正確的那一筆亮起來；同一筆錯 3 次以後一直亮著；全部寫完看愛心（一次就寫對的筆數）。
       沒有書寫軌跡的字不能一筆一筆檢查，這一題改成寫完再檢查（紀錄的「檢查方式」記寫完再檢查）。
   一題做完交給 play.js 的 endItem 存紀錄，多出來的欄位由 WrPlay.rec 給（docs/design/records.md「寫字紀錄」）。
   闖關打怪獸（第 2 步，writing-v3.md 第 7 節）：選「主題遊戲」時，play.js 的 sceneStart 交給 WrPlay.gameStart、endItem 之後交給 WrPlay.beat（檔案最後一段）。
   用到 play.js、writing.js 的名稱：G、lapTime、drawBar、endItem、speak、promptOf、speakerSvg、speakerStyle、sfx、
   partTiles、tileHtml、wrZhuyinHtml、wrMaskZy、wrPickMi；闖關另用 showScene、showPartners、partnerKids、teamHtml、kidBy、kidShow、
   nextItem、finish、SCENE_MS、SCENE_MISS、TABLET，都是出題時才呼叫。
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
  /* 按鈕圖示（2026-12-31 維護者決定，學生看不太懂按鈕的字）：圖示放在文字左邊、文字保留；自己畫的，沒有授權問題。
     undo 返回箭頭、clear 垃圾桶、next 小燈泡、done 打勾、look 眼睛、start 鉛筆。樣式見 index.html 的 .wric */
  const ICONS = {
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    clear: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>',
    next: '<path d="M9 18h6M10 21h4"/><path class="lit" d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    done: '<path d="M4 12.5l5.5 5.5L20 6.5"/>',
    look: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    start: '<path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 2.9 0l.6.6a2 2 0 0 1 0 2.9L8.5 19z"/><path d="M14 6.5l3.5 3.5"/>'
  };
  const icon = (id, text) => `<span class="wric"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${text}</span>`;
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
    cur = {c: it.c, it, mode: w.mode, strokes: [], tools: new Set(), shownAt: now, firstAt: null, tries: [], used: {next: 0},
      res: null, k: 0, acc: [], errs: [], alarms: [], busy: false, lastBad: null};
    if(cur.mode !== "free" && !tracks().length) cur.mode = "free";   /* 沒有書寫軌跡：這一題改成寫完再檢查 */
    cur.tol = cur.mode === "trace" || G.goal === "W5" ? TOL_UP[w.tol] : w.tol;   /* 描寫自動嚴一級 */
    cur.pre = cur.mode !== "free" && !!w.pre;
    cur.ruler = w.hints.includes("ruler") && G.goal !== "W5" && cur.mode !== "trace" && !!(typeof RulerCell !== "undefined" && RulerCell.blocks(cur.c, true));
    Object.assign(cur.used, {look: 0});
    cur.peek = G.goal === "W7";   /* 遮擋書寫：範字還沒遮住（這時候不能寫） */
    G.cur = {it, b, opts: [], wrong: 0, firstPick: null, firstSec: null, shown: [], hintPos: 0, teacher: 0, reads: new Set(), t0: now, tShown: now, done: false, wr: cur};
    drawBar(it); lock(false);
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
    fit();
  }
  /* 寫字的格子和頁面高度（2026-12-24 維護者用 iPad 發現兩個問題，影片一格一格看）：
     1. 每寫一筆整個版面往旁邊跳一下再跳回來：格子大小原本是樣式的 height:min(100%,…)＋aspect-ratio，旁邊的字（第幾筆）一變，
        Safari 重新排版時會有一瞬間算不到格子的寬度。所以格子的寬、高一律由這裡算好寫成固定的 px。
     2. 頁面跟著筆或手掌上下滑：畫面比螢幕高（平板直拿的抄寫、遮擋書寫、看遮擋；舊 Safari 的 100vh）就能捲動。
        所以寫字時頁面高度照實際看得到的高度，格子縮小到放得下，再用 lock 關掉觸控捲動；看標準字、看語詞的畫面不關。
        格子縮到最小還放不下（很小的手機）就不關，不然按不到下面的按鈕 */
  function lock(on){ $("#play").classList.toggle("wrlock", on); if(!on){ const p = document.querySelector("#play .play"); p.style.height = p.style.minHeight = ""; } }
  function fit(){
    const box = $p(".wrpadbox"), side = $p(".wrside"), q = $p(".wrq"); if(!box || !side) return;
    lock(false); window.scrollTo(0, 0);
    const vh = document.documentElement.clientHeight, vw = window.innerWidth, p = document.querySelector("#play .play");
    p.style.height = vh + "px"; p.style.minHeight = "0";
    const put = w => { box.style.width = box.style.height = Math.max(0, Math.floor(w)) + "px"; };
    put(0);   /* 先縮成 0，量到的才是題目以外真正剩下的高度 */
    let w = layoutIs("stack") ? Math.min(vw * .94, 640) : Math.min(q.clientHeight, vw * .52, 640);
    w = Math.max(220, w); put(w);
    const over = () => Math.max(box.getBoundingClientRect().bottom, side.getBoundingClientRect().bottom) + 18 - vh;   /* 18：畫面下方留白（.play 的 padding） */
    for(let i = 0; i < 8 && over() > 0 && w > 220; i++){ w = Math.max(220, Math.floor(w - over())); put(w); }
    if(over() <= 18) lock(true); else lock(false);
  }
  addEventListener("resize", () => { if(cur && !cur.res && !live && $p("#wpPad")) fit(); });
  /* 教學模式的刺激配對提示（10-2）：唸語詞（「考試的試」），出現語詞（這個字標顏色）和延伸造詞，學生按「開始寫」 */
  const wordHtml = (it, cls = "") => `<p class="wrstimw ${cls}" lang="zh-Hant">${it.w ? [...it.w].map(ch => ch === it.c ? `<b>${esc(ch)}</b>` : esc(ch)).join("") : `<b>${esc(it.c)}</b>`}</p>`;
  function stim(it){
    const more = wrMoreWords(it.c, it.w);
    $("#pBody").innerHTML = `<div class="wrstim">
      <div class="wrstimrow">${wordHtml(it)}<button class="speaker"${speakerStyle()} id="wpSay" aria-label="再聽一次">${speakerSvg()}</button></div>
      ${more.length ? `<p class="wrstimx">還可以說：${more.map(x => `<span>${esc(x)}</span>`).join("")}</p>` : ""}
      <button class="go" id="wpStart">${icon("start", "開始寫")}</button></div>`;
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
    box.innerHTML = modelHtml() + `<button class="ghost" style="visibility:hidden" disabled>${icon("look", "再看一次")}</button>`;   /* 先留按鈕的位置，遮住時格子不會跳動 */
    status("看清楚這個字，數完會遮住，遮住了再寫。");
    let left = G.wr.look;
    const tick = () => {
      if(cur !== c || !G || !G.cur || G.cur.wr !== c) return;
      const old = $p(".wrcount"); if(old) old.remove();
      if(left > 0){ $p(".wrpadbox").insertAdjacentHTML("beforeend", countHtml(left--)); c.peekT = setTimeout(tick, 1000); return; }
      c.peek = false; cover();
      if(!c.used.look){ c.shownAt = performance.now(); G.cur.tShown = c.shownAt; }
      status();
    };
    tick();
  }
  /* 看範字時格子上的倒數（2026-12-24 維護者要求：顯目的 3、2、1，讓學生知道還不能寫）；第一次看、按「再看一次」都有 */
  const countHtml = n => `<svg class="wrcount" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512"/><text class="n" x="256" y="240">${n}</text><text class="t" x="256" y="440">先看字，還不能寫</text></svg>`;
  function cover(){
    const box = $p("#wpModel"); if(!box) return;
    box.innerHTML = `<div class="wrcover" aria-label="範字遮住了">？</div><button class="ghost" id="wpLook">${icon("look", "再看一次")}</button>`;
    $p("#wpLook").onclick = () => { if(cur.res || live || cur.busy) return; cur.used.look++; look(); };
  }
  /* 題目（同紙筆 writing.js 的 wrShow）；看注音、聽音有喇叭（看部件、看遮擋唸出來就是答案，不放） */
  function promptHtml(it){
    const g = G.goal;
    const body = g === "W1" ? `<div class="wword zy">${wrZhuyinHtml(it)}</div>`
      : g === "W3" ? `<div class="pieces big" aria-label="拆開的部件">${it.tiles}</div>`
      : g === "W4" ? `<div class="wmaskq">${wrMaskZy(it, G.useStrokes, "big")}</div>`
      : g === "W6" ? `<div class="wrmodelbox">${modelHtml()}</div>`
      : g === "W7" ? `<div class="wrmodelbox" id="wpModel">${cur.peek ? modelHtml() : ""}</div>`
      : "";   /* 教學模式寫的時候不放語詞（描寫、抄寫、遮擋書寫），寫完才出現（result） */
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
      ${free ? `<button class="go" id="wpDone">${icon("done", "寫好了")}</button>` : ""}
      <button class="ghost" id="wpUndo">${icon("undo", "擦掉一筆")}</button>
      ${free ? `<button class="ghost" id="wpClear">${icon("clear", "全部擦掉")}</button>` : ""}
      ${h.includes("next") && (free ? std().length : tracks().length) ? `<button class="ghost" id="wpNext">${icon("next", "提示下一筆")}</button>` : ""}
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
    /* 平板：不要把寫字當成「點一下、點兩下」——瀏覽器會反白、選到旁邊的文字，看起來像螢幕閃一下（2026-12-24；寫字用的 pointer 事件照常） */
    for(const t of ["touchstart", "touchmove", "touchend"]) pad.addEventListener(t, e => { if(e.cancelable) e.preventDefault(); }, {passive: false});
  }
  function bindTools(){
    const on = (id, f) => { const b = $p("#" + id); if(b) b.onclick = f; };
    on("wpSpk", () => speak(promptOf(cur.it)));
    on("wpDone", done);
    on("wpUndo", undo);
    on("wpClear", () => { if(cur.res || live) return; cur.strokes = []; $p("#wpInk").innerHTML = $p("#wpHint").innerHTML = ""; });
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
    if(cur.peek) return status("等字遮住了再寫。");   /* 倒數的時候不能交 */
    if(!cur.strokes.length) return status("還沒有寫喔，寫好了再按「寫好了」。");
    const now = performance.now(), gc = G.cur;
    const r = tracks().length ? Handwriting.score(cur.c, cur.strokes, cur.tol) : null;
    const t = {strokes: cur.strokes, res: r, show: shown(r), firstAt: cur.firstAt, doneAt: now};
    cur.tries.push(t);
    if(gc.firstSec === null) gc.firstSec = sec(now - gc.tShown);
    const ok = !r || r.correct;   /* 程式不能判斷：請老師看，這一題就結束 */
    if(r && !r.correct) gc.wrong++;
    const more = !!t.show && !t.show.correct && cur.tries.length <= G.wr.retry;   /* 要不要再寫一次照學生看到的對錯；上面的答錯次數、存進紀錄的對錯照程式判斷 */
    cur.res = t;
    if(r) (t.show.correct ? sfx.right : sfx.wrong)();
    showResult(t, more, () => {
      if(more){ cur.res = null; cur.strokes = []; cur.firstAt = null; reset(); return; }
      endItem(ok, ok ? sec(now - gc.tShown) : null, gc.wrong > 0);
    });
  }
  /* 學生看到的對錯和愛心（2026-12-30 維護者決定，docs/decisions/2026-12-30-writing-show-shape-only.md）；r 是 Handwriting.score 的結果，紀錄只用 r，這裡不改它。
     看筆畫和筆順：對錯和紀錄一樣；愛心只算筆形、位置、筆順都對的筆，turn＝順序或方向不對的有幾筆。
     只看字形：Handwriting.cover（不管寫幾筆、先寫哪一筆）和 unjoin（連筆切開再比，手抖的字比較認得出來）有一個寫對就算對；程式判斷寫對的一定也算對，不會比原本嚴。
     回傳 {correct, hearts, turn, T 對齊, std 標準字第 j 筆的顏色, ink 學生第 i 筆的顏色, extra 多寫了}；程式不能判斷的字回傳 null */
  function shown(r){
    if(!r) return null;
    if(G.wr.full){
      const good = r.per.filter(p => p.ok && p.order).length, miss = new Set(r.missing), bad = new Set(r.per.filter(p => p.j >= 0 && !p.ok).map(p => p.j));
      return {correct: r.correct, hearts: Handwriting.hearts(Math.round(100 * good / Math.max(r.n, r.m))), turn: r.per.filter(p => p.j >= 0 && !p.order).length, T: r.T,
        std: j => miss.has(j) ? "miss" : bad.has(j) ? "bad" : "", ink: i => r.per[i].j < 0 ? "extra" : r.per[i].ok ? "ok" : "bad"};
    }
    const v = Handwriting.cover(cur.c, cur.strokes, cur.tol), u = r.correct || v.correct ? r : Handwriting.unjoin(cur.c, cur.strokes, cur.tol), correct = v.correct || u.correct;
    /* 標出沒寫好的筆：兩種都說沒寫到的；沒有這種筆時用 cover 的 */
    const got = new Set(u.per.filter(p => p.ok).map(p => p.j)), both = v.missing.filter(j => !got.has(j)), miss = new Set(correct ? [] : both.length ? both : v.missing);
    return {correct, hearts: correct ? 5 : Handwriting.hearts(Math.max(v.pct, u.pct.total)), turn: 0, T: v.T, std: j => miss.has(j) ? "miss" : "", ink: () => "ok", extra: !correct && !miss.size};
  }
  /* 結果畫面「你第一次就寫對了幾題」：照學生看到的第一次（一筆一筆檢查、程式不能判斷的字照紀錄） */
  const firstOk = (gc, rec) => { const t = gc.wr.mode === "free" && gc.wr.tries[0]; return t && t.show ? t.show.correct : rec.firstCorrect; };
  /* 再寫一次：格子清空，題目留著 */
  function reset(){
    const it = cur.it;
    $("#pBody").innerHTML = `<div class="wrq">${promptHtml(it)}<div class="wrmain">${padHtml()}${toolsHtml()}</div></div>`;
    bindPad(); bindTools(); paint(); if(G.goal === "W7") cover(); status(); fit();
  }
  /* 結果：學生看到對錯、愛心、標準字（沒寫對的筆紅色、少寫的筆橘色）和自己寫的（對齊到標準字，錯的筆紅色、多寫紫色）；
     遮擋書寫一樣標（2026-12-24 維護者決定，原本 11-1 不標） */
  function showResult(t, more, next){
    const r = t.show, s = std(), ccc = G.goal === "W7", ok = r && r.correct;   /* r：學生看到的結果（shown） */
    const T = r && r.T, tf = p => T ? [T.ax * p[0] + T.bx, T.ay * p[1] + T.by] : p;
    const inkCls = t.strokes.map((_, i) => r ? r.ink(i) : "ok"), stdCls = s.map((_, j) => r ? r.std(j) : "");
    const mine = s.map(d => `<path d="${d}"/>`).join("") + t.strokes.map((st, i) => `<polyline class="${inkCls[i]}" points="${ptsAttr(st.map(tf))}"/>`).join("");
    const verdict = !r ? "寫好了！請老師看看" : ok ? "寫對了！" : ccc ? (more ? "打開來比一比，再寫一次" : "打開來比一比，記住它的樣子") : more ? "看看標準字，再寫一次" : "看看標準字，記住它的樣子";
    const key = (on, color, name) => on ? `<i style="background:${color}"></i>${name}` : "";
    const legend = (!r || ok ? "" : `<p class="wrlegend">${key(G.wr.full, "#c0392b", "沒寫對")}${key(stdCls.includes("miss"), "#f39c12", G.wr.full ? "少寫" : "沒寫好")}${key(inkCls.includes("extra"), "#8e44ad", "多寫")}${r.extra ? "有多寫的地方" : ""}</p>`)
      + (r && r.turn ? `<p class="wrturn">注意筆順：有 ${r.turn} 筆的順序或方向不對${s.length ? "，按「看筆順」看一次" : ""}</p>` : "");
    result(`<p class="wrverdict ${ok ? "ok" : r ? "no" : ""}">${verdict}</p>${r ? hearts(r.hearts) : ""}
      <div class="wrcmp">${stdFig(s, j => stdCls[j])}
        <figure><svg class="mine" viewBox="0 0 512 512">${mine}</svg><figcaption>你寫的</figcaption></figure></div>${legend}`,
      more ? "再寫一次" : "下一題", next);
  }
  const stdFig = (s, cls) => `<figure>${s.length ? `<svg class="std" viewBox="0 0 512 512">${s.map((d, j) => `<path d="${d}" class="${cls(j)}"/>`).join("")}</svg>` : `<span class="wrstdch">${esc(cur.c)}</span>`}<figcaption>標準字</figcaption></figure>`;
  function result(html, label, next){
    cancelAnimationFrame(anim); clearTimeout(cur.peekT); lock(false);
    const main = $p(".wrmain");
    main.innerHTML = `<div class="wrres">${html}<div class="wrgo">${
      /* 看筆順：和「下一題」並排的大按鈕（2026-12-24 維護者要求，原本是標準字下面的小字）；沒有教育部筆畫的字不出現 */
      std().length ? `<button class="wranim" id="wpAnim"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>看筆順</button>` : ""}<button class="go" id="wpGo">${label}</button></div></div>`;
    if(teach()){   /* 教學模式：寫完再唸一次語詞（10-2），語詞出現在喇叭上面；再寫一次時又拿掉（promptHtml 沒有語詞） */
      speak(promptOf(cur.it));
      const spk = $p("#wpSpk"); if(spk && !$p(".wrprompt .wrstimw")) spk.insertAdjacentHTML("beforebegin", wordHtml(cur.it, G.goal === "W5" ? "" : "small"));
    }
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
    const used = [free ? "" : "check", x.used.next ? "next" : "", x.used.look ? "look" : "", x.ruler ? "ruler" : "", x.pre ? "pre" : ""].filter(Boolean).map(hintName);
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
      wLook: G.goal === "W7" ? x.used.look : ""   /* 遮擋書寫遮住以後學生按「再看一次」的次數（11-3；第一次看、打開比較不算） */
    };
  }

  /* ---------- 闖關打怪獸（寫字第 3 版練習版第 2 步，writing-v3.md 第 4、7 節；2026-12-21） ----------
     寫完這次全部的字是一關（2026-12-23 維護者決定；原本每幾個字一關，老師選 3～10 個字或全課生字，維護者覺得不直觀）：
     一隻怪物，血量＝全部字數 × 5 顆愛心；大螢幕輪流有多位學生時大家合作打同一隻（每人各寫自己的字）。
     每寫完一個字打一下、播一次場景（SCENE_MS），打掉這個字的愛心數（4-4 C）；最後一個字寫完一律打倒（外星人剩的血、蛋糕高度照實際打到的），
     到結果畫面抽貼紙（同識字）。 */
  /* 這個字打掉幾顆愛心：自己寫取最好的一次（再寫一次寫得更好，打得更痛）；描寫、筆順練習是一次就寫對的筆畫比率換的愛心；
     程式不能判斷的字（沒有書寫軌跡）算 WR_NOTRACK_HEARTS 顆；什麼都沒寫 0 顆（播「再加油」） */
  function damage(gc){
    const x = gc.wr;
    if(x.mode !== "free") return x.res ? x.res.hearts : 0;
    const rs = x.tries.map(t => t.show);   /* 學生看到的愛心 */
    if(!rs.length) return 0;
    return rs.some(r => !r) ? WR_NOTRACK_HEARTS : Math.max(...rs.map(r => r.hearts));
  }
  const HIT = {ocean: "把大魚拉近了", space: "打中外星人", dino: "敲在恐龍蛋上", dessert: "疊上了蛋糕"};
  const nameOf = code => { const k = kidBy(code); return k ? kidShow(k) : code; };
  /* 開始：出現怪物，停 SCENE_MS；平板不停（「是我，開始！」那一頁就是開始畫面，同識字） */
  function gameStart(then){
    const g = G, box = $("#pScene"), t = Themes.THEMES[g.theme], n = g.queue.length, first = g.queue[0].kid;
    g.hits = 0; g.doneN = 0; g.allHits = 0; g.blockHits = 0;
    box.innerHTML = `<div class="scenecap" id="sceneCap"></div><div class="scenehold"></div>`;
    g.scene = Scenes[g.theme](box.querySelector(".scenehold"), n * 5, g.prize, {write: true, left: n});
    g.scene.setPlayer(first);
    if(TABLET) return then();
    showScene(true, `${g.game === "coop" ? "大家一起寫完全部的字：" : "寫完全部的字："}${t.line}`, "", teamHtml(g, first));
    showPartners(partnerKids(g, first), "stand");
    setTimeout(() => { if(G === g && !g.over){ showScene(false); then(); } }, SCENE_MS);
  }
  /* 寫完一個字（play.js 的 endItem 已經把愛心加進 G.blockHits）：打怪物一下；最後一個字就打倒、到結果畫面 */
  function beat(code){
    const g = G, h = g.blockHits, cap = `${nameOf(code)}的 ${h} 顆愛心${HIT[g.theme]}！`, left = g.queue.length - g.pos;
    g.blockHits = 0; g.allHits += h;
    g.scene.setPlayer(code);
    if(left <= 0) return win(g, code);
    if(h){ showScene(true, cap, code, teamHtml(g, code)); g.scene.hit(g.allHits, left); }
    else { showScene(true, SCENE_MISS[g.theme], code, teamHtml(g, code)); g.scene.miss(left); }
    showPartners(partnerKids(g, code), h ? "hit" : "miss");
    setTimeout(() => { if(G === g && !g.over){ showScene(false); nextItem(); } }, SCENE_MS);
  }
  function win(g, code){
    const t = Themes.THEMES[g.theme];
    g.winning = true;
    showScene(true, g.game === "coop" ? t.coopWin : `${nameOf(code)} ${t.winBanner}`, g.game === "coop" ? "" : code, teamHtml(g, code));
    showPartners(partnerKids(g, code), "hit");
    const r = g.scene.win(g.allHits);
    setTimeout(() => { if(G === g && !g.over) sfx.fanfare(); }, r.bannerAt);
    setTimeout(() => { if(G === g && !g.over) finish(); }, r.delay);
  }
  return {item, intro, rec, ink, damage, firstOk, gameStart, beat};
})();
