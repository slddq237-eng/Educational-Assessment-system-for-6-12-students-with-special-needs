/* =========================================================
   識字評量：基本資料（data.js）
   所有檔案共用的設定、小工具、存在這台電腦的資料，以及評量時機判斷。
   載入順序見 index.html 最下面；這個檔案要最先載入。
   ========================================================= */

/* =========================================================
   1. 基本設定與小工具
   ========================================================= */
/* 課本排序與名稱（BOOK_ORDER、bookName、lessonName）、語詞（wordOf、sentOf）、干擾字（confOf）、esc 都在 shared/common.js */
/* 一排可以點選的小按鈕：list＝[[值, 顯示文字]…]，cur＝目前選的值，key＝data-○○ 的名字（設定畫面、老師專區都用；2026-10-24 從 teacher.js 搬來，因為平板不載入 teacher.js） */
/* 按鈕的值（v）可能來自作答紀錄（例如課次代號），一律先經過 esc；顯示文字（t）由呼叫的地方負責 esc（有些是刻意放的 HTML） */
const chipRow = (list, cur, key, extra = () => "") => list.map(([v, t]) => `<button class="chip ${cur === v ? "on" : ""}" data-${key}="${esc(v)}" aria-pressed="${cur === v}" ${extra(v)}>${t}</button>`).join("");
/* 部件（查法見 shared/parts-api.js 的 Parts.read；2026-10-31 起從第二層開始讀：老師的人工手動拆法 → 電腦自動，沒有再讀第三層）：拆成 2 個以上、而且不含字本身才算「拆得開」；
   拆不開（獨體字、只拆出一塊、人工手動寫成字自己）回傳 null：部件提示改用黑圓圈遮住字的中心（見 play.js 的 hintHtml），部件重組不出這些字（見 goalSkips），都不會直接顯示答案 */
function partsOf(c){
  const r = Parts.read(c, {from: 2}), list = r ? r.parts : [];
  return list.length >= 2 && !list.includes(c) ? list : null;
}
/* 這個評量目標「不出題」的字（2026-10-31 維護者決定）：部件重組（R4）要有部件可以重組，拆不開的字（獨體字等）沒有部件，所以不出；其他目標都出。
   出題、算題數、設定畫面的提醒都用它（play.js 的 testChars、setup.js 的 lessonSize 和 extraNote） */
/* 聽音補部件（R5，2026-10-31）：畫面上的字被遮住第一層的一塊部件。遮擋的位置是「結構的預設位置」（占字格的比例 [左, 上, 右, 下]），
   個別字遮得不準之後再微調（路線圖步驟 4d）。第一層從 Parts.read(c, {from: 1}) 讀，要有第一層、而且有遮擋位置的字才出：
   左右、上下、左中右、上中下：每一塊都能遮；各種包圍：只遮裡面（第 2 塊）。窄的部首（氵扌亻…）遮擋範圍縮小，才不會蓋到旁邊的部件 */
const MASK_NARROW_LEFT = new Set([..."氵扌亻忄礻衤糹言金犭彳阝歹"]), MASK_NARROW_RIGHT = new Set([..."刂卩攵"]);
const MASK_SHORT_TOP = new Set([..."艹宀⺮亠冖爫罒𠂉"]), MASK_SHORT_BOTTOM = new Set([..."心灬皿儿廾"]);
const MASK_INNER = {左上包圍:[.3,.3,.98,.98], 左下包圍:[.28,.02,.98,.7], 右上包圍:[.02,.3,.7,.98], 上方包圍:[.2,.3,.8,.98], 下方包圍:[.2,.02,.8,.7], 左方包圍:[.3,.1,.98,.9], 全包圍:[.22,.22,.78,.78]};
function maskBox(c, idx){
  const r = Parts.read(c, {from: 1}), ps = r && r.layer === 1 ? r.parts : null, st = Parts.struct(c);
  if(!ps) return null;
  const n = ps.length;
  if(st.includes("包圍")) return idx === 2 && n === 2 ? MASK_INNER[st] || null : null;
  if(st === "左右" && n === 2){ const w = MASK_NARROW_LEFT.has(ps[0]) ? .34 : MASK_NARROW_RIGHT.has(ps[1]) ? .66 : .5; return idx === 1 ? [.02, .02, w + .03, .98] : idx === 2 ? [w - .03, .02, .98, .98] : null; }
  if(st === "上下" && n === 2){ const h = MASK_SHORT_TOP.has(ps[0]) ? .36 : MASK_SHORT_BOTTOM.has(ps[1]) ? .62 : .5; return idx === 1 ? [.02, .02, .98, h + .03] : idx === 2 ? [.02, h - .03, .98, .98] : null; }
  if((st === "左中右" || st === "上中下") && n === 3 && idx >= 1 && idx <= 3){
    const a = (idx - 1) / 3 + (idx > 1 ? -.02 : .02), z = idx / 3 + (idx < 3 ? .02 : -.02);
    return st === "左中右" ? [a, .02, z, .98] : [.02, a, .98, z];
  }
  return null;
}
/* 遮擋位置調整資料 mask-fix.js（約 23KB）只有聽音補部件（R5）用得到，選了這個目標或開始作答時才下載（網頁打開時的下載量有 1MB 上限，check.js 第 10 項）；
   網址帶著本檔的版本號（?v=…），改版時瀏覽器會重新下載。載入失敗就先用預設位置。 */
const MASK_FIX_SRC = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, "") + "mask-fix.js" + (document.currentScript.src.match(/\?v=[^&]*/) || [""])[0] : "mask-fix.js";
let maskFixLoading = null, maskFixTried = false;
function loadMaskFix(){
  if(typeof MASK_FIX !== "undefined") return Promise.resolve();
  return maskFixLoading = maskFixLoading || new Promise(res => {
    const s = document.createElement("script");
    s.src = MASK_FIX_SRC;
    s.onload = () => { maskFixTried = true; res(); };
    s.onerror = () => { maskFixTried = true; maskFixLoading = null; s.remove(); res(); };
    document.head.appendChild(s);
  });
}
/* 教育部筆畫（下載、畫法都在共用的 shared/strokes-api.js 的 Strokes；2026-11-21 起聽音補部件也用）：開始前的讀取畫面才下載（play.js 的 prepareThen、tablet.js）。
   strokeMaskOf(c)：這個字有筆畫資料、標了 l（部件分組和部件表第一層一塊對一塊、筆畫數相同，make_ruler.py 檢查的），而且塊數和現在的第一層一樣，才回傳；
   否則回傳 null，聽音補部件照舊用色塊遮擋。來源與授權見 docs/materials/stroke-data.md（教育部回信同意，要標出處、筆畫原樣）。 */
function strokeMaskOf(c){
  const sp = Strokes.of(c), r = sp && Parts.read(c, {from: 1});
  return sp && sp.l && r && r.layer === 1 && r.parts.length === sp.p.length ? sp : null;
}
/* 分組名稱：同一組的字用同一個預設位置（維護者的遮擋調整工具用它分組，MASK_GROUP_FIX 的 key 也是這個；改這裡要同步改 docs/scripts/make_mask_fix.js 說明和調整工具） */
function maskGroup(c){
  const r = Parts.read(c, {from: 1}), ps = r && r.layer === 1 ? r.parts : [], st = Parts.struct(c);
  if(st.includes("包圍")) return `${st}｜外層 ${ps[0]}`;
  if(st === "左右") return "左右｜" + (MASK_NARROW_LEFT.has(ps[0]) ? "左窄 " + ps[0] : MASK_NARROW_RIGHT.has(ps[1]) ? "右窄 " + ps[1] : "一般對半");
  if(st === "上下") return "上下｜" + (MASK_SHORT_TOP.has(ps[0]) ? "上短 " + ps[0] : MASK_SHORT_BOTTOM.has(ps[1]) ? "下短 " + ps[1] : "一般對半");
  return st;
}
/* 某個字第 idx 塊的遮擋：一串色塊，每塊 [左, 上,右, 下, 旋轉角度]（占字格的比例；角度單位是度，順時針為正，繞色塊中心）；沒有回傳 null。
   優先順序（2026-10-31）：個別字的人工調整（mask-fix.js 的 MASK_FIX，調整當時的第一層部件和現在一樣才用）→ 整組的人工調整（MASK_GROUP_FIX）→ 預設位置（maskBox）。
   第一層後來被老師改過的字，舊的調整不套用（回到預設位置），docs/scripts/check.js 會提醒重新調整。 */
