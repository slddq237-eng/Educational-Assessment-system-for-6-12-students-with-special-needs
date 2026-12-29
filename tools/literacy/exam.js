/* =========================================================
   識字評量：寫字組第 2 版「輸出考卷」（tools/literacy/exam.js，2026-11-10 E3／E10）
   規格（維護者 2026-11-10 決定，見 docs/design/writing-design.md）：
   - A4 直式。第一排：單元、課別、班級、座號、姓名、日期（單元、課別先帶入所選的課本和課次，印之前可以直接改）。
   - 接著是考試方法（依題型預設一句，印之前可以改），再來是考題。
   - 每一題由左到右：題目 → 答案格 → 一條直的虛線（摺線，可以摺起來蓋住答案） → 訂正格 4 格（2026-11-10 維護者從 3 格改成 4 格）。
   - 考試方法下面有一段訂正方法：1. 看一看 2. 摺起來 3. 訂正（看過正確的字以後摺起來蓋住，自己寫出來，主動書寫才記得住）。
   - 格子三種大小：小 1.5、中 1.8（預設）、大 2.2 公分；格線預設十字格。
   - 「字形尺提示」可勾選：照這個字的結構（shared/parts-api.js 的 Parts.struct：左右、上下、包圍…）畫虛線分區，
     左右、上下、左中右、上中下的分線照字的比例（shared/ruler.js，2026-11-10 維護者要求；表裡沒有的字從正中間分），
     每一塊一種淡色底（第一塊淡藍、第二塊淡黃、第三塊淡綠，2026-10-21 E9 定的樣式）；訂正格的提示跟著答案格。
     沒有分區的字（獨體字、交疊）照樣用十字格。黑白印表機印不出底色，虛線還在。
   - 題目欄：W1 語詞，題目的空格就是答案格（右邊直排注音），同一個語詞的字合併成一題；W2 只有題號（老師唸題），
     老師選考國字（1 格）或語詞（格子照字數）；
     W3 拆開的部件；W4 被遮住一部分的字（遮擋方式、遮哪一塊和大螢幕一樣，writing.js 的 wrMaskHtml，2026-12-08）。可以另印一張答案頁給老師（W2 唸題用）。
   - 試卷版型（2026-12-28 維護者要求）：老師選「有訂正區」（上面的排法，預設）或「兩欄題目」（沒有摺線、訂正方法、訂正格，左右兩欄都是題目；examOpt.layout）。
   - 不留成績、不存紀錄（同第 1 版）。題目和螢幕出題用同一套抽字（play.js 的 pickItems、setup.js 的 quizPlan）。
   用到 writing.js 的 wrZhuyinHtml、wrTarget、wrParts、WRITE_HOW；play.js 的 prepareThen、showScreen。
   ========================================================= */
const EXAM_SIZES = [["s", "小", 1.5], ["m", "中", 1.8], ["l", "大", 2.2]];   /* 格子邊長（公分） */
const EXAM_FIX = 4;   /* 訂正格幾格 */
/* 訂正方法：寫幾遍由老師在第 3 步填（2026-11-10 維護者要求）；沒填就印「寫 ___ 遍」，老師在紙上自己寫 */
const examTimes = () => examOpt.times ? `<b class="extimes">${esc(examOpt.times)}</b>` : `<span class="exblank"></span>`;
const EXAM_HOW_FIX = () => `<b class="exhowtitle">訂正方法</b><span><b>1. 看一看</b>：看正確的字。</span><span><b>2. 摺起來</b>：沿著虛線摺，蓋住題目和答案。</span><span><b>3. 訂正</b>：不看答案自己寫 ${examTimes()} 遍。</span>`;
const EXAM_METHOD = {
  W1: "看注音，在格子裡寫出國字。",
  W2: "聽老師唸，在格子裡寫出國字。",
  W3: "把部件組合起來，在格子裡寫出國字。",
  W4: "看被遮住一部分的字，在格子裡寫出完整的國字。"
};
const examOpt = {size: "m", ruler: false, vers: [{size: "m", ruler: false}], w2: "char", key: null, times: "", teach: false, layout: "fix"};   /* vers：要印的版本（格子大小＋有沒有字形尺），可以好幾個；size、ruler 是排版時「這一個版本」用的 */   /* 這次打開網頁時記得（不存起來）；key：null＝照預設（聽音寫字預設要印答案頁） */
const examKey = (g = state.goal) => examOpt.key ?? g === "W2";
/* 老師寫正確答案的格子只給「一題一個字」的功能：聽音寫字考國字、看部件寫字（2026-11-11 維護者決定）；考語詞、看注音寫國字沒有，老師寫在空白處 */
const examTeachOk = (g = state.goal) => g === "W3" || g === "W4" || (g === "W2" && examOpt.w2 === "char");
/* 試卷版型（2026-12-28 維護者要求）：fix＝有訂正區（預設）；two＝左右兩欄都是題目，沒有訂正區，也沒有老師格 */
const EXAM_LAYOUTS = [["fix", "有訂正區"], ["two", "兩欄題目（沒有訂正區）"]];
const examTwo = () => examOpt.layout === "two";
const examTeach = () => !examTwo() && !!examOpt.teach && examTeachOk();
let EX = null;   /* 這次的考卷：goal、items */

