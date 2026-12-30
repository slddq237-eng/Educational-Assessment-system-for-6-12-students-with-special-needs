/* =========================================================
   識字評量：寫字組第 1 版「螢幕出題」（tools/literacy/writing.js，2026-11-10 E3）
   規則（維護者 2026-11-07～10 決定，見 docs/plans/writing-discussion.md、docs/decisions/2026-11-07-writing-plan.md）：
   - 大螢幕一題一題出，學生寫在紙上，老師自己改；**不留成績、不存作答紀錄、不記出過哪些題目**，沒有主題和貼紙。
   - 設定只有 3 步：選目標（W1～W3）→ 選課次和題數（不選學生）→ 出題設定（這個檔案的 renderWriting）。
   - 老師按「下一題」換題（學生寫得快慢不同）；出完題出現答案頁，帶學生對答案。
   - W1 看注音寫國字：語詞裡要寫的字換成虛線方格，右邊直排注音（像國語考卷；注音用「字嗨注音而已」字型，2026-11-10 維護者決定），其他字照常加注音。
     W2 聽音寫字：唸「蜜蜂的蜂」，可以按「再唸一次」。W3 看部件寫字：顯示拆開的部件（和部件重組 R4 一樣，拆不開的字不出）。
     W4 看遮擋寫國字（2026-12-08 E16）：顯示被遮住一部分的字，學生寫出完整的字；老師選遮擋方式（遮一個部件／圓圈＋大小），每題隨機遮第一層的一塊（包圍字只遮裡面）。
   - 提示都是題目畫面上的按鈕，老師點了才出現（見下面 WRITE_HINT）；W2 一出題就唸，W1、W3 要按「唸題目」。
   用到 play.js 的 pickItems（抽字）、promptOf（唸的文字）、speak、partTiles、tileHtml（部件卡，2026-12-07 起有教育部筆畫就用筆畫）、prepareThen（先下載字型）、showScreen；
   setup.js 的 quizPlan（題數、出題方式）。
   ========================================================= */
let W = null;   /* 這次出題的狀態：goal、items（每題的字、課次、語詞、部件卡）、pos（目前第幾題）、seen（出到第幾題）、answers（是不是在答案頁）、
                  這一題老師點開的提示：partN（顯示了幾個部件）、wordOn（W2 的語詞提示） */
/* 提示一律是題目畫面上的按鈕，老師點了才出現（2026-11-10 維護者決定，取代第 3 步的提示開關）：
   W1 看注音寫國字：唸題目（喇叭）、部件提示；W2 聽音寫字：一開始自動唸，另有語詞提示（挖空的語詞）、部件提示；W3 看部件寫字：唸題目（喇叭）。
   部件提示：點一下多顯示一個部件（照 partsOf 的順序；2026-12-07 起有教育部筆畫時用筆畫部件卡、照書寫順序），拆不開的字沒有這個按鈕。 */
const WRITE_HINT = {
  W1: "題目畫面上有「唸題目」「部件提示」按鈕，老師要用再點。",
  W2: "題目畫面上有「語詞提示」（要寫的字挖空，例如「蜜○」）「部件提示」按鈕，老師要用再點。",
  W3: "題目畫面上有「唸題目」按鈕，老師要用再點。",
  W4: "題目畫面上有「唸題目」「部件提示」按鈕，老師要用再點。"
};
const WRITE_HOW = {
  W1: "螢幕顯示語詞，要寫的字換成空白方格，旁邊直排注音（像國語考卷）；學生在紙上寫出國字。",
  W2: "電腦唸出「蜜蜂的蜂」，學生在紙上寫出國字；可以按「再唸一次」。",
  W3: "螢幕顯示拆開的部件，學生在紙上寫出組成的字（拆不開的字不出題）。",
  W4: "螢幕顯示被遮住一部分的字，右邊有注音；學生在紙上寫出完整的字（拆不開的字不出題）。"
};
/* ---------- W4 看遮擋寫國字（2026-12-08 E16，維護者決定：遮擋方式讓老師選，兩種分開）----------
   遮擋方式存在「這份題目」（WS.mask），大螢幕出題和考卷一樣。
   遮部件：每題遮第一層的哪一塊（1 起算）抽題時決定、存在題目裡（it.mi）。被遮部件那幾筆不畫，只留虛線框標出位置（和聽音補部件 R5 一樣，維護者 2026-12-08 要求）；
     沒有教育部筆畫的字用楷書字型，被遮的地方蓋白底虛線框（位置用聽音補部件的 maskShapes）。
   圓圈：整個字都畫，黑色圓圈固定在字格正中間（維護者 2026-12-08 決定，不跟著部件），直徑占字格的 WR_CIRCLE 倍（小、中、大）。 */
