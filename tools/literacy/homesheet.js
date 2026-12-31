/* 回家學習單（2026-12-08 新增，同日改成評量目標選擇畫面的一張卡片）：
   老師在視窗裡選學生、評量目標、版本課別、出題方式、主題，一鍵輸出 A4 的 QR code 學習單（列印或存成 PDF）。
   維護者決定：①每位學生一份，紙上印名字和頭像；QR code 只放這一位學生，學生掃了點進去看到的是自己的名字（不是代號）；
   ②做完把紀錄送到老師自己的 Google 表單（和平板作答同一條路），紀錄標成回家（欄位 place＝home），因為回家可能有大人幫忙，
     不算進任何統計，只在老師專區的回家作業欄位看（isHome 見 data.js、docs/design/records.md）；
   ③只開放練習；④一個 QR code ＝ 一課 × 一個評量目標；
   ⑤依課別分區塊（每課一塊），每個 QR code 上方標玩法（評量目標）名稱；一橫排最多 3 個、一頁最多 12 個，放不下就分成多頁 A4；
   ⑥出題方式預設全部生字，也可以每課隨機抽幾題；主題預設每個 QR code 隨機，也可以全部一樣。
   QR code 內容和平板作答同一套（tablet.js 的 tabletPack，h:1 表示回家學習單）。
   寫字評量（線上書寫，WR_ONLINE_PAGE）也有這張卡片（2026-12-31 維護者決定，docs/decisions/2026-12-31-writing-home-sheet.md）：
   可以選描寫、抄寫、遮擋書寫和四種默寫，預設只勾描寫、抄寫（在家沒有老師帶，看得到字比較不會卡住）；預設每課隨機抽 10 題（寫字比點選花時間，不用全部生字；原本 5 題，2026-12-31 維護者改）；
   書寫設定（提示、寫錯了、寬鬆度）一律用預設值（data.js 的 wrDefault）。 */
const HOME_WR = WR_ONLINE_PAGE;   /* 寫字的回家學習單 */
const HOME_GOALS = HOME_WR ? ["W5", "W6", "W7", "W1", "W2", "W3", "W4"] : ["R3", "R4", "R5", "R6", "R8"], HOME_MAX_LESSONS = 6, HOME_COLS = 3, HOME_ROWS = 3, HOME_PAGE_MM = 220;   /* 2026-12-29：QR code 從 34mm 加大到 48mm，一頁從 4 橫排減為 3 橫排 */
const hw = {kids:new Set(), goals:new Set(HOME_WR ? ["W5", "W6"] : HOME_GOALS), ed:null, book:null, lessons:[], count:HOME_WR ? "n" : "all", n:10, theme:"random"};
const hwMsg = t => { const m = $("#hwMsg"); if(m){ m.textContent = t; m.hidden = !t; } };
const hwName = id => (HOME_WR && !isTeach(id) ? "默寫・" : "") + GOALS.find(x => x.id === id).name;   /* W1～W4 是默寫（不看字自己寫），標出來才分得出描寫、抄寫 */
const hwChunks = (a, n) => Array.from({length:Math.ceil(a.length / n)}, (_, i) => a.slice(i * n, i * n + n));
const hwThemes = () => settings.practicePlay === "game" ? GAME_CARDS.map(c => c.theme) : Themes.ids;   /* 玩遊戲時主題一定要有遊戲 */

