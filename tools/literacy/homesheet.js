/* 回家練習單（2026-12-08 新增）：老師選好學生、課次後，一個按鈕做出「每位學生一張」的 A4，
   上面有學生名字和每個評量目標一個 QR code，用瀏覽器的列印存成 PDF 或直接印出來。
   維護者決定：①回家只是練習，結果不傳回老師（不用 Google 表單）；②只開放練習，正式評量留在教室；
   ③名字只印在紙上，QR code 裡不放名字（每人每個目標一個 QR code，裡面只有這位學生的代號）；
   ④一次最多 6 課、可選 5 個評量目標（HOME_GOALS），一頁放不下就分成多頁 A4；主題每個 QR code 隨機、玩法照老師設定固定、題數＝所選課的全部生字。
   QR code 內容和平板作答同一套（tablet.js 的 tabletPack，h:1 表示回家練習），所以學生掃了以後的流程一樣。 */
const HOME_GOALS = ["R3", "R4", "R5", "R6", "R8"], HOME_MAX_LESSONS = 6;
let homeGoals = new Set(HOME_GOALS);
const homeMsg = t => { const m = $("#homeMsg"); m.textContent = t; m.hidden = !t; };
/* 一課、一個目標的 QR code 網址：暫時把設定改成這一課、這個目標（全部生字、隨機主題），打包後還原 */
function homeUrl(code, goal, lesson){
  const was = {goal:state.goal, qCount:state.qCount, themePick:state.themePick, lessons:state.lessons};
  try {
    state.goal = goal; state.qCount = "all"; state.lessons = [lesson];
    const games = willFight() ? GAME_CARDS.map(c => c.theme) : Themes.ids;
    state.themePick = games[Math.floor(Math.random() * games.length)];
    return {url:location.href.split("#")[0] + "#t=" + b64url(JSON.stringify(tabletPack([code], true))), count:quizPlan().count};
  } finally { Object.assign(state, was); }
}
/* 一頁最多 3 課 × 3 個目標（每格 QR code 約 5 公分，學生好掃）；超過就分成好幾頁 A4：先分目標、再分課別 */
const HOME_COLS = 3, HOME_ROWS = 3;
const homeChunks = (a, n) => Array.from({length:Math.ceil(a.length / n)}, (_, i) => a.slice(i * n, i * n + n));
function homeRender(){
  const codes = selKids(), today = new Date().toLocaleDateString("zh-TW");
  const goals = HOME_GOALS.filter(id => homeGoals.has(id));
  if(!goals.length){ $("#hmPages").innerHTML = `<p style="text-align:center">請至少勾一個評量目標。</p>`; return; }
  const books = new Set(state.lessons.map(l => splitKey(l)[0])), lname = l => { const [b, n] = splitKey(l); return (books.size > 1 ? bookName(b) + " " : "") + lessonName(b, n); };
  const lc = homeChunks(state.lessons, HOME_COLS), gc = homeChunks(goals, HOME_ROWS), total = lc.length * gc.length;
  let n = 0, pages = 0;
  $("#hmPages").innerHTML = codes.map(c => {
    const k = kidBy(c);
    return gc.map(gs => lc.map(ls => {
      /* 表格：橫列是評量目標、直行是課別，每格一個 QR code（一課、一個目標） */
      const head = `<tr><th></th>${ls.map(l => `<th>${esc(lname(l))}</th>`).join("")}</tr>`;
      const body = gs.map(id => `<tr><th>${esc(GOALS.find(x => x.id === id).name)}</th>${ls.map(l => {
        const {url, count} = homeUrl(c, id, l), qr = qrcode(0, "L"); qr.addData(url); qr.make();
        return `<td><div class="hmqr">${qr.createSvgTag({cellSize:4, margin:1, scalable:true, alt:"回家練習的 QR code"})}</div><small>${count} 題</small></td>`; }).join("")}</tr>`).join("");
      pages++; n++;
      return `<section class="hmpage">
        <h1>回家練習單</h1>
        <div class="hmwho">${Rewards.avatarHtml(c)}<span>${esc(kidShow(k))}</span></div>
        <p class="hmwhat">${esc([...books].map(bookName).join("、"))}${total > 1 ? `　（第 ${(n - 1) % total + 1} / ${total} 張）` : ""}</p>
        <table class="hmtab" style="--n:${ls.length}">${head}${body}</table>
        <ol class="hmsteps"><li>對照左邊的目標和上面的課，用平板或手機的相機對準想玩的那一格 QR code，點出現的網址。</li><li>點自己的頭像，再按「是我，開始！」。</li><li>聽題目，點出答案，做完就完成了！想玩哪格都可以。</li></ol>
        <p class="hmnote">這是練習，不會打分數，也不會傳給老師。要有網路才打得開。（${esc(today)}）</p></section>`; }).join("")).join("");
  }).join("");
  $("#hmCount").textContent = `${codes.length} 位學生，共 ${pages} 張 A4`;
}
function homeSheet(){
  if(state.kind === "formal") return homeMsg("回家練習單只能用在練習。請先把「練習／正式評量」改成練習。");
  if(!selKids().length) return homeMsg("請先選學生。");
  if(!state.lessons.length) return homeMsg("請先選課次。");
  if(state.lessons.length > HOME_MAX_LESSONS) return homeMsg(`回家練習單一次最多 ${HOME_MAX_LESSONS} 課，目前選了 ${state.lessons.length} 課。`);
  if(location.protocol === "file:") return homeMsg("這個網頁是從電腦裡的檔案打開的，學生掃了打不開。請用網站網址打開識字評量，再產生。");
  homeMsg("");
  $("#hmGoals").innerHTML = HOME_GOALS.map(id => `<label><input type="checkbox" value="${id}" ${homeGoals.has(id) ? "checked" : ""}> ${esc(GOALS.find(x => x.id === id).name)}</label>`).join("");
  $("#hmGoals").querySelectorAll("input").forEach(i => i.onchange = () => { i.checked ? homeGoals.add(i.value) : homeGoals.delete(i.value); try { homeRender(); } catch(e){ homeMsg("QR code 放不下，請少選幾課或少選幾個目標。"); } });
  loadQr().then(() => { homeRender(); $("#hmPrint").hidden = false; })
    .catch(e => homeMsg(/overflow/.test(e && e.message || e) ? "QR code 放不下，請少選幾課。" : "QR code 元件載入失敗，請重新整理網頁再試。"));
}
$("#homeBtn").onclick = homeSheet;
$("#hmClose").onclick = () => { $("#hmPrint").hidden = true; document.body.classList.remove("hm-on"); };
$("#hmDo").onclick = () => { document.body.classList.add("hm-on"); print(); };
addEventListener("afterprint", () => document.body.classList.remove("hm-on"));