const wrMaskOpt = {how: "part", size: "m", zy: true};   /* zy：題目旁邊要不要注音（2026-12-08） */
const WR_CIRCLE = {s: .32, m: .45, l: .6};
const WR_MASK_HOW = [["part", "遮住一個部件（虛線框）"], ["circle", "圓圈遮住正中間"]], WR_CIRCLE_NAME = [["s", "小"], ["m", "中"], ["l", "大"]];
const wrPickMi = c => { const l = maskIdxs(c); return l.length ? l[Math.floor(Math.random() * l.length)] : 0; };
const wrMi = it => maskIdxs(it.c).includes(it.mi) ? it.mi : (it.mi = wrPickMi(it.c));   /* 舊的題目、老師在考卷換的字：還沒抽或那一塊不能遮就重抽 */
function wrMaskHtml(c, mi, strokes, cls = ""){
  const circ = wrMaskOpt.how === "circle", d = WR_CIRCLE[wrMaskOpt.size] || WR_CIRCLE.m;
  const sp = strokes && Strokes.ready() ? strokeMaskOf(c) : null;
  const label = `role="img" aria-label="被遮住一部分的字"`;
  const ring = circ ? `<circle class="wmcirc" cx=".5" cy=".5" r="${d / 2}"/>` : "";   /* 圓圈固定在字格正中間 */
  if(sp && (circ || sp.p[mi - 1])){
    let frame = "", body = sp.p.map(p => `<path class="wmstk" d="${p}"/>`).join("");
    if(!circ){
      const [bx0, by0, bx1, by1] = Strokes.box(sp.p[mi - 1]), pad = 14;
      frame = `<rect class="wmframe" x="${bx0 - pad}" y="${by0 - pad}" width="${bx1 - bx0 + pad * 2}" height="${by1 - by0 + pad * 2}" rx="18"/>`;
      body = sp.p.map((p, i) => i === mi - 1 ? "" : `<path class="wmstk" d="${p}"/>`).join("");
    }
    return `<span class="wmask ${cls}" ${label}><svg viewBox="0 0 1 1" aria-hidden="true"><g transform="${Strokes.fit(sp.b)}">${frame}${body}</g>${ring}</svg></span>`;
  }
  const pct = v => (v * 100).toFixed(2) + "%";
  const holes = circ ? "" : (maskShapes(c, mi) || []).map(s => `<span class="wmhole" style="left:${pct(s[0])};top:${pct(s[1])};width:${pct(s[2] - s[0])};height:${pct(s[3] - s[1])}${s[4] ? `;transform:rotate(${s[4]}deg)` : ""}"></span>`).join("");
  return `<span class="wmask ${cls}" ${label}><span class="wmg" aria-hidden="true">${esc(c)}</span><span class="wmholes" aria-hidden="true">${holes}</span>${ring ? `<svg viewBox="0 0 1 1" aria-hidden="true">${ring}</svg>` : ""}</span>`;
}
/* 題目右邊加直排注音當提示（2026-12-08 維護者要求：只看遮住的字太難）。第 3 步可以關掉，也可以每題調整（同日維護者要求）：
   優先順序：老師自己輸入的注音（it.zyx，文字直排）→ 老師點的讀音（it.vs[字]，破音字）→ 照語詞判斷的讀音（wrTarget）。
   後兩種用 W1 的注音字型（BpmfOnly，只畫注音、聲調位置排好）；都跟著「這份題目」存起來，大螢幕和考卷一樣。 */
const ZY_OK = /^[\u3105-\u3129\u02CA\u02C7\u02CB\u02D9]{1,6}$/;
const wrZyChar = it => it.vs && it.c in it.vs ? it.c + wrVs(it.vs[it.c]) : wrTarget(it);
/* 自己輸入的注音照國語課本排：符號由上往下、二三四聲標在最後一個符號右邊、輕聲（˙）在最上面 */
function zyFreeHtml(t){
  const light = t.includes("˙"), tone = (t.match(/[ˊˇˋ]/) || [""])[0], base = [...t.replace(/[ˊˇˋ˙]/g, "")];
  return `<span class="zyfree" aria-label="${esc(t)}"><span class="zyb">${light ? `<i class="zyl">˙</i>` : ""}${base.map(ch => `<i>${esc(ch)}</i>`).join("")}</span>${tone ? `<i class="zyt">${esc(tone)}</i>` : ""}</span>`;
}
const wrZyHtml = it => it.zyx ? zyFreeHtml(it.zyx) : `<span class="zyonly">${esc(wrZyChar(it))}</span>`;
const wrMaskZy = (it, strokes, cls) => `<span class="wmzy ${cls}">${wrMaskHtml(it.c, wrMi(it), strokes)}${wrMaskOpt.zy === false ? "" : wrZyHtml(it)}</span>`;
let wrZyOpen = false;
/* 第 3 步「調整注音」：這份題目每個字一列；破音字可以點讀音，每個字都可以自己輸入（只收注音符號和聲調） */
function wrZyAdjHtml(){
  const cur = wrCur();
  if(!cur) return `<p class="note" style="margin:0 0 8px">要調整每個字的注音，請先 <button class="linkbtn" id="wrZyDraw">抽題</button>（抽好的題目會存起來，大螢幕和考卷用同一份）。</p>`;
  const rows = cur.items.map((it, i) => {
    if(it.drop) return "";
    const rs = typeof BPMF_READ !== "undefined" && BPMF_READ[it.c] ? BPMF_READ[it.c].split("|") : [];
    const m = !it.zyx && rs.length ? wrZyChar(it).match(/[\u{E01E0}-\u{E01EF}]/u) : null, on = it.zyx ? -1 : m ? m[0].codePointAt(0) - 0xE01E0 : 0;
    return `<tr><td class="c">${esc(it.c)}</td><td>${esc(it.w || "")}</td><td class="zy">${wrZyHtml(it)}</td>
      <td>${rs.length > 1 ? rs.map((r, n) => `<button class="chip ${n === on ? "on" : ""}" data-zyr="${i}|${n}">${esc(r)}</button>`).join("") : ""}
        <input type="text" data-zyi="${i}" value="${esc(it.zyx || "")}" placeholder="自己輸入" maxlength="6" style="width:6em" aria-label="「${esc(it.c)}」自己輸入注音">
        ${it.zyx || (it.vs && it.c in it.vs) ? `<button class="linkbtn" data-zyc="${i}">還原</button>` : ""}</td></tr>`;
  }).join("");
  return `<details class="wradj" id="wrZyAdj" ${wrZyOpen ? "open" : ""}><summary>調整注音（破音字點讀音，或自己輸入）</summary>
    <table class="wrzytab"><tr><th>字</th><th>語詞</th><th>注音</th><th>改成</th></tr>${rows}</table>
    <p class="note" id="wrZyMsg" style="margin:6px 0 0">自己輸入只收注音符號和聲調（例如 ㄓㄨㄥˋ、˙ㄉㄜ），一聲不用打；跟著這份題目存起來。</p></details>`;
}
const wrMaskOptsHtml = () => `<div class="group" role="group" aria-label="遮擋方式"><span>遮擋方式</span>${WR_MASK_HOW.map(([id, t]) => `<button class="chip ${wrMaskOpt.how === id ? "on" : ""}" data-wmh="${id}" aria-pressed="${wrMaskOpt.how === id}">${t}</button>`).join("")}</div>
    ${wrMaskOpt.how === "circle" ? `<div class="group" role="group" aria-label="圓圈大小"><span>圓圈大小</span>${WR_CIRCLE_NAME.map(([id, t]) => `<button class="chip ${wrMaskOpt.size === id ? "on" : ""}" data-wms="${id}" aria-pressed="${wrMaskOpt.size === id}">${t}</button>`).join("")}</div>` : ""}
    <p class="note" style="margin:2px 0 8px">${wrMaskOpt.how === "circle" ? "圓圈固定在字格正中間，越大蓋住的越多。" : "每題隨機遮第一層的一塊部件（包圍字只遮裡面），那幾筆不畫、只留虛線框；大螢幕出題和考卷遮的位置一樣。"}</p>
    <div class="group" role="group" aria-label="注音提示"><span>注音提示</span>${[[true, "顯示"], [false, "不顯示"]].map(([v, t]) => `<button class="chip ${(wrMaskOpt.zy !== false) === v ? "on" : ""}" data-wzy="${v ? 1 : 0}" aria-pressed="${(wrMaskOpt.zy !== false) === v}">${t}</button>`).join("")}</div>
    ${wrMaskOpt.zy !== false ? wrZyAdjHtml() : ""}
    <div class="wmprev" aria-label="遮擋方式預覽">${(() => { const c = [...(wrCur() ? wrCur().items.map(it => it.c) : []), "語", "明"].find(x => maskIdxs(x).length); return c ? wrMaskHtml(c, maskIdxs(c)[0], true, "small") : ""; })()}</div>`;