function maskShapes(c, idx){
  const r = Parts.read(c, {from: 1});
  if(!r || r.layer !== 1) return null;
  const f = typeof MASK_FIX !== "undefined" ? MASK_FIX[c] : null;
  if(f && f.ps === r.parts.join(" ") && f[idx]) return f[idx].map(s => [s[0], s[1], s[2], s[3], s[4] || 0]);
  const g = typeof MASK_GROUP_FIX !== "undefined" ? MASK_GROUP_FIX[maskGroup(c)] : null;
  if(g && g[idx]) return g[idx].map(s => [s[0], s[1], s[2], s[3], s[4] || 0]);
  const b = maskBox(c, idx);
  return b ? [[...b, 0]] : null;
}
const maskIdxs = c => { const r = Parts.read(c, {from: 1}); return r && r.layer === 1 ? r.parts.map((_, i) => i + 1).filter(i => maskShapes(c, i)) : []; };
/* 聽音補部件能遮哪幾塊（2026-11-21）：被遮的部件要能當選項顯示。用筆畫畫的字（strokeMaskOf）每一塊都可以；
   不然部件要是一個字、楷書字型有收（「上半」「龸口」這種部件表的名稱、龶這種字型沒收的部件，用文字顯示不出來）。
   筆畫還沒下載時（設定畫面算題數）先當作載得到；下載失敗才只算文字顯示得出來的 */
const partShowable = p => [...p].length === 1 && (typeof hasKai !== "function" || hasKai(p));
/* 聽音選部件能不能出（2026-11-21）：答案部件（第二層）都要能當選項顯示：都是字型有收的字，或都切得出教育部筆畫（play.js 的 partSources）。
   筆畫還沒下載時（設定畫面算題數）先當作載得到；下載失敗才只算文字顯示得出來的 */
const pickShowable = c => {
  const ans = partsOf(c) || [];
  if(ans.every(partShowable)) return true;
  return Strokes.ready() ? !!pickStrokesOf(c) || ans.every(p => partSources(p).length > 0) : !Strokes.tried;
};
/* 這個字第二層每塊的教育部筆畫（shared/stroke-parts.js 的 q，維護者 2026-11-23 看對照圖確認過筆畫範圍的字才有），塊數要和現在的第二層一樣；沒有回傳 null */
function pickStrokesOf(c){
  const sp = Strokes.of(c), ps = partsOf(c);
  return sp && sp.q && ps && sp.q.length === ps.length ? sp.q : null;
}
const fillIdxs = c => {
  const ps = (Parts.read(c, {from: 1}) || {parts: []}).parts;
  const strokes = Strokes.ready() ? !!strokeMaskOf(c) : !Strokes.tried;
  return maskIdxs(c).filter(i => strokes || partShowable(ps[i - 1]));
};
/* 部件拼圖（R8，2026-12-07）：第一層 2 塊以上、而且有教育部筆畫可以切出每一塊（strokeMaskOf）的字才出；筆畫還沒試過時先當作載得到 */
const puzzleSkip = c => { const r = Parts.read(c, {from: 1}), ps = r && r.layer === 1 ? r.parts : null; return !ps || ps.length < 2 || (Strokes.tried && !strokeMaskOf(c)); };
const R6_MAX_PARTS = 5;   /* 聽音選部件：部件超過 5 個的字不出（要選的部件太多，選項會擠不下；2026-10-31 課本生字有 36 個） */
/* 評量目標能力表（B12，2026-10-31）：每個目標的特性只在這裡宣告，其他程式（設定畫面、玩法、提示、備課分析）都讀這張表，不再各自寫「if 目標是 R5 或 R6」。
   新增評量目標時在這裡加一列。欄位：
   formal／flu：能不能用在正式評量／流暢性（沒寫＝能；false＝只能練習的正確率）；
   noBingo：不能玩賓果的原因（沒寫＝能）；
   partsAnswer：答案是部件不是字（備課分析不做字的混淆和亂猜分析）；
   skip(c)：這個字這個目標不出題（沒寫＝都出）；
   loadMaskFix：要先載入遮擋調整資料 mask-fix.js（loadMaskFix()）；loadStrokes：要先載入教育部筆畫（共用的 Strokes.load()，聽音補部件、聽音選部件依筆畫畫字和選項；"practice"＝只有練習要載，部件重組練習的筆畫部件卡，2026-12-07）；
   writing：寫字組（大螢幕出題、學生寫在紙上，不留紀錄；設定步驟和出題畫面另外由 writing.js 處理）；
   hintUnfit：不適合的提示和原因（開發路線圖 A2，規格書「提示和題目的適配性」表裡的 ✗；△ 提示很強的還是可用，等維護者討論） */
const GOAL_CAPS = {
  R1: {hintUnfit: {pic:"答案就是圖片", mask:"會直接看到字"}},
  R2: {hintUnfit: {pic:"答案就是圖片", mask:"會直接看到字"}},
  R3: {},
  R4: {loadStrokes:true, skip: c => !partsOf(c), hintUnfit: {parts:"題目本身就是部件"}},
  R5: {loadMaskFix:true, loadStrokes:true, formal:false, flu:false, noBingo:"答案是部件，不能用賓果卡", partsAnswer:true, skip: c => !fillIdxs(c).length,
       hintUnfit: {parts:"答案就是部件之一", mask:"畫面已經是遮住的字"}},
  R6: {loadStrokes:true, formal:false, flu:false, noBingo:"答案是部件，不能用賓果卡", partsAnswer:true, skip: c => !partsOf(c) || partsOf(c).length > R6_MAX_PARTS || !pickShowable(c),
       hintUnfit: {parts:"答案就是部件"}},
  R7: {},
  /* 部件拼圖（2026-12-07 維護者提出）：聽音，把對的部件拖進字格裡對的位置；選項和聽音補部件一樣用第一層＋甲乙干擾部件；先只開放練習 */
  R8: {loadStrokes:true, formal:false, flu:false, noBingo:"答案是部件，不能用賓果卡", partsAnswer:true, skip: c => puzzleSkip(c),
       hintUnfit: {parts:"答案就是部件"}},
  W1: {writing:true, formal:false, flu:false, noBingo:"寫字不能玩賓果"},
  W2: {writing:true, formal:false, flu:false, noBingo:"寫字不能玩賓果"},
  W3: {writing:true, formal:false, flu:false, noBingo:"寫字不能玩賓果", skip: c => !partsOf(c)},
  /* 看遮擋寫國字（2026-12-08 E16）：要有第一層、而且有遮擋位置的字才出（同聽音補部件的 maskIdxs） */
  W4: {writing:true, formal:false, flu:false, noBingo:"寫字不能玩賓果", skip: c => !maskIdxs(c).length},
  /* 線上書寫評量的教學模式（2026-12-23 維護者決定，docs/plans/writing-modes.md）：只有線上書寫評量看得到、只有練習；
     teach：每一題先播語詞、看延伸造詞，按「開始寫」才寫（write-play.js） */
  W5: {writing:true, teach:true, formal:false, flu:false, noBingo:"寫字不能玩賓果"},
  W6: {writing:true, teach:true, formal:false, flu:false, noBingo:"寫字不能玩賓果"},
  W7: {writing:true, teach:true, formal:false, flu:false, noBingo:"寫字不能玩賓果"}
};
const goalCaps = (goal = state.goal) => GOAL_CAPS[goal] || {};
const wantStrokes = (goal = state.goal, kind = state.kind) => { const v = goalCaps(goal).loadStrokes; return v === true || (v === "practice" && kind !== "formal"); };   /* 這次作答要不要下載教育部筆畫 */
const isWriting = (goal = state.goal) => !!goalCaps(goal).writing;   /* 寫字組（W1～W7） */
const isTeach = (goal = state.goal) => !!goalCaps(goal).teach;   /* 線上書寫評量的教學模式（W5 描寫、W6 抄寫、W7 遮擋書寫）；W1～W4 是默寫 */
/* 寫字組分紙筆和線上書寫（2026-12-21，寫字第 3 版練習版，docs/plans/writing-v3.md 第 7 節）：
   紙筆（第 1、2 版）設定只有 3 步、不選學生、不留紀錄；線上書寫和識字一樣 4 步（選學生、作答方式、書寫設定），學生在電腦或平板上寫、存紀錄 */