/* ---------- 第 3 步：考卷設定（writing.js 的 renderWriting 呼叫） ---------- */
function renderExamOpts(){
  const box = $("#wrExam");
  if(!box) return;
  const g = state.goal, ready = state.lessons.length && quizPlan().count > 0 && !step2Miss();
  box.innerHTML = `
    <h3 id="wrw2">印成考卷</h3>
    <div class="group" role="group" aria-label="試卷版型"><span>試卷版型</span>${EXAM_LAYOUTS.map(([id, t]) => `<button class="chip ${examOpt.layout === id ? "on" : ""}" data-exl="${id}" aria-pressed="${examOpt.layout === id}">${t}</button>`).join("")}</div>
    ${examTwo() ? `<p class="note" style="margin:0 0 8px">左右兩欄都是題目，題號先排左欄再排右欄；沒有摺線、訂正方法和訂正格。</p>` : ""}
    <p class="note" style="margin:0 0 4px">可以勾好幾種，一次印出好幾個版本給不同程度的學生（題目和順序都一樣）。</p>
    <table class="exvers"><tr><th>格子</th><th>一般（十字格）</th><th>有提示（字形尺）</th></tr>
      ${EXAM_SIZES.map(([id, name, cm]) => `<tr><td>${name}（${cm} 公分）</td>${[false, true].map(r => `<td><label><input type="checkbox" data-exv="${id}|${r ? 1 : 0}" aria-label="${name}格${r ? "字形尺提示" : "十字格"}" ${examOpt.vers.some(v => v.size === id && v.ruler === r) ? "checked" : ""}></label></td>`).join("")}</tr>`).join("")}
    </table>
    <p class="note" style="margin:2px 0 8px">字形尺：格子裡用虛線和淡淡的顏色分區，學生看得出字的每一部分要寫多大、放哪裡。</p>
    ${g === "W2" ? `<div class="group" role="group" aria-label="學生寫什麼"><span>考</span>${[["char", "國字（1 格）"], ["word", "語詞（格子照語詞的字數）"]].map(([id, t]) => `<button class="chip ${examOpt.w2 === id ? "on" : ""}" data-exw="${id}" aria-pressed="${examOpt.w2 === id}">${t}</button>`).join("")}</div>
      <p class="note" style="margin:0 0 6px">聽音寫字的考卷只印題號，由老師唸題（考語詞時唸語詞，考國字時唸「蜜蜂的蜂」）。同一個語詞只考一次。</p>` : ""}
    ${examTwo() ? "" : `<label class="wrchk wrtimes">訂正寫 <input type="number" id="exTimes" min="1" max="20" inputmode="numeric" value="${esc(examOpt.times)}" placeholder="空白" style="width:5em"> 遍（可以不填，印出來再用筆寫）</label>
    ${examTeachOk(g) ? `<label class="wrchk"><input type="checkbox" id="exTeach" ${examOpt.teach ? "checked" : ""}> 每題後面多 1 格，讓老師寫正確答案給學生看</label>` : `<p class="note" style="margin:0 0 6px">這種考卷沒有「老師寫正確答案」的格子，老師可以寫在中間空白的地方。</p>`}`}
    <label class="wrchk"><input type="checkbox" id="exKey" ${examKey(g) ? "checked" : ""}> 另印一張答案頁（給老師${g === "W2" ? "唸題、" : ""}對答案）</label>
    <button class="go" id="exGo" ${ready && examOpt.vers.length ? "" : "disabled"}>產生考卷</button>`;
  box.querySelectorAll("[data-exv]").forEach(c => c.onchange = () => {
    const [size, r] = c.dataset.exv.split("|"), ruler = r === "1";
    examOpt.vers = examOpt.vers.filter(v => !(v.size === size && v.ruler === ruler));
    if(c.checked) examOpt.vers.push({size, ruler});
    examOpt.vers.sort((a, b) => EXAM_SIZES.findIndex(x => x[0] === a.size) - EXAM_SIZES.findIndex(x => x[0] === b.size) || a.ruler - b.ruler);
    $("#exGo").disabled = !examOpt.vers.length || !state.lessons.length || !!step2Miss();
  });
  box.querySelectorAll("[data-exw]").forEach(b => b.onclick = () => { examOpt.w2 = b.dataset.exw; renderExamOpts(); });
  box.querySelectorAll("[data-exl]").forEach(b => b.onclick = () => { examOpt.layout = b.dataset.exl; renderExamOpts(); });
  if($("#exTeach")) $("#exTeach").onchange = e => { examOpt.teach = e.target.checked; };
  $("#exKey").onchange = e => { examOpt.key = e.target.checked; };
  if($("#exTimes")) $("#exTimes").oninput = e => { const v = Math.round(+e.target.value); examOpt.times = v >= 1 && v <= 20 ? String(v) : ""; };
  $("#exGo").onclick = examStart;
}

/* ---------- 產生考卷 ---------- */
function examStart(){
  /* 用「這份題目」（writing.js 的 WS，和大螢幕出題同一份）；EX.raw 就是 WS.items，老師在「調整題目」改的會跟著存起來（wrSave） */
  const set = wrEnsure();
  if(!set) return;
  const items = set.items;
  EX = {goal: state.goal, raw: items};
  examBuild(); wrSave();
  const kai = items.map(it => it.c + it.w + wrParts(it.c).join("") + (it.zyx || "")).join("") + "正確答案老師寫題號單元課別班級座號姓名日期答案訂正摺線看注音聽老師唸把部件組合起來在格子裡寫出國字被遮住一部分的完整一二三四五六七八九十";
  const ruby = items.map(it => it.w ? Bpmf.text(it.w) : "").join("");
  const only = EX.goal === "W1" ? items.map(wrTarget).join("") : EX.goal === "W4" ? items.map(wrZyChar).join("") : "";   /* 要寫的字的注音（只有注音的字型） */
  const go = () => prepareThen(() => { showScreen("#wexam"); $("#exAdj").open = false; examRender(); examAdjRender(); }, {TWKai: kai, BpmfKai: ruby, BpmfOnly: only}, EX.goal === "W3" || EX.goal === "W4");
  if(EX.goal === "W4") loadMaskFix().then(go); else go();
}

/* ---------- 太長的語詞不出題、調整題目（2026-11-10 維護者決定） ----------
   5 個字以上的語詞（例如「放之四海而皆準」）排不進一行，看注音寫國字、聽寫考語詞時這個字先不出題，預覽上方提醒老師；
   老師可以在「調整題目」換成課本裡其他有這個字的語詞，或自己輸入（4 個字以內）。只用在這一份考卷，不存起來。
   自己輸入的語詞，系統判斷不了破音字的讀音，看注音寫國字要讓老師點選（shared/bpmf-read.js）。 */