/* 第 3 步「調整題目」拿掉的字（2026-11-10 維護者決定：預設所選的課全部出題，老師可以拿掉不考的字）：
   「課次|字」，螢幕出題和考卷都照這個；抽好題目後跟著「這份題目」存起來（下面 WS） */
const wrSkip = new Set();
let wrAdjOpen = false;
const wrAdjHtml = () => {
  const n = state.lessons.reduce((s, k) => s + wsPick(k).filter(c => !goalSkips(c) && wrSkip.has(k + "|" + c)).length, 0);
  return `<details class="wradj" id="wrAdj" ${wrAdjOpen ? "open" : ""}><summary>調整題目（拿掉不考的字${n ? `，已拿掉 ${n} 個` : ""}）</summary>
    <p class="note" style="margin:6px 0">點字可以拿掉（再點一次放回來）；螢幕出題和考卷都照這裡，抽好題目後跟著「這份題目」存起來。${n ? ` <button class="linkbtn" id="wrAdjAll">全部放回來</button>` : ""}</p>
    ${state.lessons.map(k => `<div class="wradjl"><b>${esc(lessonName(...splitKey(k)))}</b>${wsPick(k).filter(c => !goalSkips(c)).map(c => { const off = wrSkip.has(k + "|" + c);
      return `<button class="wrc ${off ? "off" : ""}" data-k="${esc(k)}" data-c="${esc(c)}" aria-pressed="${!off}" title="${off ? "不考（點一下放回來）" : "要考（點一下拿掉）"}">${esc(c)}</button>`; }).join("")}</div>`).join("")}</details>`;
};
/* ---------- 這份題目（2026-11-10 維護者決定，取代 2026-11-07「不記出過哪些題目」，見 docs/decisions/2026-11-10-writing-saved-sets.md）----------
   抽好的題目（哪些字、順序、語詞、老師換的語詞和讀音、拿掉的字）＋考卷設定存在這台電腦，大螢幕出題和考卷都用同一份，隔天打開可以接著用。
   不存學生寫得對不對（寫字還是不留成績）。只留最近 WR_MAX 份，跟著備份檔走（records.js 的 addBackupPart）。
   一份：{id, at（抽題時間）, used（最後用的時間）, goal, lessons, skip（拿掉的字）, qCount, items:[{c, k, b, w, w0, vs, drop}], exam（考卷設定）} */
const WR_MAX = 10;
let WS = null;   /* 現在這份題目；第 3 步的目標、課次、拿掉的字、題數換了就不算（下次開始時重新抽） */
const wrSets = () => { const v = load(KEYS.writingSets, []); return Array.isArray(v) ? v.filter(s => s && Array.isArray(s.items)) : []; };
const wrSig = () => JSON.stringify([state.goal, [...state.lessons].sort(), [...wrSkip].sort(), state.qCount]);
const setSig = s => JSON.stringify([s.goal, [...s.lessons].sort(), [...(s.skip || [])].sort(), s.qCount ?? null]);
const wrCur = () => WS && setSig(WS) === wrSig() ? WS : null;
function wrSave(){
  if(!WS) return;
  WS.used = new Date().toISOString();
  if(WS.goal === "W4") WS.mask = {...wrMaskOpt};
  if(typeof EX !== "undefined" && EX && EX.raw === WS.items) WS.exam = {vers: examOpt.vers.map(v => ({...v})), w2: examOpt.w2, key: examOpt.key, times: examOpt.times, layout: examOpt.layout};
  store(KEYS.writingSets, [WS, ...wrSets().filter(s => s.id !== WS.id)].slice(0, WR_MAX));
}
function wrDraw(){
  const items = pickItems("", quizPlan()).map(it => {
    const b = splitKey(it.k)[0], w = BOOKS[b].lessons[splitKey(it.k)[1]].sayChar ? "" : wordOf(it.c, b);
    return {c: it.c, k: it.k, b, w, w0: w, vs: {}, ...(state.goal === "W4" ? {mi: wrPickMi(it.c)} : {})};   /* mi：W4 遮第幾塊 */   /* w0：課本的語詞；w：這份題目用的語詞（老師可以在考卷的「調整題目」換）；vs：老師點選的讀音 */
  });
  if(!items.length) return null;
  WS = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), goal: state.goal, lessons: [...state.lessons], skip: [...wrSkip], qCount: state.qCount, items};
  wrSave();
  return WS;
}
const wrEnsure = () => wrCur() || wrDraw();
const wrSetName = s => `${goalName(s.goal)}・${bookName(splitKey(s.lessons[0])[0])} ${s.lessons.map(k => lessonName(...splitKey(k))).join("、")}`;
const wrWhen = iso => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
/* 打開存過的題目：目標、課次、拿掉的字、題數、考卷設定都換回那一份 */
function wrOpen(id){
  const s = wrSets().find(x => x.id === id);
  if(!s || !s.lessons.every(k => { const [b, n] = splitKey(k); return BOOKS[b] && BOOKS[b].lessons[n]; })) return flowNote("這份題目的課次在這個版本的網頁找不到，沒辦法打開。");
  Object.assign(state, {goal: s.goal, lessons: [...s.lessons], qCount: s.qCount ?? null, book: splitKey(s.lessons[0])[0]});
  state.ed = BOOKS[state.book].edition;
  wrSkip.clear(); (s.skip || []).forEach(x => wrSkip.add(x));
  if(s.mask) Object.assign(wrMaskOpt, s.mask);
  if(s.exam && typeof examOpt !== "undefined") Object.assign(examOpt, {vers: s.exam.vers && s.exam.vers.length ? s.exam.vers.map(v => ({...v})) : examOpt.vers, w2: s.exam.w2 || examOpt.w2, key: s.exam.key ?? null, times: s.exam.times || "", layout: s.exam.layout === "two" ? "two" : "fix"});   /* layout：試卷版型，2026-12-28 以前存的題目沒有，照「有訂正區」 */
  WS = s; wrSave(); render(); showStep(3);
}
/* 換電腦：存過的題目跟著備份檔走；還原時和這台電腦的合在一起（同一份不重複），留最近用的 WR_MAX 份 */
addBackupPart("writingSets", () => wrSets(), list => {
  if(!Array.isArray(list)) return;
  const ok = list.filter(s => s && typeof s.id === "string" && Array.isArray(s.items) && Array.isArray(s.lessons) && s.lessons.length && typeof s.goal === "string");
  const all = [...wrSets(), ...ok.filter(s => !wrSets().some(x => x.id === s.id))];
  store(KEYS.writingSets, all.sort((a, b) => String(b.used || b.at).localeCompare(String(a.used || a.at))).slice(0, WR_MAX));
});
let wrListOpen = false;
/* 最近的題目清單：第 1 步（隔天打開網頁還沒選課次，就看得到）和第 3 步都有 */
const wrListHtml = (cur, list) => `<details class="wrsetlist" ${wrListOpen ? "open" : ""}><summary>最近的題目（${list.length} 份，最多留 ${WR_MAX} 份）</summary>
      <table class="wrsets">${list.map(s => `<tr class="${cur && cur.id === s.id ? "on" : ""}"><td>${esc(wrSetName(s))}<small>${esc(wrWhen(s.at))} 抽的・${s.items.filter(it => !it.drop).length} 題${s.exam ? "・印過考卷" : ""}</small></td>
        <td>${cur && cur.id === s.id ? "<small>現在這份</small>" : `<button class="ghost" data-wso="${esc(s.id)}">打開</button>`}</td><td><button class="linkbtn" data-wsd="${esc(s.id)}">刪除</button></td></tr>`).join("")}</table>
      <p class="note" style="margin:4px 0 0">打開就接著用那一份（同樣的字、順序、語詞和考卷設定）。不存學生寫得對不對；存超過 ${WR_MAX} 份時，最久沒用的會自動刪掉；換電腦時跟著備份檔走。</p></details>`;