const isWrPaper = () => isWriting() && !state.wOnline;
const isWrOnline = (goal = state.goal) => isWriting(goal) && !!state.wOnline;
const WRITE_SEC = 30;   /* 寫字每題預估的秒數（設定畫面估算時間用；實際由老師按「下一題」） */
const WRITE_ONLINE_SEC = 45;   /* 線上書寫每題預估的秒數（寫、按「寫好了」、看答案） */
/* 線上書寫的提示（7-3）：提示下一筆是學生按的按鈕；字形尺是格子的底色（老師開了就一直有）；描寫範字 2026-12-24 拿掉（要描就用描寫模式 W5）；
   亮下一筆是描寫、筆順練習每一筆寫之前淡淡亮出來（老師開了就一直有，同試寫頁） */
const WR_HINTS = {next: "提示下一筆", ruler: "字形尺", pre: "亮下一筆", check: "一筆一筆檢查", look: "再看一次"};
/* 檢查方式（2026-12-23 維護者決定，writing-modes.md 10-4；原本 8-1 的「書寫練習方式」）：老師在第 4 步提示勾「一筆一筆檢查」才一筆一筆檢查（試寫頁的 write-practice.js），
   沒勾是寫完按「寫好了」再判斷。程式裡的 mode：free＝寫完再檢查；trace＝描寫（W5）一筆一筆檢查；order＝其他模式一筆一筆檢查（紀錄的 wMode 照存這三個值） */
const WR_CHECK_NAME = {free: "寫完再檢查", trace: "一筆一筆檢查", order: "一筆一筆檢查"};
const wrChkKey = (goal = state.goal) => isTeach(goal) ? goal : "dict";   /* 「一筆一筆檢查」每個模式各記一個（默寫 W1～W4 共用一個） */
/* 遮擋書寫（W7，CCC）不開一筆一筆檢查（2026-12-23 維護者選 11-4）；寫錯一定蓋起來再寫（11-2，最少 1 次；訂正 2026-12-24 拿掉） */
const wrChecked = (goal = state.goal) => goal !== "W7" && !!state.wr.chk[wrChkKey(goal)];
const wrRetry = (goal = state.goal) => goal === "W7" ? Math.max(1, state.wr.retry) : state.wr.retry;
const wrMode = (goal = state.goal) => !wrChecked(goal) ? "free" : goal === "W5" ? "trace" : "order";
/* 學生看到的成績要不要看筆畫和筆順（2026-12-30 維護者決定，docs/decisions/2026-12-30-writing-show-shape-only.md）：只影響學生的螢幕，
   程式一樣全部計算、存進紀錄。一筆一筆檢查本來就在看筆畫和筆順，一定算有看 */
const wrShowFull = (goal = state.goal) => wrChecked(goal) || state.wr.full;
const WR_LOOKS = [2, 3, 5];   /* 遮擋書寫：範字給學生看幾秒（預設 3 秒，老師可以改） */
/* 線上書寫的闖關打怪獸（寫字第 3 版練習版第 2 步，writing-v3.md 第 4、7 節）：寫完這次全部的字是一關、一隻怪物（2026-12-23 維護者決定，
   原本「每幾個字一關」不直觀），血量＝全部字數 × 5 顆愛心，每寫完一個字打一下、打掉這個字的愛心數（4-4 C）；
   沒有書寫軌跡、程式不能判斷的字算 WR_NOTRACK_HEARTS 顆 */
const WR_NOTRACK_HEARTS = 3;
const WR_GAME_DESC = "闖關打怪獸：寫完全部的字，打倒一隻";
const goalSkips = (c, goal = state.goal) => { const f = goalCaps(goal).skip; return f ? f(c) : false; };
/* 部件提示對拆不開的字：黑圓圈遮住字的中心、只露出旁邊的樣子（2026-10-31，取代以前打亂旋轉的切塊；圓圈直徑約字寬的 0.5 倍，維護者 2026-10-31 看過 0.4、0.5、0.6 倍的截圖後選的）。
   蓋住中心後剩下的筆畫太少、認不出字形的字，不給這種提示，系統自動跳到下一個提示。
   用全字庫正楷體畫出 111 個拆不開的字，看截圖挑出認不出來的：一、入、人、八（「入」「人」「八」蓋住後都只剩兩撇，看起來一樣） */
const HOLE_SKIP = new Set([..."一入人八"]);
/* 幫每一課算好：總字數、是否每個字都有形近同音資料、拆得開的字數 */
for(const [bk, b] of Object.entries(BOOKS)) for(const L of Object.values(b.lessons)){
  const chars = [...(L.write + L.read)];
  L.total = chars.length; L.conf = chars.every(c => confOf(c, bk)); L.parts = chars.filter(c => partsOf(c)).length;
}