/* 一課、一個目標的 QR code 網址：暫時把設定改成這一課、這個目標（練習、題數、主題），打包後還原 */
function homeUrl(code, goal, lesson){
  const was = {goal:state.goal, qCount:state.qCount, qMethod:state.qMethod, themePick:state.themePick, lessons:state.lessons, kind:state.kind, mode:state.mode, prepost:state.prepost, kids:state.kids, wr:state.wr};
  try {
    Object.assign(state, {goal, lessons:[lesson], kind:"practice", mode:"acc", prepost:"", kids:new Set(), qMethod:"even", qCount:hw.count === "all" ? "all" : hw.n, wr:wrDefault()});
    const pool = hw.theme === "random" ? hwThemes() : [hw.theme];
    state.themePick = pool[Math.floor(Math.random() * pool.length)];
    return {url:location.href.split(/[?#]/)[0] + "#t=" + b64url(JSON.stringify(tabletPack([code], true))), count:quizPlan().count};
  } finally { Object.assign(state, was); }
}

function hwRenderOpts(){
  const books = BOOK_ORDER.filter(b => BOOKS[b].edition === hw.ed), L = BOOKS[hw.book].lessons;
  const chk = (id, name, ok) => `<label class="chip"><input type="checkbox" data-g="${id}" ${ok ? "checked" : ""}> ${esc(name)}</label>`;
  const kl = kids.filter(k => !(typeof archivedCodes === "function" && archivedCodes().has(k.code)));
  $("#hmOpts").innerHTML = `
    <div><h3>0. 學生（每位學生印一份，紙上有名字）</h3><div class="row">${kl.length ? kl.map(k => `<label class="chip"><input type="checkbox" data-s="${esc(k.code)}" ${hw.kids.has(k.code) ? "checked" : ""}> ${esc(kidLabel(k))}</label>`).join("") : `<span class="note">還沒有學生名單，請先到「選單 → 學生名單」新增。</span>`}
      <button class="linkbtn" id="hwAll">全選</button><button class="linkbtn" id="hwNone">全部取消</button></div></div>
    <div><h3>1. ${HOME_WR ? "模式" : "評量目標"}（可複選）</h3><div class="row">${HOME_GOALS.map(id => chk(id, hwName(id), hw.goals.has(id))).join("")}</div>
      ${HOME_WR ? `<p class="note" style="margin:6px 0 0">描寫、抄寫看得到字，適合在家自己練習。遮擋書寫、默寫要靠記憶寫，建議給已經會寫的學生。</p>` : ""}</div>
    <div><h3>2. 版本和課別（最多 ${HOME_MAX_LESSONS} 課，可以跨冊）</h3>
      <div class="row" id="hwEds">${EDITIONS.map(e => `<button class="opt ${hw.ed === e ? "on" : ""}" data-e="${esc(e)}">${esc(e)}</button>`).join("")}</div>
      <div class="row" id="hwBooks" style="margin-top:6px">${books.map(b => `<button class="chip ${hw.book === b ? "on" : ""}" data-b="${b}">${esc(gradeTerm(b))}</button>`).join("")}</div>
      <div class="row" id="hwLessons" style="margin-top:6px">${Object.keys(L).map(n => { const k = key(hw.book, n);
        return `<button class="chip ${hw.lessons.includes(k) ? "on" : ""}" data-k="${k}">${esc(lessonName(hw.book, n))}（${lessonSize(k)} 字）</button>`; }).join("")}</div>
      <p class="note" style="margin:6px 0 0">已選：${hw.lessons.length ? esc(hw.lessons.map(k => { const [b, n] = splitKey(k); return bookName(b) + " " + lessonName(b, n); }).join("、")) : "還沒選"}</p></div>
    <div><h3>3. 出題方式</h3><div class="row">
      <label class="chip"><input type="radio" name="hwc" value="all" ${hw.count === "all" ? "checked" : ""}> 每課全部生字${HOME_WR ? "" : "（預設）"}</label>
      <label class="chip"><input type="radio" name="hwc" value="n" ${hw.count === "n" ? "checked" : ""}> 每課隨機抽 <input type="number" id="hwN" min="1" max="60" value="${hw.n}" style="width:4.5em"> 題${HOME_WR ? "（預設 10 題）" : ""}</label></div></div>
    <div><h3>4. 主題</h3><div class="row"><select id="hwTheme"><option value="random" ${hw.theme === "random" ? "selected" : ""}>每個 QR code 隨機（預設）</option>
      ${hwThemes().map(t => `<option value="${t}" ${hw.theme === t ? "selected" : ""}>全部都用「${esc(themeName(t))}」</option>`).join("")}</select></div></div>
    <div class="row"><button class="save" id="hwMake">產生學習單</button><span class="note" id="hmCount" style="margin:0"></span></div>
    <p class="warn" id="hwMsg" role="status" hidden></p>`;
  const o = $("#hmOpts");
  o.querySelectorAll("[data-s]").forEach(i => i.onchange = () => { i.checked ? hw.kids.add(i.dataset.s) : hw.kids.delete(i.dataset.s); });
  $("#hwAll").onclick = () => { kl.forEach(k => hw.kids.add(k.code)); hwRenderOpts(); };
  $("#hwNone").onclick = () => { hw.kids.clear(); hwRenderOpts(); };
  o.querySelectorAll("[data-g]").forEach(i => i.onchange = () => { i.checked ? hw.goals.add(i.dataset.g) : hw.goals.delete(i.dataset.g); });
  o.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { hw.ed = b.dataset.e; hw.book = BOOK_ORDER.find(x => BOOKS[x].edition === hw.ed); hwRenderOpts(); });
  o.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { hw.book = b.dataset.b; hwRenderOpts(); });
  o.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if(hw.lessons.includes(k)) hw.lessons = hw.lessons.filter(x => x !== k);
    else if(hw.lessons.length >= HOME_MAX_LESSONS){ hwRenderOpts(); return hwMsg(`一次最多 ${HOME_MAX_LESSONS} 課。`); }
    else hw.lessons = [...hw.lessons, k];
    hwRenderOpts();
  });
  o.querySelectorAll("[name=hwc]").forEach(r => r.onchange = () => { hw.count = r.value; });
  $("#hwN").onchange = e => { hw.n = Math.max(1, Math.min(60, +e.target.value || 10)); e.target.value = hw.n; hw.count = "n"; o.querySelector("[name=hwc][value=n]").checked = true; };
  $("#hwTheme").onchange = e => { hw.theme = e.target.value; };
  $("#hwMake").onclick = hwMake;
}

