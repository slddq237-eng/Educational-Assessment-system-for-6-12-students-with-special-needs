/* =========================================================
   備課分析（prep.js）
   讀 shared/lessons.js（課本生字）與 shared/parts.js（部件），
   統計選定範圍內的常見部件，列出含這個部件的生字和學過的舊字。
   字頻：shared/ 裡有 FREQ（字 → 排名）時才會出現，資料還沒匯入前先顯示說明。
   ========================================================= */

/* =========================================================
   1. 基本設定與小工具
   ========================================================= */
const $ = s => document.querySelector(s);
/* esc、課本排序與名稱（BOOK_ORDER、termRank、bookName、lessonName、lessonKeys）、wordOf 在 shared/common.js，部件查詢在 shared/parts-api.js 的 Parts */
const hasFreq = typeof FREQ !== "undefined";

/* 單一筆畫：預設不列入排行（幾乎每個字都有，對教學沒有幫助） */
/* 「上半、下半、左半、右半」是打不出來的部件暫時取的名稱，每個字的「上半」長得都不一樣（docs/design/fill-part-options.md），不能合在一起數，排行裡不列（2026-12-24） */
const isPlaceName = p => /^[上下左右]半$/.test(p);
const STROKES = new Set([..."一丨丿丶乙乚亅㇇㇀㇉𠃌𠃋𠄌𠂆𠃊𠄎𡿨"]);
/* 同一個部件的不同寫法合併計算；顯示名稱另外補充說明 */
const ALIAS = {"糸":"糹"};
const LABEL = {"糹":"糹（糸）", "⺼":"⺼（肉）", "⺕":"⺕（彐）"};
const label = p => LABEL[p] || p;

/* 部件三種看法（2026-10-31 步驟 3b，查法見 shared/parts-api.js 的 Parts）：從第幾層開始讀，每層「老師的人工手動拆法 → 電腦自動」，該層沒有就往下一層；
   備課分析把同一部件的不同寫法合併計算 */
const partsAt = (c, from) => { const r = Parts.read(c, {from}); return r ? r.parts.filter(p => p !== c).map(p => ALIAS[p] || p) : []; };
const partsOf = c => partsAt(c, 1);   /* 第一層（生字一覽、「可拆開的字數」用） */
/* 拆法來源：獨體字（拆不開）不算自動拆，不用檢查。manual＝老師確認過的人工拆法、pending＝人工拆法待確認、auto＝電腦自動拆（不一定適合教學） */
const srcOf = c => { const r = partsOf(c).length && Parts.read(c, {from: 1}); return !r ? "" : r.source === "auto" ? "auto" : r.status === "已確認" ? "manual" : "pending"; };
const SRC_CARD = {manual:"人工拆", pending:"人工拆，待確認", auto:"自動拆，請檢查"};   /* 生字一覽的卡片用（窄，一行放得下） */
const SRC_NAME = {manual:"人工", pending:"人工（待確認）", auto:"自動（請檢查）", "":"—"};
/* 拆到最細（含中間層）：老師「已確認」的第二層人工拆法直接用它（2026-10-28 維護者決定：老師寫的就是最細）；
   沒有，或人工拆法還在「待確認」（例如康軒四上 86 字舊的人工部件）：從人工拆法（沒有就用電腦自動拆，Parts.sub）開始，把部件一路往下拆，收集途中所有部件（不重複）；
   2026-12-07 起：第二層人工拆法有「名稱部件」（幾個小部件合成一塊，例如塞的 [井一八]、龍的 [彐三乚]）的字，那不是最細，改從電腦自動拆往下拆（維護者決定） */
const hasNamePart = ps => ps.some(p => [...p].length > 1);
function allParts(c, seen = new Set()){
  const m = Parts.layer(c, 2), manual = m && m.source === "manual" && !hasNamePart(m.parts);
  if(manual && m.status === "已確認"){ for(const p of m.parts) if(p !== c) seen.add(ALIAS[p] || p); return seen; }
  for(const p of (manual ? m.parts : Parts.sub(c)).filter(x => x !== c).map(x => ALIAS[x] || x)) if(!seen.has(p)){ seen.add(p); allParts(p, seen); }
  return seen;
}