const GOALS = [
  /* 選目標的畫面只顯示名稱、一句話描述、遊戲畫面截圖（img，在 img/ 資料夾；還沒開放的目標沒有）。
     代號（2026-10-26 A1）：識字 R、寫字 W，一律「字母＋數字」，只是永久識別、不代表難度順序（排列順序用這個陣列的順序）；group 決定畫面左右欄；off 有字＝還沒開放（預設收起來）。舊代號 3、4-1 的紀錄不轉換 */
  {id:"R1", group:"識字", name:"聽音選圖",  what:"聽語詞，點出正確的圖片", off:"準備中"},
  {id:"R2", group:"識字", name:"看字選圖",  what:"看字或語詞，點出正確的圖片", off:"準備中"},
  {id:"R3", group:"識字", name:"聽音選字",  what:"聽題目唸「努力的努」，從長得像、唸起來像的字裡，點出「努」", img:"img/goal-R3.jpg"},
  {id:"R4", group:"識字", name:"部件重組",  what:"看拆開的部件（例如 氵＋青），點出組成的字（清）", img:"img/goal-R4.jpg"},
  {id:"R5", group:"識字", name:"聽音補部件", what:"聽題目，看少了一塊的字，從 4 個部件裡點出少的那一塊", img:"img/goal-R5.jpg"},
  {id:"R6", group:"識字", name:"聽音選部件", what:"聽題目，把組成這個字的部件全部點出來，再按「送出」", img:"img/goal-R6.jpg"},
  {id:"R8", group:"識字", name:"部件拼圖", what:"聽題目，把部件拖到對的位置，拼成一個字（用點的也可以）", img:"img/goal-R8.jpg"},
  {id:"R7", group:"識字", name:"看句子選字", what:"看句子，選出適合的字", off:"準備中"},
  /* 寫字組第 1 版（E3，2026-11-10）：大螢幕出題、學生寫在紙上，老師自己改；不留成績、不記紀錄（writing.js；規則見 docs/plans/writing-discussion.md） */
  {id:"W1", group:"寫字", name:"看注音寫國字", what:"看語詞裡的注音，寫出國字", img:"img/goal-W1.jpg"},
  {id:"W2", group:"寫字", name:"聽音寫字",  what:"聽「蜜蜂的蜂」，寫出國字", img:"img/goal-W2.jpg"},
  {id:"W3", group:"寫字", name:"看部件寫字", what:"看拆開的部件，寫出組成的字", img:"img/goal-W3.jpg"},
  {id:"W4", group:"寫字", name:"看遮擋寫國字", what:"看被遮住一部分的字，寫出完整的字", img:"img/goal-W4.jpg"},
  /* 線上書寫評量的教學模式（2026-12-23，writing-modes.md）：teach＝只在線上書寫評量第 1 步的「模式」出現，紙本出卷看不到 */
  {id:"W5", group:"寫字", teach:true, name:"描寫", what:"先聽語詞、看造詞，再照著格子裡淡淡的字描"},
  {id:"W6", group:"寫字", teach:true, name:"抄寫", what:"先聽語詞、看造詞，再看著旁邊的字，在空格子裡寫"},
  {id:"W7", group:"寫字", teach:true, name:"遮擋書寫（CCC）", what:"先聽語詞、看造詞；看一下字就遮住，靠記憶寫出來，再和標準字比一比。看幾秒，老師可以改"}
];
/* 紀錄裡的 goal 值換成畫面和 Excel 上的目標名稱（2026-10-25 起不寫「目標 3」）；沒有這個目標就照寫原值 */
const goalName = id => { const g = GOALS.find(x => x.id === id); return g ? g.name : `目標 ${id}`; };
const KINDS = [
  {id:"formal",   name:"正式評量", desc:"每次條件都一樣、沒有提示，看學生真正會多少"},
  {id:"practice", name:"練習",     desc:"可以給提示、玩遊戲，選項和題數都能調整"}
];
const MODES = [
  {id:"acc", name:"正確率模式", desc:"不限時，把題目做完，看答對多少、答得多快"},
  {id:"flu", name:"流暢性模式", desc:"限時，時間到就停，看每分鐘答對幾個字"}
];
/* 畫面與聲音：作答畫面字的大小、設定畫面的大小（數字是放大倍數） */
const FONT_SIZES = [["0.8","小"],["1","標準"],["1.2","大"],["1.4","特大"]];
const UI_SIZES = [["0.85","小"],["1","標準"],["1.15","大"]];
/* 多人輪流換人時的提醒方式（畫面一定會顯示「換 ○○」）；預設是畫面＋提示音，要唸名字再到「畫面與聲音」改 */
const HINT_SIDES = [["right","右邊（預設）"],["left","左邊"]];
const HINT_BAR_PRACTICE = [["off","不顯示（預設）"],["on","顯示"]];
const TURN_STYLES = [["chime","畫面＋提示音（預設）"],["voice","畫面＋唸出名字"],["both","畫面＋提示音＋唸出名字"],["silent","只有畫面"]];
const LIMITS = [["30","30 秒"],["60","1 分鐘"],["120","2 分鐘"]];
/* 每題的選項數只有 4 個、6 個（維護者 2026-11-11 決定拿掉 3 個：3 個選項時干擾字的組合只剩同詞和同音，分析錯誤類型時每類各佔一半，不容易看出差別）。
   舊紀錄裡的 choices 是 3 的不動；分析（teacher.js 的 chanceQs）本來就是每題依實際選項算，所以舊紀錄照樣能分析 */
const CHOICES = [["4","4 個"],["6","6 個"]];
const choiceText = c => c === "bingo" ? "生字賓果卡" : c === "parts" ? "部件選項（至少 6 個，依這個字的部件數決定）" : `${c} 個選項`;
/* 練習的玩法（第 4 步選）：一般、主題遊戲、生字賓果三個按鈕（2026-10-24 維護者決定；2026-11-06 B13 從「一般模式」「遊戲」改名，代號不變）；正式評量看「評量設定」（遊戲開或關），生字賓果只在練習
   icon：第 4 步卡片上的小圖示（自己畫的 SVG，不用圖片檔）；desc：卡片上的一句話說明 */
const ICON_LINE = `stroke="#1f3d36" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const PLAYS = [
  {id:"color",   name:"一般", desc:"沒有遊戲，畫面換成主題的顏色",
   icon:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 7C18 7 7 17 7 31c0 13 10 24 22 24 4 0 6-2 6-5 0-2-1-3-1-5 0-3 2-5 5-5h6c8 0 13-6 13-13C58 16 47 7 32 7z" fill="#f6dfb4" ${ICON_LINE}/><circle cx="20" cy="27" r="5" fill="#d64534"/><circle cx="31" cy="17" r="5" fill="#2a78d6"/><circle cx="44" cy="21" r="5" fill="#2c7a69"/><circle cx="21" cy="41" r="5" fill="#e0a21b"/></svg>`},
  {id:"game",    name:"主題遊戲",  desc:"邊答題邊闖關",
   icon:`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M19 22l-5-11M45 22l5-11" ${ICON_LINE}/><ellipse cx="32" cy="38" rx="23" ry="20" fill="#8fd16a" ${ICON_LINE}/><circle cx="32" cy="32" r="8" fill="#fff" ${ICON_LINE}/><circle cx="33" cy="33" r="3.5" fill="#1f3d36"/><path d="M21 45q11 9 22 0z" fill="#fff" ${ICON_LINE}/><path d="M27 47l2 4 2-4M33 47l2 4 2-4" fill="none" stroke="#1f3d36" stroke-width="2"/></svg>`},
  {id:"bingo",   name:"生字賓果", desc:"聽到哪個字就點，連成一線",
   icon:`<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="7" y="7" width="50" height="50" rx="8" fill="#fff" ${ICON_LINE}/><path d="M23.7 7v50M40.3 7v50M7 23.7h50M7 40.3h50" stroke="#1f3d36" stroke-width="2"/><circle cx="15.3" cy="15.3" r="5.5" fill="#d64534"/><circle cx="32" cy="32" r="5.5" fill="#d64534"/><circle cx="48.7" cy="48.7" r="5.5" fill="#d64534"/><path d="M11 11l42 42" stroke="#e0a21b" stroke-width="3" stroke-linecap="round" opacity=".85"/></svg>`}
];
/* ---------- 玩法相容表（開發路線圖 B9，2026-10-24 維護者決定） ----------
   「遊戲」在程式裡分兩類：對抗類（答對累積進度、最後擊敗目標）、建築類（答對疊一層、最後完成作品），動畫照這兩類做。
   學生看到的是遊戲卡片（主題・動作），點一張就同時選好主題和遊戲；前台不顯示分類名稱。
   之後加新的遊戲或主題：在 GAME_CARDS 加一列，能不能用的規則都寫在 playWhy。
   （現在一個主題一張卡片，卡片用主題代號辨認；之後同一個主題要有兩種遊戲時，卡片要另外給代號。） */
/* partner：這個遊戲有「貼紙夥伴出場」（2026-10-26 維護者決定：海洋是釣魚、甜點是做蛋糕，不是攻擊，所以沒有） */
const GAME_TYPES = {fight:"對抗類", build:"建築類"};
const GAME_CARDS = [
  {theme:"space",   type:"fight", act:"打外星人", partner:true},
  {theme:"ocean",   type:"fight", act:"釣大魚"},
  {theme:"dino",    type:"fight", act:"孵恐龍蛋", partner:true},
  {theme:"dessert", type:"build", act:"做蛋糕"}
];
const gameCard = theme => GAME_CARDS.find(c => c.theme === theme);
/* 個人或合作（2026-10-26 起不再讓老師選，跟著玩法走）：多位學生在大螢幕輪流的練習才有「合作」，
   選「遊戲」或「賓果」就是大家合作（遊戲＝同一隻怪獸，賓果＝共用一張卡），只有「一般」是各玩各的。
   平板（每人一台）、正式評量（每位學生獨立作答，2026-10-24 決定）、流暢性、只有一位學生都是個人 */