function renderWrRecent(){   /* setup.js 的 renderGoals 呼叫：寫字評量第 1 步 */
  const box = $("#wrRecent"), list = wrSets();
  if(!box) return;
  box.hidden = !list.length;
  box.innerHTML = list.length ? `<div class="wrset">${wrListHtml(wrCur(), list)}</div>` : "";
  bindWrSet(box);
}
function wrSetHtml(){
  const cur = wrCur(), list = wrSets();
  const n = cur ? cur.items.filter(it => !it.drop).length : 0;
  return `<div class="wrset">
    <p class="sub" style="margin-top:0">這份題目</p>
    <p class="note" style="margin:0 0 6px">${cur ? `<b>${n} 題</b>（${esc(wrWhen(cur.at))} 抽的，已經存在這台電腦）。大螢幕出題和考卷都用這一份，順序一樣。 <button class="linkbtn" id="wrRedraw">重新抽題</button>`
      : "按「開始出題」或「產生考卷」時抽題；抽好的題目會存在這台電腦，大螢幕出題和考卷都用同一份，隔天打開也可以接著用。"}</p>
    ${list.length ? wrListHtml(cur, list) : ""}
  </div>`;
}
function bindWrSet(box){
  const r = box.querySelector("#wrRedraw"), d = box.querySelector(".wrsetlist");
  if(r) r.onclick = () => { wrDraw(); render(); };
  if(d) d.ontoggle = e => { wrListOpen = e.target.open; };
  box.querySelectorAll("[data-wso]").forEach(b => b.onclick = () => wrOpen(b.dataset.wso));
  box.querySelectorAll("[data-wsd]").forEach(b => b.onclick = () => {
    if(!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "確定刪除？再按一次"; return; }
    store(KEYS.writingSets, wrSets().filter(s => s.id !== b.dataset.wsd)); if(WS && WS.id === b.dataset.wsd) WS = null; render();
  });
}
const wrParts = c => { const p = partsOf(c); return p && p.length > 1 ? p : []; };   /* 部件提示用的部件（拆不開就沒有） */