const EXAM_LONG = 5;
const hanLen = w => [...(w || "")].filter(ch => /\p{Script=Han}/u.test(ch)).length;
const examLongOut = () => EX.goal === "W1" || (EX.goal === "W2" && examOpt.w2 === "word");
function examBuild(){
  const use = EX.raw.filter(it => !it.drop);   /* drop：老師在「調整題目」勾了不考（2026-11-10 維護者要求） */
  EX.excluded = examLongOut() ? use.filter(it => hanLen(it.w) >= EXAM_LONG) : [];
  EX.items = examGroup(use.filter(it => !EX.excluded.includes(it)).map(it => ({...it, cs: [it.c]})), EX.goal);
  EX.picked = use.length - EX.excluded.length;
  wrSave();   /* 老師換的語詞、讀音、勾的不考，跟著這份題目存起來（writing.js） */
}
let examWords = null;   /* 課本裡所有的語詞（找替換的語詞用） */
function examCands(it){
  if(!examWords) examWords = [...new Set([...Object.values(WORDS), ...(typeof WORDS_ED !== "undefined" ? Object.values(WORDS_ED).flatMap(m => Object.values(m)) : [])])];
  return [...new Set([it.w0, ...examWords.filter(w => w.includes(it.c) && hanLen(w) < EXAM_LONG)])].filter(Boolean);
}
/* 語詞裡的字有沒有注音字型（自己輸入的字可能不在網站的注音字型裡，就不會有注音） */
const hasBpmf = ch => document.fonts && [...document.fonts].some(f => f.family.replace(/["']/g, "") === "BpmfKai" && rangeHits(f.unicodeRange, new Set([ch.codePointAt(0)])));
/* 楷書字型（題目、答案頁的字）有沒有收這個字；沒收的字會顯示成系統預設字型，字形可能不對 */
const hasKai = ch => !document.fonts || ![...document.fonts].some(f => f.family.replace(/["']/g, "") === "TWKai") || [...document.fonts].some(f => f.family.replace(/["']/g, "") === "TWKai" && rangeHits(f.unicodeRange, new Set([ch.codePointAt(0)])));
function examAdjRender(){
  const box = $("#exAdjBody"), sum = $("#exAdj summary");
  if(!box || !EX) return;
  const g = EX.goal, showRead = g === "W1";
  const long = EX.excluded.map(it => `${it.c}（${it.w}）`).join("、");
  $("#exLong").hidden = !long;
  $("#exLong").innerHTML = long ? `⚠️ 這些字的語詞太長（${EXAM_LONG} 個字以上），排不進一行，<b>這次沒有出題</b>：${esc(long)}。可以打開下面的「調整題目」換一個語詞。` : "";
  const dropN = EX.raw.filter(it => it.drop).length;
  sum.textContent = `調整題目（拿掉不考的字、換語詞或自己輸入；跟著這份題目存起來，大螢幕出題也照這裡）${EX.excluded.length ? `：${EX.excluded.length} 個字沒有出題` : ""}${dropN ? `；拿掉 ${dropN} 個字` : ""}`;
  box.innerHTML = `<table class="exadjtab"><tr><th>不考</th><th>字</th><th>語詞</th>${showRead ? "<th>讀音（自己輸入的語詞，破音字請點選）</th>" : ""}<th></th></tr>
    ${EX.raw.map((it, i) => {
      const cands = examCands(it), custom = !cands.includes(it.w);
      const polys = showRead && custom && it.w ? [...new Set([...it.w])]   /* 只有自己輸入的語詞要點選讀音（課本語詞的讀音系統判斷好了） */.filter(ch => typeof BPMF_READ !== "undefined" && BPMF_READ[ch]) : [];
      const reads = polys.map(ch => { const rs = BPMF_READ[ch].split("|"), m = Bpmf.text(it.w).match(new RegExp(ch + "([\\u{E01E0}-\\u{E01EF}])?", "u")), cur = ch in it.vs ? it.vs[ch] : m && m[1] ? m[1].codePointAt(0) - 0xE01E0 : 0;
        return `<span class="exread"><b>${esc(ch)}</b>${rs.map((r, n) => `<button class="chip ${n === cur ? "on" : ""}" data-i="${i}" data-ch="${esc(ch)}" data-n="${n}">${esc(r)}</button>`).join("")}</span>`; }).join("");
      const noFont = showRead && it.w ? [...it.w].filter(ch => /\p{Script=Han}/u.test(ch) && ch !== it.c && !hasBpmf(ch)) : [];
      const out = EX.excluded.includes(it);
      return `<tr class="${out || it.drop ? "out" : ""}"><td><input type="checkbox" data-drop="${i}" ${it.drop ? "checked" : ""} aria-label="不考「${esc(it.c)}」"></td><td class="c"><input type="text" class="exchar" data-c="${i}" value="${esc(it.c)}" maxlength="2" aria-label="第 ${i + 1} 題要寫的字" title="可以改成別的字">${hasKai(it.c) ? "" : `<small class="warn">「${esc(it.c)}」不在網站的楷書字型裡，題目和答案頁可能不是楷書字形</small>`}${it.c0 ? `<small>自己改的（課本是「${esc(it.c0)}」）</small>` : it.added ? `<small>自己加的</small>` : `<small>${esc(lessonName(...splitKey(it.k)))}</small>`}</td>
        <td><select data-i="${i}">${cands.map(w => `<option ${w === it.w ? "selected" : ""} value="${esc(w)}">${esc(w)}${w === it.w0 ? "（課本）" : ""}${hanLen(w) >= EXAM_LONG ? "（太長，不出題）" : ""}</option>`).join("")}<option value="" ${custom ? "selected" : ""}>自己輸入…</option></select>
          ${custom ? `<input type="text" data-i="${i}" value="${esc(it.w)}" maxlength="8" placeholder="輸入有「${esc(it.c)}」的語詞" style="width:9em">` : ""}
          ${noFont.length ? `<small class="warn">「${esc(noFont.join(""))}」不在注音字型裡，沒有注音</small>` : ""}</td>
        ${showRead ? `<td>${reads || (it.w ? "—" : "")}</td>` : ""}
        <td>${it.drop ? `<small class="warn">不考</small>` : out ? `<small class="warn">沒有出題</small>` : ""}</td></tr>`;
    }).join("")}</table>
    <p style="margin:8px 0 0">自己加一題：<input type="text" id="exAddC" maxlength="2" placeholder="一個字" style="width:5em"> <button class="ghost" id="exAdd">加進題目</button></p>
    <p class="note" id="exAdjMsg" style="margin:6px 0 0">字欄可以直接改成別的字（一次一個國字），語詞會換成課本裡有這個字的語詞，也可以再自己輸入。</p>`;
  const msg = t => $("#exAdjMsg").textContent = t;
  /* 換字／加字：只收一個國字；看部件寫字要拆得開；要先下載這個字的字型才重畫 */
  const okChar = ch => {
    if([...ch].length !== 1 || !/\p{Script=Han}/u.test(ch)) return msg("請輸入一個國字。"), false;
    if(g === "W3" && !wrParts(ch).length) return msg(`「${ch}」拆不開部件，看部件寫字沒辦法出這個字。`), false;
    if(g === "W4" && !maskIdxs(ch).length) return msg(`「${ch}」拆不開部件，看遮擋寫國字沒辦法出這個字。`), false;
    msg(hasKai(ch) ? "" : `「${ch}」不在網站的楷書字型裡，沒有字形可以顯示，題目和答案頁可能不是楷書。`);
    return true;
  };
  const firstWord = (ch, b) => { const w = wordOf(ch, b); return w && hanLen(w) < EXAM_LONG ? w : (examCands({c: ch, w0: ""})[0] || ""); };
  const refresh = (chars) => {
    examBuild();
    const texts = {TWKai: chars + EX.raw.map(x => x.w + wrParts(x.c).join("")).join(""), BpmfKai: EX.raw.map(x => x.w ? Bpmf.text(x.w) : "").join(""), BpmfOnly: g === "W1" ? EX.raw.map(wrTarget).join("") : ""};
    loadFonts(fontsToLoad(texts), () => {}, 4000).then(() => { examRender(); examAdjRender(); });
  };
  box.querySelectorAll("input[data-c]").forEach(inp => inp.onchange = () => {
    const it = EX.raw[+inp.dataset.c], ch = inp.value.trim();
    if(ch === it.c) return;
    if(!okChar(ch)){ inp.value = it.c; return; }
    if(!it.c0 && !it.added) it.c0 = it.c;
    if(it.c0 === ch) delete it.c0;
    it.c = ch; it.w0 = firstWord(ch, it.b); it.w = it.w0; it.vs = {};
    refresh(ch);
  });
  $("#exAdd").onclick = () => {
    const ch = $("#exAddC").value.trim(), last = EX.raw[EX.raw.length - 1];
    if(!okChar(ch)) return;
    const w = firstWord(ch, last.b);
    EX.raw.push({c: ch, k: last.k, b: last.b, w, w0: w, vs: {}, added: true});
    refresh(ch);
  };
  const apply = (it, w) => {
    if(w && !w.includes(it.c)) return $("#exAdjMsg").textContent = `語詞裡要有「${it.c}」。`;
    if(hanLen(w) >= EXAM_LONG) return $("#exAdjMsg").textContent = `語詞要 ${EXAM_LONG - 1} 個字以內，才排得進一行。`;
    it.w = w; it.vs = {}; examBuild();
    const texts = {TWKai: w, BpmfKai: w ? Bpmf.text(w) : "", BpmfOnly: g === "W1" ? wrTarget(it) : ""};
    loadFonts(fontsToLoad(texts), () => {}, 4000).then(() => { examRender(); examAdjRender(); });
  };
  box.querySelectorAll("select[data-i]").forEach(s => s.onchange = () => { const it = EX.raw[+s.dataset.i]; if(s.value) apply(it, s.value); else { it.w = ""; it.vs = {}; examAdjRender(); } });
  box.querySelectorAll("input[data-i]").forEach(inp => inp.onchange = () => apply(EX.raw[+inp.dataset.i], inp.value.trim()));
  box.querySelectorAll("input[data-drop]").forEach(c => c.onchange = () => {
    const it = EX.raw[+c.dataset.drop];
    if(c.checked && EX.raw.filter(x => !x.drop).length <= 1){ c.checked = false; return $("#exAdjMsg").textContent = "至少要留一題。"; }
    it.drop = c.checked; examBuild(); examRender(); examAdjRender();
  });
  box.querySelectorAll("button[data-ch]").forEach(bt => bt.onclick = () => { const it = EX.raw[+bt.dataset.i]; it.vs[bt.dataset.ch] = +bt.dataset.n; examBuild(); examRender(); examAdjRender(); });
}

/* 一個格子：十字格，或字形尺（結構虛線＋淡色底）。畫法搬到 shared/ruler-cell.js（2026-11-12），這裡只決定這一份考卷要不要用字形尺 */
function cellHtml(c){ return RulerCell.html(c, {ruler: examOpt.ruler}); }

/* 同一個語詞的字合併成一題（2026-11-10 維護者決定）：
   W1 看注音寫國字：「雨天的雨」「雨天的天」分開出，一題的題目會露出另一題的答案，所以同一個語詞裡這次要考的字放在同一題，一題有好幾個空格；
   W2 聽寫考語詞：同一個語詞只考一次，格子數照語詞的字數。W2 考國字、W3 看部件不合併。 */
function examGroup(items, goal){
  const word = goal === "W2" && examOpt.w2 === "word";
  if(goal !== "W1" && !word) return items;
  const out = [], byWord = new Map();
  for(const it of items){
    const key = it.w && it.w.includes(it.c) ? it.b + "|" + it.w : "";
    if(word){
      if(key && byWord.has(key)) continue;
      const g = {...it, cs: it.w ? [...it.w].filter(ch => /\p{Script=Han}/u.test(ch)) : [it.c]}; out.push(g); if(key) byWord.set(key, g); continue;   /* 「海倫‧凱勒」的「‧」不給格子 */
    }
    if(key && byWord.has(key)){ const g = byWord.get(key); if(!g.cs.includes(it.c)) g.cs.push(it.c); continue; }
    const g = {...it, cs: [it.c]}; out.push(g); if(key) byWord.set(key, g);
  }
  /* 合併的題目：空格照語詞裡的順序 */
  for(const g of out) if(g.w && g.cs.length > 1 && !word) g.cs.sort((x, y) => g.w.indexOf(x) - g.w.indexOf(y));
  return out;
}

/* W1：題目裡的空格就是答案格（2026-11-10 維護者決定）：格子照選的大小、有十字格或字形尺，右邊是直排注音；其他字照常加注音 */
function examAskW1(it){
  const hole = ch => `<span class="exhole">${cellHtml(ch[0])}<span class="zyonly">${esc(ch)}</span></span>`;
  if(!it.w) return hole(wrTarget(it));
  const vsOf = (ch, vs) => it.vs && ch in it.vs ? wrVs(it.vs[ch]) : vs;   /* 老師點選的讀音優先 */
  return [...Bpmf.text(it.w).matchAll(/(.)([\u{E01E0}-\u{E01EF}]?)/gu)].map(([, ch, vs]) => it.cs.includes(ch) ? hole(ch + vsOf(ch, vs)) : `<span class="bpmf">${esc(ch + vsOf(ch, vs))}</span>`).join("");
}
function examAsk(it){
  if(EX.goal === "W1") return `<span class="exq exw1">${examAskW1(it)}</span>`;
  if(EX.goal === "W3"){
    /* 部件分成兩列（2026-11-11 維護者決定）：上排多一個（5 個部件＝3＋2），兩列疊起來剛好和答案格一樣高；一個部件只有一列 */
    /* 2026-12-07 起有教育部筆畫就用筆畫部件卡（play.js 的 partTiles，同一比例）；考卷不另外印出處（維護者決定：平台上已標示，docs/decisions/2026-12-07-exam-no-stroke-credit.md） */
    const ps = wrParts(it.c).length ? partTiles(it.c, Strokes.ready()) : [], k = Math.ceil(ps.length / 2), tile = tileHtml;
    const rows = ps.length > 1 ? [ps.slice(0, k), ps.slice(k)] : [ps];
    return `<span class="pieces exq">${rows.map(r => `<span class="prow">${r.map(tile).join("")}</span>`).join("")}</span>`;
  }
  if(EX.goal === "W4") return `<span class="exq exw4">${wrMaskZy(it, true, "exmask")}</span>`;   /* 看遮擋寫國字：一個字格大小，右邊直排注音（2026-12-08） */
  return "";   /* 聽音寫字只印題號（2026-11-10 維護者決定） */
}
const nb = t => t.replace(/ /g, "\u00a0");   /* 表頭太長要換行時，只在「、」後面換，「第 1 課」「康軒 五上」不拆開 */
const w2Word = () => EX.goal === "W2" && examOpt.w2 === "word";

function examRenderOne(land = false){   /* land：這一版橫排（只有大格直排放不下才橫排，examRender 決定） */
  const [b0] = splitKey(state.lessons[0]), manyBooks = new Set(state.lessons.map(k => splitKey(k)[0])).size > 1;
  const unit = manyBooks ? [...new Set(state.lessons.map(k => bookName(splitKey(k)[0])))].join("、") : bookName(b0);
  /* 課別：連續的課寫成「第 1～3 課」（表頭一格寫得下，不要換行，2026-11-10 維護者要求） */
  const lessons = [...new Set(state.lessons.map(k => splitKey(k)[0]))].map(b => {
    const ns = state.lessons.filter(k => splitKey(k)[0] === b).map(k => splitKey(k)[1]).sort((x, y) => x - y), parts = [];
    for(let i = 0; i < ns.length; i++){
      let j = i; while(j + 1 < ns.length && +ns[j + 1] === +ns[j] + 1 && ns[j] !== "0") j++;
      parts.push(ns[i] === "0" ? lessonName(b, "0") : j > i ? `第 ${ns[i]}～${ns[j]} 課` : lessonName(b, ns[i])); i = j;
    }
    return (manyBooks ? bookName(b) + " " : "") + parts.join("、");
  }).join("、");
  const cm = EXAM_SIZES.find(s => s[0] === examOpt.size)[2];
  /* 表頭兩排（2026-11-10 維護者要求）：上排單元、課別、考試方法（題型名稱）、日期；下排班級、座號、姓名（姓名格比較寬） */
  const goalName = GOALS.find(x => x.id === EX.goal).name;
  const two = examTwo();   /* 兩欄題目（沒有訂正區） */
  const head = first => `<table class="exhead"><tr>
      <th>單元</th><td contenteditable="true">${esc(nb(unit))}</td><th>課別</th><td contenteditable="true">${esc(nb(lessons))}</td>
      <th>考試方法</th><td contenteditable="true">${esc(goalName)}</td><th>日期</th><td class="blank d"></td></tr></table>
    <table class="exhead exhead2"><tr><th>班級</th><td class="blank c"><span class="excls"><i></i>年<i></i>班</span></td><th>座號</th><td class="blank s"></td><th>姓名</th><td class="blank n"></td></tr></table>
    ${first ? `<p class="exmethod" contenteditable="true">${esc(EXAM_METHOD[EX.goal])}</p>${two ? "" : `<p class="exhowfix" contenteditable="true">${EXAM_HOW_FIX()}</p>`}` : ""}`;
  const g = EX.goal, mm = cm * 10, P = $("#exPages");
  /* 大格改成 A4 橫印（2026-11-10 維護者決定）：一列寬 27.3 公分，一題有好幾個空格也放得下，空格不用縮小；小格、中格直印 */
  const pageW = land ? 297 : 210, pageH = land ? 210 : 297, sheetCls = land ? "exsheet land" : "exsheet";
  /* 每一題由左到右（2026-11-10 維護者決定）：
     W1：題號 → 題目（空格就是答案格）→ 摺線 → 訂正
     W2：題號 → 答案（國字 1 格；語詞照字數）→ 摺線 → 訂正
     （原本有「正確答案（老師寫）」的格子，2026-11-10 維護者決定拿掉，留給訂正格更多位置）
     W3：題號 → 題目（部件）→ 答案 → 摺線 → 訂正
     摺線每一列都要對齊才摺得起來，所以欄寬照最寬的那一題；訂正格一般 4 格，放不下就整份一起少一兩格（至少 1 格） */
  /* 每一題要寫的格子：W1 是語詞裡每一個空格（「冷冷」兩格），W2 考語詞是每一個字，其他 1 格 */
  for(const it of EX.items) it.slots = g === "W1" && it.w ? [...it.w].filter(ch => it.cs.includes(ch)) : it.cs;
  const maxN = Math.max(...EX.items.map(it => it.slots.length));
  /* W2 答案欄：放得下 4 格訂正就排成一行，放不下（大格）才排成兩行 */
  const colN = maxN, tw = colN * mm + (colN - 1) * 2;   /* W2 答案欄的寬度（照最長的語詞） */
  const cells = cs => cs.map(cellHtml).join("");
  /* 訂正區（2026-11-10 維護者決定）：每個要訂正的字都要有地方寫，一題考好幾個字時訂正區就好幾排
     W1 一題有好幾個字：每個字自己一排（「蜜蜜蜜蜜」「蜂蜂蜂蜂」）；同一個字出現兩次（「冷冷」）只要一排
     W2 考語詞：照語詞重複寫兩遍（「蜜蜂蜜蜂」）；一排放不下兩遍（3、4 個字的語詞）就兩排，每排一遍
     其他（一題一個字）：一排 n 格。訂正格數不看「寫 ___ 遍」（那只是說明文字） */
  const line = cs => `<span class="exfixln">${cs.map(cellHtml).join("")}</span>`;
  const fixCells = (it, n) => {
    if(g === "W2" && examOpt.w2 === "word" && it.cs.length > 1){
      const per = Math.max(1, Math.floor(n / it.cs.length)), reps = 2, lines = [];
      for(let r = 0; r < reps; r += per) lines.push(line(Array.from({length: Math.min(per, reps - r)}, () => it.cs).flat()));
      return lines.join("");
    }
    const chars = [...new Set(it.cs)];
    return chars.map(ch => line(Array.from({length: n}, () => ch))).join("");
  };
  /* 老師寫正確答案的格子（選項，2026-11-11 維護者要求加回）：格數和學生答案一樣，接在題目／答案後面；摺線和訂正區靠右，中間的空白留給老師寫字 */
  const teach = examTeach(), tc = teach ? " exhast" : two ? " two" : "";
  const tcell = cs => teach ? `<span class="exans exteach">${cells(cs)}</span>` : "";
  /* 每一題右半邊：空白、摺線、訂正區；兩欄題目的版型沒有這些 */
  const tail = (it, fixN) => two ? "" : `
      <span class="exsp"></span><span class="exfold" aria-hidden="true"></span><span class="exfix">${fixCells(it, fixN)}</span>`;
  /* 答案格永遠不縮小（2026-11-11 維護者決定）：放不下就換行（it.wrapc：答案格自己一排放不下，在欄內換行） */
  const row = (it, no, fixN) => g === "W2" ? `<div class="exrow w2${tc}${it.wrapc ? " exwrapc" : ""}">
      <span class="exn">${no}</span><span class="exans">${cells(it.slots)}</span>${tcell(it.slots)}${tail(it, fixN)}</div>`
    : g === "W1" ? `<div class="exrow w1${tc}${it.wrapq ? " exwrapq" : ""}" style="--hint:${it.hint || 1};--hole:${it.hole || 1}">
      <span class="exn">${no}</span><span class="exask">${examAsk(it)}</span>${tail(it, fixN)}</div>`
    : `<div class="exrow w3${tc}" style="--pc:${it.pc || 1}">
      <span class="exn">${no}</span><span class="exask">${examAsk(it)}</span><span class="exans">${cellHtml(it.c)}</span>${tcell([it.c])}${tail(it, fixN)}</div>`;
  const fixHead = `<span class="exfix">訂正（看一看 → 摺起來 → 再訂正）</span>`;   /* 2026-11-10 維護者要求的寫法 */
  const headTail = two ? "" : `<span class="exsp"></span><span class="exfold">摺線</span>${fixHead}`;
  const tlab = teach ? `<span class="exans exteach">正確答案<br>（老師寫）</span>` : "";
  const colHead = g === "W2" ? `<div class="exrow w2${tc} exlabels"><span class="exn"></span><span class="exans">答案</span>${tlab}${headTail}</div>`
    : g === "W1" ? `<div class="exrow w1${tc} exlabels"><span class="exn"></span><span class="exask">題目（寫在格子裡）</span>${tlab}${headTail}</div>`
    : `<div class="exrow w3${tc} exlabels"><span class="exn"></span><span class="exask">題目</span><span class="exans">答案</span>${tlab}${headTail}</div>`;
  /* 分頁照實際高度（2026-11-10）：先把全部題目排在一張量每一題多高，再一頁一頁放滿；空格多、題目換行的題目比較高 */
  /* 答案頁（給老師）：三欄（2026-11-10 維護者要求：格子不用那麼大，少用紙），每一欄由上往下排題號；題目多時分成好幾頁（2026-11-10 發布前測試） */
  const keyHtml = () => {
    if(!examKey(g)) return "";
    const trs = EX.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(g === "W2" && examOpt.w2 === "word" ? it.w || it.c : it.w ? `${it.w}的${it.cs.join("、")}` : it.c)}</td><td class="a">${esc(g === "W2" && examOpt.w2 === "word" ? it.cs.join("") : it.cs.join("、"))}</td></tr>`);
    const th = `<tr><th>題號</th><th>題目</th><th>答案</th></tr>`;
    const col = list => `<table class="exkeytab">${th}${list.join("")}</table>`;
    const sheet = (cols, p) => `<section class="exsheet exkey"><h2>答案（給老師）${p ? `<small>（第 ${p + 1} 頁）</small>` : ""}</h2><div class="exkeycols">${cols.map(col).join("")}</div></section>`;
    /* 先排一欄量每一列多高，再一欄一欄放滿（一頁三欄） */
    const m = document.createElement("div"); m.innerHTML = `<section class="exsheet exkey exmeasure"><h2>答案（給老師）</h2><div class="exkeycols">${col(trs)}</div></section>`;
    P.appendChild(m);
    const s1 = m.firstElementChild, cs1 = getComputedStyle(s1), k = s1.getBoundingClientRect().width / 210;
    const inner = 297 * k - parseFloat(cs1.paddingTop) - parseFloat(cs1.paddingBottom) - 4;
    const trEls = [...s1.querySelectorAll("tr")], head0 = trEls[0].getBoundingClientRect().bottom - s1.getBoundingClientRect().top - parseFloat(cs1.paddingTop);
    const cols = []; let cur = [], h = head0;
    trs.forEach((t, i) => { const rh = trEls[i + 1].getBoundingClientRect().height; if(cur.length && h + rh > inner){ cols.push(cur); cur = []; h = head0; } cur.push(t); h += rh; });
    if(cur.length) cols.push(cur);
    m.remove();
    const pages = []; for(let i = 0; i < cols.length; i += 3) pages.push(cols.slice(i, i + 3));
    return pages.map(sheet).join("");
  };
  const pagesHtml = fixN => {
    const rows = EX.items.map((it, i) => row(it, i + 1, fixN));
    /* 一頁題目區的內容：一般是一欄；兩欄題目是左右兩欄，每欄上面都有欄名 */
    const col = list => `<div class="excol">${list ? colHead + list.join("") : ""}</div>`;
    const body = (left, right) => two ? `<div class="excols">${col(left)}${col(right)}</div>` : colHead + left.join("");
    P.innerHTML = `<section class="${sheetCls} exmeasure">${head(true)}${body(rows)}</section><section class="${sheetCls} exmeasure">${head(false)}${body([])}</section>`;
    const [s1, s2] = P.querySelectorAll(".exsheet"), cs1 = getComputedStyle(s1);
    const inner = s1.getBoundingClientRect().width / pageW * pageH - parseFloat(cs1.paddingTop) - parseFloat(cs1.paddingBottom) - 4;   /* A4 一頁能放的高度（留一點餘裕） */
    const rh = [...s1.querySelectorAll(".exrow:not(.exlabels)")].map(r => r.getBoundingClientRect().height);
    const top = sh => [...sh.children, ...sh.querySelectorAll(".excol > .exlabels")].filter(e => !e.matches(".exrow:not(.exlabels), .excols")).reduce((h, e) => h + e.getBoundingClientRect().height + parseFloat(getComputedStyle(e).marginTop) + parseFloat(getComputedStyle(e).marginBottom), 0);
    /* pages：每一頁的題目；兩欄題目時一頁是 [左欄, 右欄]，題號先排滿左欄再排右欄 */
    const pages = [], sum = ids => ids.reduce((t, i) => t + rh[i], 0), pick = ids => ids.map(i => rows[i]);
    if(two){
      const ids = rows.map((r, i) => i), fill = avail => { const out = []; let h = 0; while(ids.length && (!out.length || h + rh[ids[0]] <= avail)){ h += rh[ids[0]]; out.push(ids.shift()); } return out; };
      while(ids.length){
        const avail = inner - top(pages.length ? s2 : s1);
        let left = fill(avail), right = fill(avail);
        /* 最後一頁沒排滿：左右兩欄平均分（左欄多一題），題目少的時候右欄才不會整欄空白 */
        if(!ids.length){
          const all = [...left, ...right]; let k = 1;
          while(k < all.length && sum(all.slice(0, k)) < sum(all.slice(k))) k++;
          if(sum(all.slice(0, k)) <= avail){ left = all.slice(0, k); right = all.slice(k); }
        }
        pages.push([pick(left), right.length ? pick(right) : null]);
      }
    } else {
      let cur = [], h = top(s1);
      rows.forEach((r, i) => { if(cur.length && h + rh[i] > inner){ pages.push([cur]); cur = []; h = top(s2); } cur.push(r); h += rh[i]; });
      if(cur.length) pages.push([cur]);
    }
    EX.pageN = pages.length;
    const tag = examOpt.vers.length > 1 ? `<span class="exvtag">${esc(examVerName(examOpt, land))}</span>` : "";   /* 好幾個版本時，每一頁右上角標版本 */
    /* 大格橫印：紙還是直的 A4，列印時把整頁轉 90 度（2026-11-11 維護者要求：手機瀏覽器不認橫向紙張，印出來還是直的）；外面包一層 exlandwrap 才有直的一頁大小 */
    return pages.map((list, p) => { const sh = `<section class="${sheetCls}">${tag}${head(p === 0)}${body(...list)}</section>`; return land ? `<div class="exlandwrap">${sh}</div>` : sh; }).join("");
  };
  EX.keyHtml = keyHtml;
  P.style.setProperty("--cell", cm + "cm");
  /* 先排一次量出題目最寬的那一題（W1），再決定訂正格幾格 */
  /* 每一題都排成一行（2026-11-10 維護者要求，不要有字變成兩行）：
     W1：訂正格固定 4 格；題目太長時只縮小題目裡不用寫的字（和注音），空格不變；連空格都放不下的少數題目（例如大格的「烏雲密布」四個字都考）整題一起縮小。
     W2 考語詞：答案格照字數排一行，放不下就整份少幾格訂正（最少 2 格）；還放不下的語詞（例如「放之四海而皆準」）那一題的答案格縮小。
     W1 的提示字最多縮到原本的一半（再小小朋友看不清楚），還放不下就連空格一起縮。 */
  const room = pageW - 24 - 7 - 9 - 9 + 2 - 4;   /* 多一欄空白（摺線、訂正區靠右）多一個間距 3mm，再留 1mm 餘裕 */   /* 題目或答案欄＋訂正欄能用的寬度（mm；紙寬扣掉左右邊界 12mm、題號、摺線、間距） */
  const fixW = n => n * mm + (n - 1) * 2;
  /* 兩欄題目：一欄放題目和答案能用的寬度（紙寬扣掉左右邊界 24mm、兩欄中間 6mm，再扣題號、間距，留 1mm 餘裕） */
  const room2 = (pageW - 24 - 6) / 2 - 7 - 3 - 1;
  let fixN = EXAM_FIX, over = false;   /* over：這個方向的紙排不下（examRender 會改橫排） */
  const pxPerMm = () => P.querySelector(".exsheet").getBoundingClientRect().width / pageW;
  if(g === "W2" && two) for(const it of EX.items){ it.wrapc = fixW(it.slots.length) > room2; over = over || it.wrapc; }
  if(g === "W2" && !two){
    fixN = Math.max(2, Math.min(EXAM_FIX, Math.floor((room - tw - (teach ? mm + 3 : 0)) / (mm + 2))));   /* 訂正格最少 2 格；更長的語詞那一題的答案格縮小 */
    if(examOpt.w2 === "word") fixN = Math.max(fixN, Math.min(maxN, EXAM_FIX));   /* 訂正區至少放得下語詞寫一遍（4 個字的語詞要 4 格），不夠的話縮小答案格 */
    /* 答案格不縮小：放不下（橫排也放不下的 4 字語詞）就在欄內換行（wrapc）。老師格只有考國字（1 格）才有，一定放得下 */
    const avail = room - fixW(fixN) - 2 - (teach ? mm + 3 : 0);
    let side = 0;
    for(const it of EX.items){ const w = fixW(it.slots.length); it.wrapc = w > avail; side = Math.max(side, Math.min(w, avail)); }
    P.style.setProperty("--aw", side + "mm");
  }
  if(g === "W1"){
    /* 空格永遠不縮小（2026-11-10 維護者決定）：題目太長時先縮小不用寫的字（最多到一半）；還放不下（中格的「吱吱喳喳」考兩個字、
       「烏雲密布」四個字都考）就這份考卷的訂正格少一格（3 格）；大格已經改成橫印，放得下。真的還放不下才把提示字再縮小一點 */
    P.style.setProperty("--qw", "max-content"); P.style.setProperty("--fixn", 1);
    for(const it of EX.items){ it.hint = 1; it.hole = 1; it.wrapq = false; }
    const measure = () => {
      P.innerHTML = `<section class="${sheetCls}">${EX.items.map((it, i) => row(it, i + 1, 1)).join("")}</section>`;
      const k = pxPerMm();
      return [...P.querySelectorAll(".exrow.w1:not(.exlabels) .exq")].map(q => ({W: q.getBoundingClientRect().width / k, H: [...q.querySelectorAll(".exhole")].reduce((h, e) => h + e.getBoundingClientRect().width / k, 0)}));
    };
    const capFor = n => (two ? room2 : room - fixW(n)) - 2;   /* 題目欄（沒有老師格時）能用的寬度 */
    let m = measure(), cap = capFor(EXAM_FIX);
    if(two){
      /* 兩欄題目：提示字縮到一半還排不下就改橫排；橫排還排不下的那一題，在欄內換行（空格不縮小） */
      over = m.some(x => x.W > cap && (cap - x.H) / (x.W - x.H) < .5);
      m.forEach((x, i) => { EX.items[i].wrapq = x.W > cap && (cap - x.H) / (x.W - x.H) < .5; });
    }
    else if(m.some(x => x.W > cap && (cap - x.H) / (x.W - x.H) < .5)){ fixN = EXAM_FIX - 1; cap = capFor(fixN); }   /* 提示字縮到一半還放不下：少一格訂正 */
    for(let pass = 0; pass < 3; pass++){
      let ok = true;
      m.forEach(({W, H}, i) => {
        if(W <= cap || EX.items[i].wrapq) return;
        ok = false;
        const it = EX.items[i], need = (cap - H) / (W - H);
        if(need > 0) it.hint *= Math.max(.35, need * .98);   /* 只縮提示字（一般最多到一半；極少數才到 0.35）；空格（答案格）永遠不縮小 */
      });
      if(ok) break;
      m = measure();
    }
    const qw = Math.ceil(Math.max(...m.map(x => x.W))) + 1;
    P.style.setProperty("--qw", (two ? room2 : Math.min(qw, cap)) + "mm");
  }
  /* W3 看部件寫字（2026-11-11 維護者決定）：部件分兩列、部件卡大小由字格算（兩列剛好和答案格同高）；還是太寬就再縮小部件卡（最多縮到一半，答案格、老師格不縮）；
     縮到一半還放不下才算 over（大格，或有老師格時，改橫排）。每一列題目欄固定同寬，摺線才對得齊 */
  if(g === "W3"){
    P.style.setProperty("--qw", "max-content"); P.style.setProperty("--fixn", 1);
    for(const it of EX.items) it.pc = 1;
    const cap3 = two ? room2 - (mm + 3) : room - fixW(fixN) - 2 - (teach ? 2 : 1) * (mm + 3), PAD = 2;   /* PAD：題目欄左邊留 2mm */
    const measure = () => {
      P.innerHTML = `<section class="${sheetCls}">${EX.items.map((it, i) => row(it, i + 1, 1)).join("")}</section>`;
      const k = pxPerMm();
      return [...P.querySelectorAll(".exrow.w3:not(.exlabels) .exask")].map(e => e.getBoundingClientRect().width / k);
    };
    let m = measure();
    for(let pass = 0; pass < 3; pass++){
      let ok = true;
      m.forEach((w, i) => { if(w <= cap3) return; ok = false; const it = EX.items[i]; it.pc = Math.max(.5, it.pc * (cap3 - PAD) / (w - PAD) * .98); });
      if(ok) break;
      m = measure();
    }
    over = m.some(w => w > cap3 + .5);
    P.style.setProperty("--qw", Math.min(Math.ceil(Math.max(...m)) + 1, cap3) + "mm");
  }
  if(g === "W4") P.style.setProperty("--qw", Math.ceil(mm * (wrMaskOpt.zy === false ? 1 : 1.55) + 4) + "mm");   /* 看遮擋寫國字：一個字格大小的字＋右邊直排注音（約半格寬），左邊留 2mm */
  P.style.setProperty("--fixn", fixN);
  const html = pagesHtml(fixN);
  const vars = ["--cell", "--aw", "--qw", "--fixn"].map(k => [k, P.style.getPropertyValue(k)]).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(";");
  ["--cell", "--aw", "--qw", "--fixn"].forEach(k => P.style.removeProperty(k));
  return {html, vars, land, over, pageN: EX.pageN, fixN, wrapped: EX.items.some(it => two && (it.wrapc || it.wrapq)), hinted: EX.items.some(it => (it.hint || 1) < 1), shrunk: EX.items.some(it => (it.hint || 1) < 1 || (it.hole || 1) < 1 || it.wrapc || it.wrapq), pcShrunk: EX.items.some(it => (it.pc || 1) < 1)};
}
const examVerName = (v, land) => `${EXAM_SIZES.find(s => s[0] === v.size)[1]}格（${EXAM_SIZES.find(s => s[0] === v.size)[2]} 公分${land ? "，橫排" : ""}）・${v.ruler ? "字形尺提示" : "十字格"}`;
/* 每一個版本各排一次（格子大小不同，訂正格數、縮小的題目也不同），依序接在一起，最後放一張答案頁 */
/* 預覽照畫面寬度縮小（手機也看得到整張）；排版要用原本大小量，所以 examRender 一開始先還原。列印時 setup.css 改回原本大小 */
function examFit(){
  const P = $("#exPages"); P.style.zoom = "";
  if(!EX || $("#wexam").hidden) return;
  const w = Math.max(0, ...[...P.querySelectorAll(".exsheet, .exlandwrap")].map(e => e.offsetWidth)), z = (P.clientWidth - 16) / w;
  if(w && z < 1) P.style.zoom = z.toFixed(4);
}
addEventListener("resize", examFit);
function examRender(){
  const g = EX.goal, P = $("#exPages"), done = [];
  P.style.zoom = "";
  for(const v of examOpt.vers){
    Object.assign(examOpt, v);
    /* 大格先照直排排一次；題目放不下（要縮小或少訂正格，例如考三個字以上的語詞、看注音寫國字的長語詞）才改橫排（2026-11-11 維護者決定） */
    let r = examRenderOne(false);
    if(examTwo() ? r.over || (v.size === "l" && r.shrunk) : (v.size === "l" || examTeach()) && (r.shrunk || r.over || r.fixN < EXAM_FIX)) r = examRenderOne(true);
    done.push({v: {...v}, ...r});
  }
  const key = EX.keyHtml(), keyN = (key.match(/class="exsheet exkey"/g) || []).length;
  P.innerHTML = done.map(d => `<div class="exver" style="${d.vars}">${d.html}</div>`).join("") + key;
  const merged = EX.picked - EX.items.length;
  const hasLand = done.some(d => d.land);
  $("#exInfo").textContent = `${hasLand ? "↻ 橫排的考卷（直排放不下的題目）：紙是直的、內容轉了 90 度，印好後把紙橫過來看（順時針轉）。" : ""}${EX.items.length} 題；${done.map(d => `${examVerName(d.v, d.land)} ${d.pageN} 頁${d.fixN < EXAM_FIX ? `（訂正格 ${d.fixN} 格）` : ""}`).join("、")}${keyN ? `，另有答案 ${keyN} 頁` : ""}${g === "W2" ? `；考${examOpt.w2 === "word" ? "語詞" : "國字"}` : ""}${merged > 0 ? `；同一個語詞的字合併成一題（${EX.picked} 個字）` : ""}${done.some(d => d.wrapped) ? "；太長的語詞在欄內換行（格子不縮小）" : ""}${done.some(d => (d.wrapped ? d.hinted : d.shrunk) || d.pcShrunk) ? "；比較長的題目字縮小了一點，才排得下一行" : ""}。單元、課別、考試方法可以直接點文字修改。`;
  examFit();
}
$("#exPrint").onclick = () => window.print();
$("#exBack").onclick = () => { EX = null; showScreen("#setup"); render(); };
$("#exAgain").onclick = () => { if(EX){ wrDraw(); examStart(); } };   /* 重新抽題、重新排順序（存成新的一份題目） */