const coopPossible = () => state.kind !== "formal" && state.answer !== "qr" && state.answer !== "oneround" && state.mode !== "flu" && selKids().length > 1;
const team = () => coopPossible() && (playNow() === "game" || playNow() === "bingo") ? "coop" : "solo";
const sharedBingo = () => coopPossible() && playNow() === "bingo";   /* 多位學生共用一張賓果卡（E15）；平板、一位學生仍是一人一張 */
/* 某個玩法這次能不能用；不能用時回傳原因（設定畫面把卡片變灰並寫出來），能用回傳空字串 */
function playWhy(id){
  if(id === "color") return "";
  if(state.mode === "flu") return "流暢性模式不能用";
  /* 接力（一人一輪，E19，2026-11-06 維護者決定）：一人做完才換人，合作打怪獸、共用賓果卡不成立，先停用 */
  if(state.answer === "oneround" && selKids().length > 1) return "接力先不能用";
  if(id === "bingo") return goalCaps().noBingo ? goalCaps().noBingo : state.answer === "splitturn" ? "分區輪流之後再支援賓果" : "";
  return "";
}
/* 這次實際用的玩法：選的不能用時，改用第一個能用的 */
const playNow = () => !playWhy(settings.practicePlay) ? settings.practicePlay : PLAYS.map(p => p.id).find(id => !playWhy(id)) || "color";
/* 第 4 步其他列的小圖示：注音、報讀（喇叭） */
const ROW_ICONS = {
  "注音": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#2c7a69"/><text x="12" y="17" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">ㄅ</text></svg>`,
  "報讀": `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#2a78d6" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>`
};
/* 作答畫面「喇叭」按鈕上的圖案（2026-11-21：有學生怕喇叭符號，老師可以換成可愛圖案；設定 speakerIcon，預設 speaker）。
   全部是 24×24 的 SVG、用文字顏色（currentColor）畫，大小和按鈕樣式不變，只換裡面的圖。 */