/* ---------- 第 3 步：出題設定（setup.js 的 render 呼叫） ---------- */
function renderWriting(){
  const box = $("#wrSet");
  if(!box || !isWriting()) return;
  if(isWrOnline()){ box.innerHTML = ""; return; }   /* 線上書寫沒有紙筆的出題設定（第 3 步是作答方式） */
  const g = GOALS.find(x => x.id === state.goal), q = quizPlan(), ready = state.lessons.length && q.count > 0 && !step2Miss();
  const manyBooks = new Set(state.lessons.map(k => splitKey(k)[0])).size > 1;
  const lessons = state.lessons.map(k => { const [b, n] = splitKey(k); return manyBooks ? `${bookName(b)} ${lessonName(b, n)}` : lessonName(b, n); }).join("、");
  box.innerHTML = `
    <dl class="wrsum">
      <dt>目標</dt><dd>${esc(g.name)}</dd>
      <dt>課次</dt><dd>${ready ? `${manyBooks ? "" : esc(bookName(splitKey(state.lessons[0])[0])) + " "}${esc(lessons)}` : "還沒選（請回第 2 步）"}</dd>
      <dt>題數</dt><dd>${ready ? `${q.count} 題，${minutes(q.sec)}` : "—"}</dd>
    </dl>
    ${state.lessons.length ? wrAdjHtml() : ""}
    ${g.id === "W4" ? wrMaskOptsHtml() : ""}
    ${ready ? wrSetHtml() : ""}
    <div class="wrways">   <!-- 兩種用法各一張卡片（2026-12-29） -->
      <section class="wrway" aria-labelledby="wrw1">
        <h3 id="wrw1">在大螢幕出題</h3>
        <p class="note">${WRITE_HOW[g.id]}</p>
        <p class="note">${WRITE_HINT[g.id]}</p>
        <p class="note">老師看大家寫完，再按「下一題」。出完全部題目會出現答案頁，可以帶學生對答案。<b>系統不留成績，也不存作答紀錄。</b></p>
        <button class="go" id="wrGo" ${ready ? "" : "disabled"}>開始出題</button>
      </section>
      <section id="wrExam" class="wrway wrexam" aria-labelledby="wrw2"></section>
    </div>`;
  $("#wrGo").onclick = () => { unlockSpeech(); writingStart(); };
  bindWrSet(box);
  box.querySelectorAll("[data-wmh]").forEach(b => b.onclick = () => { wrMaskOpt.how = b.dataset.wmh; wrSave(); render(); });
  box.querySelectorAll("[data-wms]").forEach(b => b.onclick = () => { wrMaskOpt.size = b.dataset.wms; wrSave(); render(); });
  box.querySelectorAll("[data-wzy]").forEach(b => b.onclick = () => { wrMaskOpt.zy = b.dataset.wzy === "1"; wrSave(); render(); });
  if($("#wrZyDraw")) $("#wrZyDraw").onclick = () => { wrDraw(); wrZyOpen = true; render(); };
  if($("#wrZyAdj")){
    const it = i => wrCur().items[+i];
    $("#wrZyAdj").ontoggle = e => { wrZyOpen = e.target.open; };
    box.querySelectorAll("[data-zyr]").forEach(b => b.onclick = () => { const [i, n] = b.dataset.zyr.split("|"), x = it(i); x.vs = {...(x.vs || {}), [x.c]: +n}; delete x.zyx; wrSave(); render(); });
    box.querySelectorAll("[data-zyc]").forEach(b => b.onclick = () => { const x = it(b.dataset.zyc); delete x.zyx; if(x.vs) delete x.vs[x.c]; wrSave(); render(); });
    box.querySelectorAll("[data-zyi]").forEach(inp => inp.onchange = () => {
      const x = it(inp.dataset.zyi), v = inp.value.replace(/\s+/g, "");
      if(v && !ZY_OK.test(v)){ $("#wrZyMsg").textContent = `「${v}」不是注音，請只輸入注音符號和聲調（例如 ㄓㄨㄥˋ）。`; return; }
      if(v) x.zyx = v; else delete x.zyx;
      wrSave(); render();
    });
  }
  if($("#wrAdj")){
    $("#wrAdj").ontoggle = e => { wrAdjOpen = e.target.open; };
    box.querySelectorAll(".wrc").forEach(b => b.onclick = () => { const id = b.dataset.k + "|" + b.dataset.c; wrSkip.has(id) ? wrSkip.delete(id) : wrSkip.add(id); render(); });
    if($("#wrAdjAll")) $("#wrAdjAll").onclick = () => { wrSkip.clear(); render(); };
  }
  if(typeof renderExamOpts === "function") renderExamOpts();   /* 第 2 版：印成考卷（exam.js） */
}

/* ---------- 線上書寫（寫字第 3 版練習版第 1 步，2026-12-21，docs/plans/writing-v3.md 第 7 節） ----------
   首頁「線上書寫評量」卡片進來（?area=wonline，data.js 的 WR_ONLINE_PAGE）就是線上書寫（state.wOnline），不能和紙本切換（2026-12-22）；線上書寫和識字一樣 4 步（setup.js 的 WSTEPS_WO），第 4 步是書寫設定（state.wr），
   按「開始」學生在這台電腦或平板上寫（write-play.js）、存作答紀錄；平板掃 QR code 也可以（tablet.js）。 */
const WR_TOL_NAME = {loose: "寬", mid: "中", strict: "嚴"};
/* 這個模式能開的提示：描寫（W5）已經照著字描，沒有字形尺。默寫的「描寫範字」2026-12-24 拿掉：格子裡出現字就不是默寫，要描就選描寫模式 */
const wrHintsOf = (goal = state.goal) => goal === "W5" ? ["next"] : ["next", "ruler"];
/* 這次的提示設定（紀錄的「提示設定」，2026-12-23 起含「一筆一筆檢查」）、答錯規則（「答錯規則」：再寫一次 retry、看答案就下一題 show、一筆一筆檢查是寫錯的那一筆重寫 stroke） */
const wrHintSet = () => [...(wrChecked() ? ["check"] : []), ...wrHintsOf().filter(h => state.wr.hints.has(h)), ...(wrChecked() && state.wr.pre ? ["pre"] : [])];
const wrRule = () => wrChecked() ? ["stroke"] : wrRetry() ? Array(wrRetry()).fill("retry") : ["show"];
const wrRuleText = () => wrChecked() ? "寫錯的那一筆重寫" : state.goal === "W7" ? `打開比較，蓋起來再寫一次（最多 ${wrRetry()} 次）` : state.wr.retry ? `看答案，再寫一次（最多 ${state.wr.retry} 次）` : "看答案就下一題";
/* 延伸造詞（2026-12-23 維護者選 10-3「先用現有資料」）：各課語詞（shared/lessons.js 的 WORDS、WORDS_ED）裡有這個字、兩個字以上的詞，
   不含這一題的語詞，最多 4 個；沒有就不顯示（739 字裡約四分之三只有一個語詞，之後再補） */