/* 一頁：標題＋依課別分區塊＋說明。每一課一個區塊（標題是課別），裡面每個評量目標一個 QR code，上方標目標（玩法）名稱，
   一橫排最多 3 個；一頁最多 3 橫排（9 個）。區塊不拆開跨頁（一課最多 5 個目標＝2 橫排），一頁放不下下一個區塊就換頁 */
function hwPages(code, goals, lessons){
  const books = new Set(lessons.map(l => splitKey(l)[0])), lname = l => { const [b, n] = splitKey(l); return (books.size > 1 ? bookName(b) + " " : "") + lessonName(b, n); };
  const blocks = lessons.map(l => ({l, rows:hwChunks(goals, HOME_COLS)}));
  /* 一頁可用的高度約 225mm（A4 297mm 扣掉邊界、標題、說明）；一個區塊＝標題 9mm＋每橫排 63mm（QR code 48mm＋上下文字），另加區塊間距 3mm */
  const pages = [[]]; let rowsUsed = 0, hUsed = 0;
  for(const bl of blocks){
    const h = 9 + 63 * bl.rows.length + 3;
    if(rowsUsed && (rowsUsed + bl.rows.length > HOME_ROWS || hUsed + h > HOME_PAGE_MM)){ pages.push([]); rowsUsed = hUsed = 0; }
    pages[pages.length - 1].push(bl); rowsUsed += bl.rows.length; hUsed += h;
  }
  const today = new Date().toLocaleDateString("zh-TW");
  return pages.map((bs, i) => {
    const body = bs.map(({l, rows}) => `<div class="hmblock"><div class="hmbh">${esc(lname(l))}</div>${rows.map(row => `<div class="hmrow">${row.map(id => {
      const {url, count} = homeUrl(code, id, l), qr = qrcode(0, "L"); qr.addData(url); qr.make();
      return `<div class="hmcell"><b class="lbl">${esc(hwName(id))}</b><div class="hmqr">${qr.createSvgTag({cellSize:4, margin:4, scalable:true, alt:"回家學習單的 QR code"})}</div><small>${count} 題</small></div>`; }).join("")}</div>`).join("")}</div>`).join("");
    return `<section class="hmpage"><div class="hmtop"><h1>回家學習單${HOME_WR ? "・寫字" : ""}</h1><div class="hmwho">${Rewards.avatarHtml(code)}<span>${esc(kidShow(kidBy(code)))}</span></div></div>
      <p class="hmwhat">${esc([...books].map(bookName).join("、"))}${pages.length > 1 ? `　第 ${i + 1} / ${pages.length} 頁` : ""}</p>
      ${body}
      <ol class="hmsteps"><li>${HOME_WR ? "找到這一課的區塊，選一種寫字練習（QR code 上方的名字），用平板的相機對準它，點出現的網址。手機也可以，但是格子比較小。" : "找到這一課的區塊，選一個想玩的玩法（QR code 上方的名字），用平板或手機的相機對準它，點出現的網址。"}</li><li>點自己的頭像，再按「是我，開始！」。</li><li>${HOME_WR ? "看題目、聽題目，用手指或觸控筆在格子裡寫字，全部寫完就完成了！" : "聽題目，點出答案，做完就完成了！想玩哪個都可以。"}</li></ol>
      <p class="hmnote">這是回家練習，不會打分數。要有網路才打得開，做完會自動把紀錄送給老師。（${esc(today)}）</p></section>`; });
}
function hwMake(){
  const goals = HOME_GOALS.filter(id => hw.goals.has(id)), codes = [...hw.kids].filter(c => kidBy(c));
  if(!codes.length) return hwMsg("請先選學生。");
  if(!goals.length) return hwMsg(`請至少勾一個${HOME_WR ? "模式" : "評量目標"}。`);
  if(!hw.lessons.length) return hwMsg("請先選課別。");
  if(location.protocol === "file:") return hwMsg("這個網頁是從電腦裡的檔案打開的，學生掃了打不開。請用網站網址打開識字評量，再產生。");
  if(!settings.tabletForm){ $("#hmPrint").hidden = true; return tabletGuide(false); }   /* 還沒貼 Google 表單網址：先跳出教學，貼好再按一次卡片 */
  hwMsg("");
  loadQr().then(() => {
    const pages = codes.flatMap(c => hwPages(c, goals, hw.lessons));
    $("#hmPages").innerHTML = pages.join("");
    $("#hmCount").textContent = `${codes.length} 位學生，共 ${pages.length} 頁 A4，${codes.length * goals.length * hw.lessons.length} 個 QR code`;
    $("#hmDo").hidden = false;
    $("#hmPages").scrollIntoView();
  }).catch(e => hwMsg(/overflow/.test(e && e.message || e) ? "QR code 放不下，請少選幾課。" : "QR code 元件載入失敗，請重新整理網頁再試。"));
}
function hwOpen(){
  if(!hw.ed){ const b = BOOKS[state.book] ? state.book : BOOK_ORDER[0]; hw.book = b; hw.ed = BOOKS[b].edition; }
  if(hw.theme !== "random" && !hwThemes().includes(hw.theme)) hw.theme = "random";
  $("#hmPages").innerHTML = ""; $("#hmDo").hidden = true;
  hwRenderOpts(); $("#hmPrint").hidden = false;
}
$("#hmClose").onclick = () => { $("#hmPrint").hidden = true; document.body.classList.remove("hm-on"); };
$("#hmDo").onclick = () => { document.body.classList.add("hm-on"); print(); };
addEventListener("afterprint", () => document.body.classList.remove("hm-on"));