const SPK_LINE = `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
const SPEAKER_ICONS = [
  {id:"speaker", name:"喇叭", body:`<path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>`},
  {id:"smile", c:"#f5a623", d:"#b97a0c", name:"笑臉", body:`<g ${SPK_LINE}><circle cx="12" cy="12" r="9"/><path d="M7.8 14.2q4.2 4.2 8.4 0"/></g><circle cx="9" cy="9.8" r="1.3" fill="currentColor"/><circle cx="15" cy="9.8" r="1.3" fill="currentColor"/>`},
  {id:"cat", c:"#f2799f", d:"#b84a70", name:"小貓", body:`<path ${SPK_LINE} d="M4.5 4.5l4 3h7l4-3v9a7.5 7.5 0 0 1-15 0z"/><circle cx="9" cy="13" r="1.2" fill="currentColor"/><circle cx="15" cy="13" r="1.2" fill="currentColor"/><path ${SPK_LINE} d="M10.5 16.3q1.5 1.3 3 0"/>`},
  {id:"bunny", c:"#a98be0", d:"#7656b0", name:"小兔", body:`<g ${SPK_LINE}><ellipse cx="9" cy="5.5" rx="2" ry="4"/><ellipse cx="15" cy="5.5" rx="2" ry="4"/><circle cx="12" cy="15" r="6.5"/><path d="M10.5 17.3q1.5 1.3 3 0"/></g><circle cx="9.7" cy="14" r="1.1" fill="currentColor"/><circle cx="14.3" cy="14" r="1.1" fill="currentColor"/>`},
  {id:"star", c:"#f2b705", d:"#b38600", name:"星星", body:`<path fill="currentColor" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z"/>`},
  {id:"heart", c:"#ee5f8f", d:"#b3365f", name:"愛心", body:`<path fill="currentColor" d="M12 21S3 15.5 3 9.2A4.6 4.6 0 0 1 12 7.4 4.6 4.6 0 0 1 21 9.2C21 15.5 12 21 12 21z"/>`}
];
/* 可愛配色：按鈕底色 c、立體陰影 d 用 CSS 變數 --spk、--spk-d 帶進按鈕（index.html 的 .speaker、.hspk、.wspk、.whint 讀）；喇叭沒有設定，維持原本的紅色 */
const speakerStyle = (id = settings.speakerIcon) => { const i = SPEAKER_ICONS.find(x => x.id === id); return i && i.c ? ` style="--spk:${i.c};--spk-d:${i.d}"` : ""; };
/* 喇叭按鈕裡的圖（size 預設 55%，和原本一樣）；設定裡的代號找不到就用喇叭 */
const speakerSvg = (id = settings.speakerIcon, size = "55%") =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${(SPEAKER_ICONS.find(i => i.id === id) || SPEAKER_ICONS[0]).body}</svg>`;
/* 提示層級草案：0 無提示；1–3 系統給；4–7 老師給（作答畫面上的按鈕） */
const LEVELS = [
  {n:1, who:"系統", items:[["word","語詞挖空（○瓜的○）"],["sent","句子"]]},
  {n:2, who:"系統", items:[["pic","圖片"]]},
  {n:3, who:"系統", items:[["parts","部件"],["mask","遮擋字"]]}
];
/* 已刪除的提示（2026-11-02 維護者決定刪除「聲音」再慢慢唸一次、「字形」淡淡的字形）：設定畫面不再出現、作答時不再給；
   舊的作答紀錄、老師存的設定裡還有這兩個代號，顯示名稱時用這裡的（設定裡的會被 HINT_ORDER 自動濾掉） */
const RETIRED_HINTS = {sound:"聲音（已刪除）", shape:"字形（已刪除）", trace:"描寫範字（已刪除）"};
const TEACHER = "口語提示（用說的提醒）、示範（做一次給學生看）、肢體提示（牽著手做）、完全提示（直接告訴答案）";
const HINT_ORDER = LEVELS.flatMap(l => l.items.map(i => i[0]));
const hintName = id => (LEVELS.flatMap(l => l.items).find(i => i[0] === id) || [id, WR_HINTS[id] || RETIRED_HINTS[id] || id])[1];
const REACT = {remove:"選錯的選項打叉", next:"出現下一個提示", free:"不幫忙，讓學生自己再試", reveal:"告訴學生答案、唸一次，再做下一題"};   /* 選錯的選項每次都會停用，remove 只是舊紀錄的說法 */
const ANSWERS = [
  {id:"turn",    name:"大螢幕・輪流",   desc:"大家看同一個螢幕。1 位學生自己做；2～4 位就輪流，每題換人", min:1, max:4},
  /* 接力＝一人一輪（E19，2026-11-06 維護者決定；名稱同日從「一人一輪」改成「接力」）：一位學生做完自己全部的題目才換下一位；先只開放練習、正確率，遊戲和賓果先停用（playWhy）；
     作答模式記在紀錄的 answer 欄（oneround），不加新欄位 */
  {id:"oneround", name:"大螢幕・接力", desc:"2～4 位學生。一位全部做完，再換下一位；每人的字一樣、順序不同（只能用在練習）", min:2, max:4},
  /* 分區輪流（E14，2026-10-25 維護者決定）：版面同時顯示所有人，輪到的人那一區亮起；一次仍只有一人作答。
     最多 3 位；先只開放練習、正確率模式（setup.js 的 step3Miss 寫原因）；作答模式記在紀錄的 answer 欄，不加新欄位 */
  {id:"splitturn", name:"大螢幕・分區輪流", desc:"2～3 位學生。每人在螢幕上有自己的一區，輪到誰，那一區就亮起來（只能用在練習）", min:2, max:3},
  {id:"split",   name:"大螢幕・同時",   desc:"2～4 位學生在同一個螢幕上，各做各的", min:2, max:4, off:"準備中"},
  {id:"present", name:"大螢幕・紙筆作答", desc:"螢幕出題，學生寫在紙上，老師改完再輸入結果", min:1, max:99, off:"準備中"},
  /* 平板作答（tablet.js）：一個 QR code 可以給幾位學生，每位在自己的平板點自己的代號；練習和正式評量都能用（2026-10-25 起，A3-18） */
  {id:"qr",      name:"平板掃 QR code", desc:"學生各自用平板掃描作答，做完紀錄會傳給老師（第一次使用要先設定 Google 表單）", min:1, max:12}
];
/* 「不設定日期」：2026-10-25 A8 起不再依年級自動判斷時期（原本寫「依學生年級自動判斷」，2026-11-06 改名） */
const TAUGHT = [["","不設定日期"],["dates","輸入教學日期"],["notYet","還沒教"]];
/* 前後測（A8，2026-10-25）：一般老師只有前測、後測；沒標的紀錄這一欄是空白。研究時期（基線期／介入期／維持期）以後由研究計畫事先設定 */
const PREPOST = ["前測","後測"];
const GRADES = ["一","二","三","四","五","六"];

/* 作答紀錄的格式版本（開發路線圖 A4）：每筆紀錄都記下 fmt，之後改紀錄格式時新舊資料分得開。
   改格式的規則：只加新欄位、不改舊欄位的意思；真的要改意思時，版本加 1，並寫在下面和 docs/design/records.md。
   1＝2026-10-21 以前的紀錄（沒有 fmt 這一欄）；2＝加上 fmt 與裝置類型 device；
   3＝2026-10-25 A8（見 docs/design/a8-terms.md）：刪掉 phase（評量時機），加上 prepost（前後測）、planId／planVer／rphase（研究計畫與研究時期，研究計畫做出來前都是空白）。
   第 3 版直接改格式、不處理舊紀錄的對應（維護者決定：現在幾乎無人使用） */
const RECORD_FORMAT = 3;
/* 回家學習單做的紀錄（2026-12-08，欄位 place＝"home"；只加欄位、格式不升版）：回家可能有大人幫忙，不算進任何統計、出題排序和比較，只在老師專區的回家作業欄位看（見 docs/design/records.md） */
const isHome = r => r.place === "home";
/* 作答的裝置類型：觸控而且螢幕短邊小於 600 像素＝手機；主要靠手指點（沒有滑鼠）＝平板；其他＝電腦 */
function deviceType(){
  const touch = navigator.maxTouchPoints > 0, coarse = matchMedia("(pointer: coarse)").matches;
  if(touch && Math.min(screen.width, screen.height) < 600) return "手機";
  return coarse ? "平板" : "電腦";
}

let recordsLoaded = false;   /* records.js 讀完作答紀錄後設成 true（新學期整理名單要等紀錄讀完才能判斷） */
const DAY = 864e5;
const today = new Date(); today.setHours(0,0,0,0);
const iso = d => new Date(d.getTime() - d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const parse = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); };
const md = s => { const d = parse(s); return `${d.getMonth()+1}/${d.getDate()}`; };
/* 老師專區「進階分析」分頁（更多圖表與明細、樞紐分析）：2026-11-11 維護者決定暫時隱藏（程式沒有刪：teacher.js 的第 16～18 節、pivot.js 都還在，老師存在瀏覽器的「我的比較」也沒動）。
   隱藏時：老師專區不顯示「進階分析」分頁、也不下載 pivot.js。要恢復：這裡改成 true，再執行 node docs/scripts/bump.js 換版本號。
   恢復前先確認：舊代號 3、4-1 在進階分析還被當成另外兩個目標（pivot.js 的 goal 分組、匯出 Excel 的「評量目標」欄），要像個人頁一樣用 teacher.js 的 goalKey 併進 R3、R4。原因與做法見 docs/history/history-2026-11-11.md「進階分析暫時隱藏」 */
const ADVANCED_ANALYSIS = false;
/* 儲存名稱表：識字評量存在這台電腦的資料（localStorage、sessionStorage），名稱只寫在這裡。
   其他檔案用 KEYS.settings 這樣拿，不要自己打完整的名稱（打錯一個字，老師存的資料就讀不到）；
   用了表裡沒有的名稱，自動檢查會報錯。新增名稱時也寫進 docs/code/architecture.md 第 6 節。
   作答紀錄的 IndexedDB 名稱在 records.js 的 REC_DB（只有它用）。 */
const KEYS = Object.freeze({
  settings:"literacy-settings", kids:"literacy-kids", kidsArchived:"literacy-kids-archived", kidsTerm:"literacy-kids-term", teach:"literacy-teach", wordsets:"literacy-wordsets",
  ui:"literacy-ui", preset:"literacy-preset", teacher:"literacy-teacher", pivot:"literacy-pivot", pivots:"literacy-pivots",
  lastBackup:"literacy-lastBackup", writingSets:"literacy-writing-sets",   /* 寫字評量存過的題目（writing.js，最近 10 份） */
  tablet:"literacy-tablet"   /* sessionStorage：平板作答這個分頁的練習設定 */
});
/* 平板作答（tablet.js）：學生掃老師電腦上的 QR code 打開網頁，網址 #t= 後面帶著這次練習的設定。
   這時設定、學生、教學日期、字組都從網址讀（TABLET.d，名稱和 localStorage 相同），也不寫回平板（平板可能也是別的老師在用的）。
   網址裡有學生名字：一打開就把設定移到這個分頁的 sessionStorage（關掉分頁就不見），網址列只留 #t，
   瀏覽紀錄比較不會留下名字；重新整理時從 sessionStorage 讀回來。
   讀不出來時 TABLET＝{bad:true}，tablet.js 會請學生重新掃描。 */
const TABLET = (() => {
  const m = location.hash.match(/^#t=([\w-]+)/);
  let raw = m && m[1];
  if(raw){ try { sessionStorage.setItem(KEYS.tablet, raw); history.replaceState(null, "", location.pathname + location.search + "#t"); } catch(e){} }
  else if(location.hash === "#t"){ try { raw = sessionStorage.getItem(KEYS.tablet); } catch(e){} if(!raw) return {bad:true, copied:true}; }
  else return null;
  try { const b = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    return {...JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0)))), raw}; } catch(e){ return {bad:true}; }   /* raw：tablet.js 的「複製完整網址」用 */
})();
if(TABLET) document.documentElement.classList.add("tablet");
const load = (k, fallback) => { if(TABLET) return (TABLET.d || {})[k] ?? fallback; try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? fallback; } catch(e){ return fallback; } };
const store = (k, v) => { if(TABLET) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };

/* =========================================================
   2. 存在這台電腦的資料（設定、學生、教學日期）
   用瀏覽器的 localStorage 保存，換電腦或清除瀏覽資料就會不見，
   所以「作答紀錄」面板有備份功能。
   ========================================================= */

/* 學年與學期：8 月到隔年 1 月是上學期，2 月到 7 月是下學期 */
const M = today.getMonth() + 1;
const SCHOOL_YEAR = (M >= 8 ? today.getFullYear() : today.getFullYear() - 1) - 1911;
const TERM = (M >= 8 || M <= 1) ? "上" : "下";
const termIndex = (grade, term) => (grade - 1) * 2 + (term === "上" ? 0 : 1);

/* 正式評量的標準條件（存在這台電腦） */
/* formalTheme：正式評量也用主題和貼紙（預設要用；從基線期起每次都一樣，前後才能比較）
   畫面與聲音（每台電腦自己的設定）：fontScale 作答畫面字的大小、uiScale 設定畫面大小、rate 唸讀速度、sfx 音效開關 */
/* 預設值另外放一份（SETTINGS_DEFAULT）：平板作答、回家學習單的 QR code 只帶和預設不一樣的設定，網址比較短、比較好掃（tablet.js 的 tabletPack，2026-12-29） */
const SETTINGS_DEFAULT = Object.freeze({choices:"4", rate:0.85, formalTheme:true,
  fontScale:"1", uiScale:"1", sfx:true, turnStyle:"chime",
  /* 作答時右上角顯示計時：練習預設顯示；正式評量預設不顯示（可能讓學生緊張、影響反應時間），在評量設定打開 */
  clockPractice:true, clockFormal:false,
  /* 打怪獸（3-3）：正式評量不玩（A3-16）。
     練習的玩法在第 4 步選（practicePlay：一般 color／遊戲 game／生字賓果 bingo，預設遊戲）；
     多位學生在大螢幕輪流時，選遊戲就是大家合作（data.js 的 team） */
  /* 練習打怪獸：每做完幾題跳一次動畫（細部設定 → 練習與遊戲；預設 3 題，2026-10-22 維護者決定） */
  sceneEvery:"3",
  /* 貼紙夥伴出場（練習的打怪獸加強，2026-10-26 維護者決定；預設開（2026-10-26 維護者改，原本預設關），第一版沒有按鈕互動） */
  partner:true,
  /* 合作玩遊戲時，全組得到同一張貼紙（預設是，2026-10-24 維護者確認；2026-10-26 加開關，取消勾選＝每位學生各抽各的） */
  coopSame:false,
  /* 練習的選項加注音（3-4）：第 4 步可以改；正式評量的選項一律不加（會變成看注音找字） */
  practiceBpmf:false,
  /* 報讀提示：語詞、句子提示旁的小喇叭，按了念出完整語詞或句子。練習在第 4 步開關（預設開）；
     正式評量看「評量設定」（預設關，從基線期起維持同一個設定）；部件重組（4-1）一律沒有 */
  practiceRead:true,
  /* 作答畫面喇叭按鈕的圖案（SPEAKER_ICONS 的代號；有學生怕喇叭符號時老師換掉，練習和正式評量都用同一個，不影響成績與紀錄） */
  speakerIcon:"speaker",
  /* 作答畫面「老師提示紀錄」欄固定在螢幕的哪一邊：right／left（細部設定 → 畫面與聲音；預設右邊，2026-10-25 維護者要求，老師比較好按） */
  hintSide:"right",
  /* 練習時顯示「老師提示紀錄」欄（2026-12-09 維護者決定預設不顯示：回家練習容易一直點到、手機上佔空間；需要的老師在細部設定 → 畫面與聲音打開）。
     正式評量不看這個設定，一律顯示（A3-9）；流暢性、平板作答本來就不顯示 */
  practiceHintBar:false});
const settings = Object.assign({}, SETTINGS_DEFAULT, load(KEYS.settings, {}));
/* 以前存的「打怪獸要不要玩」（practiceGame）換成新的玩法設定 */
if(!settings.practicePlay) settings.practicePlay = settings.practiceGame === false ? "color" : "game";
if(settings.practicePlay === "monster") settings.practicePlay = "game";   /* 2026-10-24 以前叫「打怪獸」 */
delete settings.practiceGame;
const saveSettings = () => store(KEYS.settings, settings);
/* 以前存的選項數是 3（2026-11-11 拿掉）：自動改成 4，並記下原本是多少，評量設定裡提醒老師一次（正式評量的選項數要前後一致，所以不能默默改掉） */
if(!CHOICES.some(c => c[0] === settings.choices)){ settings.choicesWas = String(settings.choices); settings.choices = "4"; saveSettings(); }

/* 學生名單：年級記的是設定那一年的年級，之後每學年自動升級 */
/* 第一次打開時名單是空的，老師自己新增學生（2026-10-31 維護者決定：不再放範例的 S01、S02，
   每個人第一位學生的代號不會一樣，換電腦還原備份也不會多出沒人認領的範例學生） */
const kids = load(KEYS.kids, []);
const saveKids = () => store(KEYS.kids, kids);
/* 封存的學生（2026-10-31）：從「現在名單」搬到這份名單，遊玩頁、分析頁、平板都看不到（它們都只讀 kids）；
   作答紀錄、貼紙、頭像都不動，取消封存就搬回 kids。分析頁要用 archivedCodes() 把他們的紀錄排除（包括全班統計） */
const kidsArchived = load(KEYS.kidsArchived, []);
const saveArchived = () => store(KEYS.kidsArchived, kidsArchived);
const archivedCodes = () => new Set(kidsArchived.map(k => k.code));
/* 名單裡有這個代號嗎（現在名單或封存區）：匯入紀錄時用，封存學生的紀錄照收、不當成「不在名單」 */
const knownKid = code => kids.some(k => k.code === code) || kidsArchived.some(k => k.code === code);
/* 學生名字不能重複（2026-10-31 維護者決定，現在名單和封存區一起算）：回傳已經用這個名字的另一位學生，沒有就是 undefined */
const nameTaken = (name, except) => name ? [...kids, ...kidsArchived].find(k => k !== except && k.name === name) : undefined;
const nameClash = (name, other) => `已經有一位叫「${name}」的學生${kidsArchived.includes(other) ? "（在封存區）" : ""}了。\n\n學生名字不能重複，請換一個名字，例如加上姓氏、座號，或「${name}A」。`;
/* 新學生的代號由系統產生隨機碼（2026-10-31 維護者決定，老師不用也不能自己取）：改名字、換人都不會撞到同一個代號；
   不含容易看錯的字（0 o 1 l i）。舊的代號（例如 S01）照舊。 */
const CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
function newKidCode(){
  const taken = new Set([...kids, ...kidsArchived].map(k => k.code));
  for(;;){
    const b = new Uint8Array(6);
    if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else b.forEach((_, i) => b[i] = Math.random() * 256);
    const c = [...b].map(n => CODE_CHARS[n % CODE_CHARS.length]).join("");
    if(!taken.has(c)) return c;
  }
}
/* 學生分組（組名＋學生代號）：在「學生名單」編輯，教學日期、老師專區「多位學生」共用；
   存在老師專區的設定（KEYS.teacher 的 groups 欄，只存代號），不進作答紀錄 */
const getGroups = () => (load(KEYS.teacher, {}).groups || []).filter(g => g && g.name && Array.isArray(g.kids));
const saveGroups = gs => { const t = load(KEYS.teacher, {}); t.groups = gs; store(KEYS.teacher, t); };
/* 本學期教學安排（選填，每學期一筆）：level＝課程調整到幾年級，其餘為每週節數 */
const PLAN_KEY = `${SCHOOL_YEAR}${TERM}`;
/* 三種課程分開記錄節數，各自可填開始日期（學期中才加入的學生） */
const SERVICES = [
  {id:"regular",  name:"原班",     parts:[["regular","每週"]]},
  {id:"resource", name:"資源班",   parts:[["pull","抽離"],["extra","外加"]]},
  {id:"support",  name:"學習扶助", parts:[["support","每週"]]}
];
const DOSE = SERVICES.flatMap(v => v.parts);
const planOf = k => (k.plans && k.plans[PLAN_KEY]) || {};
const dosage = p => DOSE.reduce((s,[id]) => s + (p[id] || 0), 0);
const adjLevel = k => planOf(k).adjust ? planOf(k).level : null;
const kidGrade = k => Math.min(6, k.grade + (SCHOOL_YEAR - (k.sy || SCHOOL_YEAR)));
const kidBy = code => kids.find(k => k.code === code);
/* 老師看的畫面：「姓名（代號）」；學生看的畫面（輪到誰、結果）：只顯示姓名，沒填姓名才顯示代號 */
/* 名字不重複就只顯示名字（代號是隨機碼，不給老師看）；同名或沒填名字才加上代號 */
const kidLabel = k => !k.name ? k.code : kids.filter(o => o.name === k.name).length > 1 ? `${k.name}（${k.code}）` : k.name;
const kidShow = k => k.name || k.code;
/* 判斷時機用的「學習年級」：有課程調整就用調整後的年級 */
const studyGrade = k => adjLevel(k) || kidGrade(k);
const gradeText = k => `${GRADES[kidGrade(k)-1]}年級${adjLevel(k) ? `・課程調整到${GRADES[adjLevel(k)-1]}年級` : ""}`;

/* 教學日期：每一課一筆「全班預設」，{type:"dates", start, end} 或 {type:"notYet"}；沒有紀錄就依學生年級判斷。
   同一課學生進度不同時（例如學扶、跨受試研究），個別學生可以另外設定，存在 kids：{學生代號: {type, start, end}}（2026-10-21，A8）。
   沒有個別設定的學生沿用全班預設；舊資料沒有 kids，就是全班預設，不用轉換。 */
const key = (b,n) => b + "-" + n;
const teach = load(KEYS.teach, {});
const saveTeach = () => store(KEYS.teach, teach);
/* 某位學生在某一課實際用的教學日期：有個別設定就用個別的，沒有就用全班預設 */
const teachFor = (k, code) => { const t = teach[k] || {}; return (code && t.kids && t.kids[code]) || t; };

/* 線上書寫的預設設定（說明見 state 的 wr）。寫字的回家學習單一律用這份，不跟著老師在第 4 步改過的（homesheet.js，2026-12-31） */
const wrDefault = () => ({retry:1, hints:new Set(["next"]), chk:{W5:true}, pre:false, tol:"mid", look:3, full:true});
const state = {
  theme:"",   /* 這次實際用的主題（""＝不用主題） */
  themePick:"",   /* 第 4 步學生點的主題：""＝還沒點、none＝不用主題、或主題代號；選好才能開始，再玩一次沿用 */
  /* 每位學生不同的提示（只在進階設定的練習）：學生代號 → {hints:Set, rule:[]}；沒有的學生用大家共用的 pHints、pRule */
  kidHints:{}, hintFor:"",
  goal:"R3", kind:"formal", mode:"acc", limit:"60",
  pChoices:"6", pHints:new Set(["word","parts"]), pRule:["next","next","free"],   /* 練習提示預設（A3-6，2026-10-25 改）：錯 1 次語詞挖空、錯 2 次部件拆解、錯 3 次沒有提示也不顯示答案，讓學生自己點 */
  ed:"翰林", book:"h2", lessons:[], qCount:null, qMethod:"even", answer:"turn",
  prepost:"",   /* 這次是前測還是後測（只有正式評量；""＝不標）。沒有前後測代號、不做補考（2026-10-25） */
  kids:new Set(),
  /* 寫字評量：紙本出卷或線上書寫（wOnline，跟著入口：WR_ONLINE_PAGE）；線上書寫的設定 wr：答錯後再寫幾次 retry（0＝看答案就下一題）、提示 hints、
     一筆一筆檢查 chk（每個模式各一個，描寫預設勾）、一筆一筆檢查要不要亮下一筆 pre、寬鬆度 tol（練習老師選，預設中）、遮擋書寫看幾秒 look */
  wOnline:false, wr:wrDefault()
};
let dBook = "h2";
/* 名稱（2026-12-28 維護者改）：?area=wonline 現在叫「寫字評量」（原本「線上書寫評量」），?area=write 叫「寫字評量卷」；下面和其他檔案的註解有些還是舊名稱。 */
/* 首頁兩張卡片（2026-11-10 維護者決定，見 docs/decisions/2026-11-07-writing-plan.md）：「識字評量」tools/literacy/、「寫字評量」tools/literacy/?area=write。
   同一個網頁，學生名單、課本、教學日期、作答紀錄、備份共用；只差第 1 步看到哪一組評量目標、網頁標題。兩邊不能互相切換，要換就回首頁（維護者決定）。平板作答一律是識字 */
/* 2026-12-22 維護者決定再分出第三張卡片「線上書寫評量」tools/literacy/?area=wonline（docs/decisions/2026-12-22-writing-online-entry.md）：
   AREA 一樣是「寫字」（看寫字的評量目標），WR_ONLINE_PAGE＝線上書寫的入口，固定線上書寫；「寫字評量」入口固定紙本出卷，兩邊不能切換 */
const AREA_Q = new URLSearchParams(location.search).get("area");
const AREA = !TABLET && (AREA_Q === "write" || AREA_Q === "wonline") ? "寫字" : "識字";
const WR_ONLINE_PAGE = AREA === "寫字" && AREA_Q === "wonline";
if(AREA === "寫字") Object.assign(state, {goal: "W1", kind: "practice", mode: "acc", wOnline: WR_ONLINE_PAGE});

const $ = s => document.querySelector(s);

/* =========================================================
   3. 教學日期與前後測（A8，2026-10-25）
   不再用教學日期自動判斷「基線期／教學中／教學後／維持期」；前測、後測由老師作答前按的按鈕決定。
   教學日期只用來算圖的橫軸和「教學後天數」。
   ========================================================= */

/* 教學後天數：有結束日、而且今天在結束日當天或之後才算（結束當天＝第 0 天）；其他情況是空白 */
function daysAfterEnd(k, code){
  const t = teachFor(k, code);
  if(t.type !== "dates" || !t.end || today < parse(t.end)) return "";
  return Math.round((today - parse(t.end)) / DAY);
}
const selKids = () => [...state.kids].filter(kidBy);

/* 這次實際套用的條件 */
/* 不適合某些評量目標的提示（開發路線圖 A2，規格書「提示和題目的適配性」表裡的 ✗）：會直接給出答案，程式自動跳過。
   △（提示很強）的還是可以用，等維護者討論決定。之後新增評量目標時，在這裡加一列。 */
const unfitWhy = (goal, h) => (goalCaps(goal).hintUnfit || {})[h] || "";
const fitHints = (goal, list) => list.filter(h => !unfitWhy(goal, h));
function current(){
  const formal = state.kind === "formal", flu = state.mode === "flu";
  /* 前測、後測的條件完全一樣（A8 第 13 點）。A3-6（2026-10-25）：正式評量的所有模式、所有目標都完全不提示、不回饋對錯，
     答錯就記錯、進下一題（部件重組也一樣，沒有例外） */
  const noHelp = flu || formal;
  return {
    formal, flu, noHelp,
    choices: state.goal === "R6" || state.goal === "R8" ? "parts" : state.goal === "R5" ? "4" : formal || flu ? settings.choices : playNow() === "bingo" ? "bingo" : state.pChoices,   /* 聽音選部件的選項數由部件數決定 */
    hints: noHelp ? [] : fitHints(state.goal, HINT_ORDER.filter(h => state.pHints.has(h))),
    rule: noHelp ? null : state.pRule
  };
}
/* 某位學生這次的提示與答錯規則：進階設定的練習可以每人不同，其他情況大家都一樣 */
function kidCfg(c, code){
  const own = !c.noHelp && !c.formal && !isQuick() && state.kidHints[code];
  return own ? {hints: fitHints(state.goal, HINT_ORDER.filter(h => own.hints.has(h))), rule: own.rule} : {hints: c.hints, rule: c.rule};
}
function ruleFlow(rule, hints){
  if(!rule) return `<div class="flow"><span class="s">答錯就記錯，進入下一題</span></div>`;
  let h = 0;
  return `<div class="flow">${rule.map((r,i) => {
    let t = REACT[r];
    if(r === "next") t = hints[h] ? `出現提示：${hintName(hints[h++])}` : "（沒有更多提示）";
    return `${i?"<i>→</i>":""}<span class="s">錯 ${i+1} 次：${t}</span>`;
  }).join("")}</div>`;
}