let wrWordIdx = null;
function wrMoreWords(c, w){
  if(!wrWordIdx){
    wrWordIdx = new Map();
    const all = new Set(Object.values(WORDS)); Object.values(WORDS_ED).forEach(o => Object.values(o).forEach(x => all.add(x)));
    for(const x of all) if(x.length > 1) for(const ch of new Set(x)) (wrWordIdx.get(ch) || wrWordIdx.set(ch, []).get(ch)).push(x);
  }
  return (wrWordIdx.get(c) || []).filter(x => x !== w).slice(0, 4);
}
function renderWrOnline(){
  const box = $("#wrOnSet");
  if(!box) return;
  if(!isWrOnline()){ box.innerHTML = ""; return; }
  const w = state.wr, chk = wrChecked(), hs = wrHintsOf(), g = state.goal;
  const chip = (attr, v, on, t) => `<button class="chip ${on ? "on" : ""}" ${attr}="${v}" aria-pressed="${on}">${t}</button>`;
  box.innerHTML = `
    ${g === "W7" ? `<p class="sub">範字看幾秒</p><div class="group">${WR_LOOKS.map(n => chip("data-wlook", n, w.look === n, `${n} 秒`)).join("")}</div>
      <p class="note">做法：看範字（倒數）→ 遮起來 → 靠記憶寫 → 按「寫好了」和範字比一比。忘記了可以按「再看一次」。</p>` : ""}
    <p class="sub">提示</p>
    <div class="group">${g === "W7" ? "" : chip("data-wchk", 1, chk, WR_HINTS.check)}${hs.map(h => chip("data-wh", h, w.hints.has(h), WR_HINTS[h])).join("")}${chk ? chip("data-wpre", 1, !!w.pre, WR_HINTS.pre) : ""}</div>
    <p class="note">${g === "W7" ? "" : `<b>一筆一筆檢查</b>：每寫一筆就告訴學生對不對，寫錯那一筆要重寫，適合剛開始學的學生。沒選的話，整個字寫完按「寫好了」才判斷。<br>`}
      <b>提示下一筆</b>：學生按了，告訴他下一筆寫哪裡。${hs.includes("ruler") ? "<br><b>字形尺</b>：格子裡用淡淡的顏色分區，看得出每個部件要寫多大、放哪裡。" : ""}${chk ? "<br><b>亮下一筆</b>：不用按，每一筆寫之前都會先亮給學生看。" : ""}</p>
    ${chk ? "" : `<p class="sub">寫錯了</p><div class="group">${(g === "W7" ? [1, 2, 3] : [0, 1, 2, 3]).map(n => chip("data-wre", n, wrRetry() === n, g === "W7" ? `看答案，蓋起來再寫一次（最多 ${n} 次）` : n ? `看答案，再寫一次（最多 ${n} 次）` : "看答案就下一題")).join("")}</div>`}
    <p class="sub">學生看到的成績</p>
    ${chk ? `<p class="note">開了「一筆一筆檢查」，每一筆都會看筆畫和筆順。學生常把好幾筆連成一筆寫的話，把上面的「一筆一筆檢查」關掉，這裡就可以選。</p>`
      : `<div class="group">${chip("data-wfull", 1, w.full, "看筆畫和筆順")}</div>
    <p class="note"><b>有選</b>：少一筆、多一筆、好幾筆連成一筆都算沒寫對；順序寫錯會少愛心。<br><b>沒選</b>：只看字寫出來像不像，連成一筆、順序不同都沒關係，適合剛開始學寫字、手比較不靈活的學生。<br>這裡只改學生螢幕上的對錯和愛心。作答紀錄和老師專區一律照筆畫算，所以學生看到「寫對了」，紀錄可能是「沒寫對」；老師覺得算對，可以到作答紀錄的「看筆跡、改判」改。</p>`}
    <p class="sub">寬鬆度：程式判斷要多嚴格（寬＝差不多就算對，嚴＝要寫得很準）</p>
    <div class="group">${Object.entries(WR_TOL_NAME).map(([t, n]) => chip("data-wt", t, w.tol === t, n)).join("")}</div>
    <p class="note">不確定就用「中」。${g === "W5" ? `描寫是照著字寫，比較容易，所以會自動嚴一級（現在用「${WR_TOL_NAME[{loose: "mid", mid: "strict", strict: "strict"}[w.tol]]}」）。` : ""}想先比較看看，可以到「⚙ 細部設定 → 畫面與聲音」打開「線上書寫試寫頁」。</p>`;
  box.querySelectorAll("[data-wchk]").forEach(b => b.onclick = () => { w.chk[wrChkKey()] = !chk; render(); });
  box.querySelectorAll("[data-wlook]").forEach(b => b.onclick = () => { w.look = +b.dataset.wlook; render(); });
  box.querySelectorAll("[data-wh]").forEach(b => b.onclick = () => { w.hints.has(b.dataset.wh) ? w.hints.delete(b.dataset.wh) : w.hints.add(b.dataset.wh); render(); });
  box.querySelectorAll("[data-wpre]").forEach(b => b.onclick = () => { w.pre = !w.pre; render(); });
  box.querySelectorAll("[data-wre]").forEach(b => b.onclick = () => { w.retry = +b.dataset.wre; render(); });
  box.querySelectorAll("[data-wfull]").forEach(b => b.onclick = () => { w.full = !w.full; render(); });
  box.querySelectorAll("[data-wt]").forEach(b => b.onclick = () => { w.tol = b.dataset.wt; render(); });
}
/* 線上書寫的摘要（setup.js 的 renderSummary 呼叫） */
function renderWrSummary(){
  const g = GOALS.find(x => x.id === state.goal), a = ANSWERS.find(x => x.id === state.answer), q = quizPlan(), n = selKids().length, w = state.wr;
  $("#kindBadge").innerHTML = `<span class="badge prac">練習</span>`;
  const rows = [
    ["題目種類", `寫字・${esc(g.name)}${isTeach() ? "（教學模式：先聽語詞、看造詞再寫）" : "（默寫）"}`],
    ["書寫方式", "線上書寫"],
    ...(state.goal === "W7" ? [["範字看幾秒", `${w.look} 秒`]] : []),
    ["檢查方式", WR_CHECK_NAME[wrMode()]],
    ["提示", wrHintSet().map(hintName).join("、") || "不提示"],
    ["寫錯了", wrRuleText()],
    ["學生看到的成績", wrShowFull() ? "看筆畫和筆順" : "只看字形（不看筆畫、筆順）"],
    ["寬鬆度", WR_TOL_NAME[w.tol]],
    ["玩法", playText()],
    ...(useRewards() ? [["主題", themeText(), "請學生點一個主題"]] : []),
    ["課次", state.lessons.length ? esc(lessonsText()) : null],
    ["題目", state.lessons.length && q.count ? `${q.count} 題・${methodName(q.method)}・${minutes(q.sec)}` : null],
    ["作答方式", a.name],
    ...(qrOn() ? [["回傳表單", settings.tabletForm ? "你自己的 Google 表單" : null, "按「產生 QR code」後會一步步教你設定"]] : []),
    ["學生", n && n >= a.min && n <= a.max ? `${selKids().map(c => esc(kidLabel(kidBy(c)))).join("、")}（${n} 位）` : null, n ? `「${a.name}」需要 ${a.min}～${a.max} 位，目前 ${n} 位` : "還沒選"]
  ];
  $("#sum").innerHTML = rows.map(([t, v, miss]) => `<div><dt>${t}</dt><dd class="${v ? "" : "miss"}">${v || miss || "還沒選"}</dd></div>`).join("");
  $("#go").disabled = rows.some(r => !r[1] && r[0] !== "回傳表單");
  $("#go").textContent = qrOn() ? "產生 QR code" : "開始";
}
/* 線上書寫要先下載的字型（collect.js 的 chooseTheme 交給 play.js 的 prepareThen）：題目的字、語詞、部件用楷書，
   看注音寫國字的語詞注音、看注音和看遮擋要寫的字的注音（只有注音的字型），同紙筆的 writingStart */