/* =========================================================
   2. 畫面狀態（記在這台電腦的瀏覽器，下次打開還在）
   ========================================================= */
const STORE = "prep-ui", RANGES = "prep-ranges";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch(e){ return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const state = Object.assign({books:[BOOK_ORDER[0]], lessons:{}, kind:"both", depth:"first", tab:"parts"}, load(STORE, {}));
state.books = state.books.filter(b => BOOKS[b]);
if(!state.books.length) state.books = [BOOK_ORDER[0]];
let ranges = load(RANGES, []);
let current = null;  /* 最近一次分析結果，匯出 Excel 用 */

/* 每本課本選了哪些課：沒設定過就是全選 */
const chosen = b => (state.lessons[b] || lessonKeys(b)).filter(n => BOOKS[b].lessons[n]);   /* 存著的課次已經不在課本資料裡就略過（2026-11-06 健檢） */

/* =========================================================
   3. 選範圍的畫面
   ========================================================= */
/* 選項按鈕：on＝選到（淺綠底＋綠框） */
const pick = (on, data, text) => `<button class="pick ${on ? "on" : ""}" aria-pressed="${on}" ${data}>${text}</button>`;
function drawSetup(){
  /* 課本：一個版本一排，只寫年級 */
  $("#books").innerHTML = [...new Set(BOOK_ORDER.map(b => BOOKS[b].edition))].map(ed => `<div class="ed"><span>${ed}</span><div class="row">${
    BOOK_ORDER.filter(b => BOOKS[b].edition === ed).map(b => pick(state.books.includes(b), `data-book="${b}" aria-label="${bookName(b)}"`, gradeTerm(b))).join("")}</div></div>`).join("");
  $("#lessons").innerHTML = state.books.map(b => `<div class="book"><b>${bookName(b)}
      <button class="link" data-all="${b}">全選</button><button class="link" data-none="${b}">清除</button></b>
      <div class="grid">${lessonKeys(b).map(n => pick(chosen(b).includes(n), `data-b="${b}" data-n="${n}"`, lessonName(b, n))).join("")}</div></div>`).join("");
  $("#kinds").innerHTML = [["both","全部生字"],["write","只看習寫字（要會寫）"],["read","只看認讀字（會認就好）"]].map(([id, t]) =>
    pick(state.kind === id, `data-kind="${id}"`, t)).join("");
  $("#depth").innerHTML = [["first","第一層","拆成大塊：清＝氵＋青"],["second","第二層","再拆小一點：清＝氵＋龶＋月"],["all","拆到最細","大塊、小塊都列出來，找到最多"]].map(([id, t, s]) =>
    pick(state.depth === id, `data-depth="${id}"`, `<span>${t}<small>${s}</small></span>`)).join("");
  $("#savedBox").hidden = !ranges.length;
  $("#savedList").innerHTML = ranges.map((r, i) =>
    `<span class="saved"><button data-load="${i}">${esc(r.name)}</button><button class="x" data-del="${i}" aria-label="刪除 ${esc(r.name)}">✕</button></span>`).join("");
  $("#tabs").innerHTML = [["parts","部件排行"],["chars","生字一覽"],["freq","字頻"]].map(([id, t]) =>
    `<button class="${state.tab === id ? "on" : ""}" aria-pressed="${state.tab === id}" data-tab="${id}">${t}</button>`).join("");
}

document.addEventListener("click", e => {
  const t = e.target.closest("button"); if(!t) return;
  const d = t.dataset;
  if(d.book){
    const i = state.books.indexOf(d.book);
    if(i < 0) state.books.push(d.book); else if(state.books.length > 1) state.books.splice(i, 1);
    state.books.sort((a, b) => BOOK_ORDER.indexOf(a) - BOOK_ORDER.indexOf(b));
  }
  else if(d.n){
    const list = new Set(chosen(d.b));
    list.has(d.n) ? list.delete(d.n) : list.add(d.n);
    state.lessons[d.b] = lessonKeys(d.b).filter(n => list.has(n));
  }
  else if(d.all) delete state.lessons[d.all];
  else if(d.none) state.lessons[d.none] = [];
  else if(d.kind) state.kind = d.kind;
  else if(d.depth) state.depth = d.depth;
  else if(d.tab) state.tab = d.tab;
  else if(d.load){
    const r = ranges[d.load];
    state.books = r.books.filter(b => BOOKS[b]); state.lessons = {...r.lessons}; state.kind = r.kind;
  }
  else if(d.del){ if(!confirm(`刪除「${ranges[d.del].name}」？`)) return; ranges.splice(d.del, 1); save(RANGES, ranges); }
  else return;
  /* 畫面會整個重畫：用鍵盤操作時，把位置放回剛剛按的那一顆 */
  const again = Object.entries(d).map(([k, v]) => `[data-${k}="${v}"]`).join("");
  update();
  const el = document.querySelector(again); if(el) el.focus({preventScroll:true});
});
/* 點一個字，跳出是哪一課（平板、手機沒有滑鼠，看不到 title）；點別的地方或捲動就收起來 */
const hideTip = () => { $("#tip").hidden = true; document.querySelectorAll(".chars .at").forEach(x => x.classList.remove("at")); };
document.addEventListener("click", e => {
  const t = e.target.closest(".chars span[title]"); hideTip(); if(!t) return;
  const tip = $("#tip"), r = t.getBoundingClientRect();
  t.classList.add("at"); tip.textContent = `「${t.textContent}」${t.title}`; tip.hidden = false;
  tip.style.left = Math.max(10, Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 10)) + "px";
  tip.style.top = (r.top > tip.offsetHeight + 12 ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + "px";
});
addEventListener("scroll", hideTip, {passive:true});
$("#saveRange").onclick = () => {
  const name = $("#rangeName").value.trim();
  if(!name){ $("#rangeName").focus(); return; }
  const lessons = {}; state.books.forEach(b => lessons[b] = chosen(b));
  ranges = ranges.filter(r => r.name !== name).concat({name, books:[...state.books], lessons, kind:state.kind});
  save(RANGES, ranges); $("#rangeName").value = ""; update();
};
$("#hideStroke").onchange = $("#minN").onchange = () => update();

/* =========================================================
   4. 分析：收集範圍內的字、統計部件、找學過的舊字
   ========================================================= */
/* 範圍內的字：同一個字出現在多課只算一次，記下第一次出現的課 */
function collect(){
  const map = new Map();
  for(const b of state.books) for(const n of chosen(b)){
    const L = BOOKS[b].lessons[n];
    const add = (s, kind) => { for(const c of s) if(!map.has(c)) map.set(c, {c, b, n, kind}); };
    if(state.kind !== "read") add(L.write, "習寫");
    if(state.kind !== "write") add(L.read, "認讀");
  }
  return [...map.values()];
}
/* 學過的舊字：同一個版本、比所選範圍更早的課（前面年級學期＋同一本前面的課） */
function learnedBefore(inRange){
  const old = new Map();
  for(const b of state.books){
    if(!chosen(b).length) continue;   /* 這一本沒有勾課次：不能當成整本都學過（2026-12-29 修） */
    const first = Math.min(...chosen(b).map(Number));
    for(const k of BOOK_ORDER){
      const B = BOOKS[k];
      if(B.edition !== BOOKS[b].edition || termRank(B) > termRank(BOOKS[b])) continue;
      for(const n of lessonKeys(k)){
        if(k === b && Number(n) >= first) continue;
        for(const c of B.lessons[n].write + B.lessons[n].read)
          if(!inRange.has(c) && !old.has(c)) old.set(c, `${bookName(k)} ${lessonName(k, n)}`);
      }
    }
  }
  return old;
}
function analyse(){
  const list = collect(), inRange = new Set(list.map(x => x.c));
  const hide = $("#hideStroke").checked, minN = Number($("#minN").value);
  const partsFor = c => [...(state.depth === "all" ? allParts(c) : new Set(partsAt(c, state.depth === "second" ? 2 : 1)))].filter(p => !isPlaceName(p) && !(hide && STROKES.has(p)));
  /* 部件 → 含這個部件的生字 */
  const byPart = new Map();
  for(const x of list) for(const p of partsFor(x.c)){
    if(!byPart.has(p)) byPart.set(p, []);
    byPart.get(p).push(x);
  }
  /* 舊字也算一次部件，才能列出「學過的字裡也有這個部件」 */
  const old = learnedBefore(inRange), oldByPart = new Map();
  for(const [c, where] of old) for(const p of partsFor(c)){
    if(!oldByPart.has(p)) oldByPart.set(p, []);
    oldByPart.get(p).push({c, where});
  }
  const rows = [...byPart].filter(([, xs]) => xs.length >= minN)
    .sort((a, b) => b[1].length - a[1].length || (oldByPart.get(b[0]) || []).length - (oldByPart.get(a[0]) || []).length)
    .map(([p, xs]) => ({p, xs, old: oldByPart.get(p) || []}));
  const split = list.filter(x => partsOf(x.c).length).length;
  return {list, rows, split, kinds: byPart.size};
}

/* =========================================================
   5. 結果畫面：三個重點數字＋目前分頁的內容
   ========================================================= */
const where = x => `${bookName(x.b)} ${lessonName(x.b, x.n)}（${x.kind}）`;
/* 田字格裡的字或部件；兩個字以上的部件縮小（.l2～.l4） */
const tile = t => { const n = Math.min([...t].length, 4); return `<div class="tile ${n > 1 ? "l" + n : ""}">${esc(t)}</div>`; };
const charSpan = x => `<span title="${esc(where(x))}">${esc(x.c)}</span>`;
function drawResult(){
  const R = current = analyse();
  const nLessons = state.books.reduce((s, b) => s + chosen(b).length, 0);
  const rangeOf = b => chosen(b).length === lessonKeys(b).length ? "全冊" : chosen(b).map(n => lessonName(b, n)).join("、") || "沒有勾課";
  $("#rangeText").textContent = nLessons ? `範圍：${state.books.map(b => `${bookName(b)}（${rangeOf(b)}）`).join("；")}` : "還沒有勾選課次。";
  const top = R.rows[0];
  $("#stats").innerHTML = [
    [R.list.length, "範圍內的字（不重複）"],
    [R.rows.length, `常見部件（至少 ${$("#minN").value} 個字）`],
    [top ? `<span class="zk" style="font-size:inherit;color:inherit">${esc(top.p)}</span> ${top.xs.length}` : "—", "出現最多的部件"]
  ].map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join("");
  $("#footText").textContent = `${R.list.length} 個字、${R.rows.length} 個常見部件`;
  $("#msg").textContent = "";

  if(state.tab === "parts"){
    const max = top ? top.xs.length : 1;
    $("#table").innerHTML = R.rows.length ? `<p class="note">點一下字，看是哪一課學的。</p><ol class="ranks">${
      R.rows.map((r, i) => `<li><span class="no">${i + 1}</span>
        <div class="part">${tile(r.p)}${LABEL[r.p] ? `<span>${esc(LABEL[r.p].slice(r.p.length))}</span>` : ""}</div>
        <div><div class="cnt"><span>${r.xs.length} 個字（${Math.round(r.xs.length / R.list.length * 100)}%）</span><i style="--w:${r.xs.length / max * 100}%"></i></div>
          <div class="chars">${r.xs.map(charSpan).join("")}</div>
          ${r.old.length ? `<div class="old"><small>以前學過</small><div class="chars">${r.old.map(o => `<span title="${esc(o.where)}">${esc(o.c)}</span>`).join("")}</div></div>` : ""}</div></li>`).join("")}</ol>
      <p class="note">百分比＝有這個部件的字，占範圍內全部生字的比例。範圍內有 ${R.split} 個字拆得開，其他是拆不開的字（例如「人」「木」）。「以前學過」＝同一個版本、更早的課教過，也有這個部件的字。</p>`
      : `<p class="note">沒有符合條件的部件。可以多勾幾課，或把「至少出現在」改小一點。</p>`;
  }
  else if(state.tab === "chars"){
    /* 拆法來源（開發路線圖 B3）：電腦自動拆的字標黃色，方便老師檢查；拆得不適合教學的，老師填在部件表（docs/materials/parts-table.xlsx）的人工手動欄 */
    const auto = R.list.filter(x => srcOf(x.c) === "auto"), rows = state.autoOnly ? auto : R.list, groups = new Map();
    for(const x of rows){ const k = `${bookName(x.b)} ${lessonName(x.b, x.n)}`; if(!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    $("#table").innerHTML = R.list.length ? `<p class="note">範圍內有 <b>${auto.length}</b> 個字的部件是電腦自動拆的（標黃色），不一定適合教學，例如「王＝一＋土」。發現拆得不好，請到平台首頁的「問題回報」告訴我們。</p>
      <div class="row"><label class="pick"><input type="checkbox" id="autoOnly" ${state.autoOnly ? "checked" : ""}>只看自動拆的字</label></div>${
      [...groups].map(([k, xs]) => `<h3 class="les">${esc(k)}</h3><div class="cards">${xs.map(x => { const src = srcOf(x.c);
        return `<div class="word ${src === "auto" ? "auto" : ""}">${tile(x.c)}<div><b>${esc(partsOf(x.c).map(label).join("＋") || "獨體字")}</b>
          <small>${[x.kind, esc(wordOf(x.c, x.b))].filter(Boolean).join("・")}</small>${src ? `<small class="src">${SRC_CARD[src]}</small>` : ""}</div></div>`; }).join("")}</div>`).join("")}` : "";
    if($("#autoOnly")) $("#autoOnly").onchange = e => { state.autoOnly = e.target.checked; update(); };
  }
  else {
    $("#table").innerHTML = hasFreq
      ? `<p class="note">數字是常用程度的排名，1＝最常用的字。</p><div class="cards">${
          R.list.filter(x => FREQ[x.c]).sort((a, b) => FREQ[a.c] - FREQ[b.c]).map(x =>
            `<div class="word">${tile(x.c)}<div><b class="u">第 ${FREQ[x.c]} 名</b><small>${esc(bookName(x.b))}<br>${esc(lessonName(x.b, x.n))}・${x.kind}</small></div></div>`).join("")}</div>`
      : `<p class="warn">字頻資料還沒匯入。維護者確認字頻來源與授權後，放進 <code>shared/</code>，這裡就會依常用程度排出範圍內的字。</p>`;
  }
}

/* =========================================================
   6. 匯出 Excel：匯出目前分頁的內容
   ========================================================= */
$("#export").onclick = () => {
  if(!current) return;
  let rows, sheet;
  if(state.tab === "parts"){
    sheet = "部件排行";
    rows = current.rows.map((r, i) => ({"排名": i + 1, "部件": label(r.p), "出現字數": r.xs.length,
      "出現率": `${Math.round(r.xs.length / current.list.length * 100)}%`,
      "範圍內的字": r.xs.map(x => x.c).join(""), "學過的舊字": r.old.map(o => o.c).join("")}));
  } else if(state.tab === "chars"){
    sheet = "生字一覽";
    rows = current.list.map(x => ({"課本": bookName(x.b), "課次": lessonName(x.b, x.n), "字": x.c, "種類": x.kind,
      "部件": partsOf(x.c).map(label).join("＋") || "獨體字", "拆法來源": SRC_NAME[srcOf(x.c)], "語詞": wordOf(x.c, x.b)}));
  } else { $("#msg").textContent = "「字頻」這一頁不能匯出，請切到「部件排行」或「生字一覽」再按。"; return; }
  /* Excel 元件按匯出時才載入（見 shared/common.js 的 loadXlsx） */
  setMsg("#msg", "準備匯出…");
  loadXlsx().then(() => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheet);
    try { XLSX.writeFile(wb, `備課分析_${sheet}.xlsx`); setMsg("#msg", `已匯出 ${rows.length} 列。`); }
    catch(e){ setMsg("#msg", "這個環境不允許下載檔案，請用一般瀏覽器開啟網站再匯出。"); }
  }, () => { setMsg("#msg", "Excel 元件載入失敗，請重新整理網頁再試一次。"); });
};

/* =========================================================
   7. 開始：畫出設定與結果；每次改設定都重新分析
   ========================================================= */
function update(){ save(STORE, state); drawSetup(); drawResult(); }
update();
/* 窄螢幕的「看結果」：結果已經在畫面上就收起來 */
if("IntersectionObserver" in window) new IntersectionObserver(es => { $("#foot").hidden = es[0].isIntersecting; }, {rootMargin:"0px 0px -120px"}).observe($("#result"));