function wrFontText(){
  const items = state.lessons.flatMap(k => { const b = splitKey(k)[0]; return charsOf(k).map(c => ({c, b, w: wordOf(c, b)})); });
  return {TWKai: items.map(it => it.c + it.w + wrParts(it.c).join("") + (isTeach() ? wrMoreWords(it.c, it.w).join("") : "")).join(""), BpmfKai: state.goal === "W1" ? items.map(it => it.w ? Bpmf.text(it.w) : "").join("") : "",
    BpmfOnly: state.goal === "W1" || state.goal === "W4" ? items.map(wrTarget).join("") : ""};
}

/* ---------- 開始出題 ---------- */
function writingStart(){
  /* 用「這份題目」（和考卷同一份、同樣順序；考卷「調整題目」勾了不考的不出，換過的語詞照換過的） */
  const set = wrEnsure();
  if(!set) return;
  const items = set.items.filter(it => !it.drop).map(it => ({...it, tiles: ""}));
  if(!items.length) return;
  wrSave();
  W = {goal: state.goal, items, pos: 0, seen: 0, answers: false, partN: 0, wordOn: false};
  /* 先下載這次要用的字型：部件、答案頁的字用楷書，語詞（W1、W2 的提示）用注音字型 */
  const kai = items.map(it => it.c + it.w + wrParts(it.c).join("") + (it.zyx || "")).join("");   /* 部件提示、W3 的部件也要楷書 */
  const ruby = items.map(it => it.w ? Bpmf.text(it.w) : "").join("");
  const only = state.goal === "W1" ? items.map(wrTarget).join("") : state.goal === "W4" ? items.map(wrZyChar).join("") : "";   /* W1 要寫的字、W4 題目旁邊的注音（只有注音的字型） */
  /* 教育部筆畫（2026-12-07）：看部件寫字的部件卡、部件提示用；和字型一起在讀取畫面下載，載不到就照舊用文字（整次一致） */
  const go = () => prepareThen(() => { W.useStrokes = Strokes.ready(); wrMakeTiles(); showScreen("#wplay"); wrShow(); }, {TWKai: kai, BpmfKai: ruby, BpmfOnly: only}, true);
  if(W.goal === "W4") loadMaskFix().then(go); else go();   /* 看遮擋寫國字：沒有筆畫的字用聽音補部件的遮擋位置（含人工調整 mask-fix.js） */
}
/* 部件卡（play.js 的 partTiles）：看部件寫字的題目打亂順序；部件提示照書寫順序（有筆畫時照每塊第一筆的先後，沒有就照部件表順序） */
const wrMakeTiles = () => W.items.forEach(it => it.tiles = W.goal === "W3" ? shuffle(partTiles(it.c, W.useStrokes)).map(tileHtml).join("") : "");
const wrHintTiles = c => wrParts(c).length ? partTiles(c, W.useStrokes).sort((a, b) => a.first - b.first) : [];

/* W1：語詞裡要寫的字換成預設的虛線方格＋右邊直排注音（像國語考卷），其他字照常加注音（注音字型）；沒有語詞就只顯示方格和注音。
   注音用「字嗨注音而已」字型（shared/fonts/bpmf-only.woff2）顯示這個字本身：字型只畫注音，聲調、輕聲的位置都排好；
   破音字照 bpmf.js 判斷的讀音（語詞裡的異體字選擇子；沒有語詞用這本課本的讀音 BPMF_CH）。2026-11-10 維護者決定 */
const wrVs = n => n ? String.fromCodePoint(0xE01E0 + n) : "";
function wrTarget(it){   /* 要寫的字＋讀音記號 */
  if(it.w && it.w.includes(it.c)){ const m = Bpmf.text(it.w).match(new RegExp(it.c + "[\u{E01E0}-\u{E01EF}]?", "u")); if(m) return m[0]; }
  return it.c + wrVs((BPMF_CH[it.b] || {})[it.c] || 0);
}
function wrZhuyinHtml(it){
  const hole = ch => `<span class="zyhole"><span class="zybox" aria-hidden="true"></span><span class="zyonly">${esc(ch)}</span></span>`;
  if(!it.w) return hole(wrTarget(it));
  return [...Bpmf.text(it.w).matchAll(/(.)([\u{E01E0}-\u{E01EF}]?)/gu)].map(([, ch, vs]) => ch === it.c ? hole(ch + vs) : `<span class="bpmf">${esc(ch + vs)}</span>`).join("");
}

function wrShow(fresh = true){
  if(!W || W.answers) return;
  const it = W.items[W.pos], n = W.items.length, last = W.pos === n - 1;
  if(fresh) Object.assign(W, {partN: 0, wordOn: false});   /* 換題時提示都收起來 */
  W.seen = Math.max(W.seen, W.pos + 1);
  $("#wProg").textContent = `第 ${W.pos + 1} / ${n} 題`;
  $("#wGoal").textContent = GOALS.find(x => x.id === W.goal).name;
  let body = "";
  if(W.goal === "W1") body = `<div class="wword zy">${wrZhuyinHtml(it)}</div>`;
  if(W.goal === "W2") body = `<button class="wspk"${speakerStyle()} id="wSpk" aria-label="再唸一次">${speakerSvg()}</button>`;
  if(W.goal === "W3") body = `<div class="pieces big" aria-label="拆開的部件">${it.tiles}</div>`;
  if(W.goal === "W4") body = `<div class="wmaskq">${wrMaskZy(it, W.useStrokes, "big")}</div>`;
  /* 提示按鈕（老師點了才出現提示） */
  const ps = W.goal === "W3" ? [] : wrHintTiles(it.c);
  const shown = ps.slice(0, W.partN);
  /* 提示分成左、中、右三格（2026-11-10 維護者要求）：左＝聲音（唸題目／再唸一次）、中＝語詞提示、右＝部件提示；
     每格上面是按鈕、下面是點開的內容；這個題型沒有的那一格空著，位置固定 */
  const cell = (cls, inner) => `<div class="whcell ${cls}">${inner}</div>`;
  const left = cell("say", `<button class="ghost whint"${speakerStyle()} data-wh="say">${speakerSvg()}<span>${W.goal === "W2" ? "再唸一次" : "唸題目"}</span></button>`);
  const mid = cell("word", W.goal === "W2" && it.w ? `<button class="ghost whint" data-wh="word" ${W.wordOn ? "disabled" : ""}>語詞提示</button>
      ${W.wordOn ? `<div class="wword bpmf whword">${esc(Bpmf.blank(it.w, it.c, "○"))}</div>` : ""}` : "");
  const right = cell("part", ps.length ? `<button class="ghost whint" data-wh="part" ${W.partN >= ps.length ? "disabled" : ""}>${W.partN ? `再多一個部件（${W.partN}/${ps.length}）` : "部件提示"}</button>
      ${shown.length ? `<div class="pieces wparts" aria-label="部件提示">${shown.map(tileHtml).join("")}</div>` : ""}` : "");   /* 部件提示不標筆畫出處（2026-12-07 維護者要求：提示要讓學生看清楚，出處在平台上已標示） */
  $("#wStage").innerHTML = `<div class="wnum">${W.pos + 1}</div>${body}<div class="whints">${left}${mid}${right}</div>`;
  $("#wStage").hidden = false; $("#wAns").hidden = true; $("#wNavQ").hidden = false;
  $("#wSay").hidden = true;   /* 「再唸一次」改放在提示的左格 */
  $("#wPrevQ").disabled = W.pos === 0;
  $("#wNextQ").textContent = last ? "看答案" : "下一題";
  $("#wEnd").hidden = last;
  const spk = $("#wSpk"); if(spk) spk.onclick = wrSay;
  $("#wStage").querySelectorAll("[data-wh]").forEach(bt => bt.onclick = () => {
    const h = bt.dataset.wh;
    if(h === "say") return wrSay();
    if(h === "word") W.wordOn = true;
    if(h === "part") W.partN = Math.min(ps.length, W.partN + 1);
    wrShow(false);
  });
  if(fresh && W.goal === "W2") wrSay();   /* 聽音寫字一出題就唸；看注音、看部件要老師按「唸題目」 */
}
const wrSay = () => { if(W && !W.answers) speak(promptOf(W.items[W.pos])); };

/* ---------- 答案頁：出過的題目（中途按「結束」只列出過的） ---------- */
function wrAnswers(){
  if(!W) return;
  W.answers = true;
  if("speechSynthesis" in window) speechSynthesis.cancel();
  const list = W.items.slice(0, W.seen);
  const ask = it => W.goal === "W1" ? `<span class="wword zy small">${wrZhuyinHtml(it)}</span>`
    : W.goal === "W3" ? `<span class="pieces">${partTiles(it.c, W.useStrokes).map(tileHtml).join("")}</span>`
    : W.goal === "W4" ? wrMaskZy(it, W.useStrokes, "small")
    : esc(it.w ? `${it.w}的${it.c}` : it.c);
  $("#wProg").textContent = `答案（${list.length} 題）`;
  $("#wStage").hidden = true; $("#wNavQ").hidden = true; $("#wEnd").hidden = true;
  $("#wAns").hidden = false;
  $("#wAns").innerHTML = `<table class="wanstab"><thead><tr><th>題號</th><th>題目</th><th>答案</th></tr></thead><tbody>
      ${list.map((it, i) => `<tr><td class="n">${i + 1}</td><td class="q">${ask(it)}</td><td class="a">${esc(it.c)}${it.w ? `<small>${esc(it.w)}</small>` : ""}</td></tr>`).join("")}
    </tbody></table>
    <p class="note">系統不留成績。要再練一次，可以按「同樣的字再出一次」（順序重新打亂）。</p>
    <div class="row" style="justify-content:center"><button class="go" id="wAgain">同樣的字再出一次</button><button class="ghost" id="wHome">回到設定</button></div>`;
  $("#wAgain").onclick = () => {
    W.items = shuffle(W.items.slice(0, W.seen)); wrMakeTiles();
    Object.assign(W, {pos: 0, seen: 0, answers: false}); unlockSpeech(); wrShow();
  };
  $("#wHome").onclick = wrQuit;
}
function wrQuit(){
  if("speechSynthesis" in window) speechSynthesis.cancel();
  W = null; showScreen("#setup"); render();
}
const wrStep = d => {
  if(!W || W.answers) return;
  if(d > 0 && W.pos === W.items.length - 1) return wrAnswers();
  W.pos = Math.max(0, Math.min(W.items.length - 1, W.pos + d)); wrShow();
};
$("#wNextQ").onclick = () => wrStep(1);
$("#wPrevQ").onclick = () => wrStep(-1);
$("#wSay").onclick = wrSay;
$("#wEnd").onclick = () => wrAnswers();
$("#wQuit").onclick = wrQuit;
/* 鍵盤：→、空白鍵、Enter 下一題，← 上一題（老師用簡報筆也能換題） */
document.addEventListener("keydown", e => {
  if(!W || W.answers || $("#wplay").hidden || e.target.closest("input,textarea,select")) return;
  if(e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;   /* 按鈕自己會處理空白鍵和 Enter，不要多換一題 */
  if(e.key === "ArrowRight" || e.key === " " || e.key === "PageDown"){ e.preventDefault(); wrStep(1); }
  if(e.key === "ArrowLeft" || e.key === "PageUp"){ e.preventDefault(); wrStep(-1); }
});
