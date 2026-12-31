/* =========================================================
   識字評量：平板作答（tablet.js）（開發路線圖 F2；2026-10-23 先做練習，見 docs/design/records.md「平板作答回傳到 Google 表單」）
   1. 老師電腦：「⚙ 細部設定 → 練習與遊戲」貼上自己的 Google 表單網址；第 3 步作答方式選「平板掃 QR code」，
      按「產生 QR code」。QR code 是一個網址，#t= 後面帶著這次練習的設定（讀法見 data.js 的 TABLET）。
   2. 學生平板：用相機掃描打開網頁 → 點自己的名字（沒填名字的顯示代號）→ 作答 → 做完把這次的紀錄每 20 題一包，送到老師的 Google 表單。
      平板不讀、不改平板自己存的設定，作答紀錄也不存進平板（見 records.js）。
   3. 老師電腦：從 Google 試算表下載 Excel，在「作答紀錄」按「匯入檔案」（見 records.js 的匯入檔案、本檔的 tabletSheet）。
   學生名字放進 QR code，讓學生在平板上點自己的名字（2026-10-23 維護者要求：代號容易點錯）；平板一打開就把名字從網址列拿掉（見 data.js 的 TABLET）。
   送到表單的紀錄不放名字，匯入時用老師電腦的學生名單補上。還原後的紀錄格式和平常一樣（作答模式 answer＝qr）。
   打包方式（第 2 版，2026-10-24）：這次每一題都一樣的欄位（學生、課本、設定…）只在包頭 head 寫一次，
   每題只放不一樣的欄位；推算得出來的 kidName、bookName、crossed（＝wrongCount）不送。匯入時 {...head, ...每題} 再補回來。
   第 1 版（每題寫完整紀錄）不再讀（2026-10-24 維護者決定：當時還沒有人在用）。
   ========================================================= */

/* 一次送幾題：2026-10-23 實測一包約 1.6 萬字收得到、約 4 萬字整筆收不到。
   第 2 版打包後一題約 400 字，20 題約 8 千字，留一倍的空間 */
const TAB_CHUNK = 20, TAB_VERSION = 2;
/* 線上書寫（2026-12-21）：一題多了約 1 千字的筆跡（records.md「寫字紀錄」），照字數分包：一包最多 20 題、約 1 萬字以內
   （識字一題約 400 字，照舊 20 題一包；寫字一題約 1.2 千字，約 8 題一包，2026-12-21 測試 12 題整包 1.7 萬字、分成 8＋4 題），仍在 1.6 萬字收得到的範圍內 */
const TAB_CHARS = 10000;
const TAB_DROP = ["kidName", "bookName", "crossed"];   /* 推算得出來、不用送的欄位 */
/* 第 2 版打包：每一題都一樣的欄位放進 head，每題只留不一樣的 */
function tabletPackRecords(list){
  const slim = list.map(r => { const o = {...r}; TAB_DROP.forEach(k => delete o[k]); return o; });
  const head = {};
  for(const k of Object.keys(slim[0] || {})){
    const v = JSON.stringify(slim[0][k]);
    if(slim.every(r => k in r && JSON.stringify(r[k]) === v)) head[k] = slim[0][k];
  }
  return {head, rows:slim.map(r => { const o = {}; for(const k in r) if(!(k in head)) o[k] = r[k]; return o; })};
}
/* 匯入時還原成完整的紀錄 */
function tabletUnpack(head, row){
  const r = {...head, ...row};
  r.kidName = ""; r.crossed = r.wrongCount; r.bookName = r.book ? bookName(r.book) : "";
  return r;
}
/* 老師貼上的網址要有表單代碼（/forms/d/e/代碼）和題目編號（entry.數字）；「預先填寫表單 → 取得連結」的連結兩個都有 */
function parseFormUrl(s){
  const id = (s.match(/\/forms\/d\/e\/([\w-]+)/) || [])[1], entry = (s.match(/entry\.(\d+)/) || [])[1];
  return id && entry ? {id, entry} : null;
}
/* 送一包資料到表單。瀏覽器的安全規則讓網頁看不到 Google 的回答（mode:no-cors），
   所以只知道「有沒有送出去」（沒網路時會失敗），不知道 Google 有沒有收到 */
const postForm = (f, text) => fetch(`https://docs.google.com/forms/d/e/${f.id}/formResponse`,
  {method:"POST", mode:"no-cors", body:new URLSearchParams({[`entry.${f.entry}`]: text})});
/* 中文設定轉成網址可以放的文字（UTF-8 → base64，+/ 換成 -_） */
const b64url = s => { let bin = ""; new TextEncoder().encode(s).forEach(b => bin += String.fromCharCode(b));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };

/* =========================================================
   老師電腦：表單網址設定
   ========================================================= */
function renderTabForm(msg){
  const f = settings.tabletForm;
  $("#tabForm").value = f ? f.url : "";
  $("#tabFormTest").disabled = !f;
  $("#tabFormMsg").textContent = msg || (f ? "已設定。可以按「送一筆測試」，再到 Google 試算表看有沒有多一列。" : "還沒設定。");
}
/* 存表單網址；回傳 null＝成功，否則是錯誤說明（細部設定的欄位和第一次使用的教學共用） */
function saveFormUrl(v){
  v = v.trim();
  if(v){
    const f = parseFormUrl(v);
    if(!f) return "看不懂這個網址：要貼「預先填寫表單」的「取得連結」，網址裡要有 /forms/d/e/ 和 entry.數字。";
    settings.tabletForm = {...f, url:v};
  } else delete settings.tabletForm;
  saveSettings();
  return null;
}
$("#tabForm").onchange = e => { const err = saveFormUrl(e.target.value); renderTabForm(err); if(!err) render(); };
/* 送一筆測試（測試列 kind＝tablet-test，匯入時會自動略過）；細部設定的按鈕和教學視窗的按鈕共用 */
function sendFormTest(say){
  if(!settings.tabletForm) return;
  say("送出中…");
  postForm(settings.tabletForm, JSON.stringify({app:"literacy", kind:"tablet-test", savedAt:new Date().toISOString(), note:"測試，匯入時會略過"}))
    .then(() => say("已送出一筆測試。請到表單的「回覆」分頁看有沒有「1 則回應」，Google 試算表也會多一列（匯入時會自動略過這一列）。"),
          () => say("送不出去，請檢查網路。"));
}
$("#tabFormTest").onclick = () => sendFormTest(renderTabForm);
$("#guideOpen").onclick = () => tabletGuide(false);   /* 細部設定裡的「看圖解教學」：貼好只存起來，不接著產生 QR code */
renderTabForm();

/* 第一次用平板、還沒貼表單網址：按「產生 QR code」跳出大大的貼網址欄位和圖解步驟。
   貼對了先存起來、顯示「已存好」，老師可以在這裡按「送一筆測試」，再按「完成」（goQr 時接著產生 QR code） */
function tabletGuide(goQr = true){
  const inp = $("#guideForm"), msg = $("#guideMsg"), test = $("#guideTest"), done = $("#guideDone");
  const say = (text, warn) => { msg.textContent = text; msg.className = warn ? "note warn" : "note"; };
  const ready = ok => { test.disabled = done.disabled = !ok; };
  inp.value = settings.tabletForm ? settings.tabletForm.url : "";
  done.textContent = goQr ? "完成，產生 QR code" : "完成";
  if(settings.tabletForm){ say("已存好。可以按「送一筆測試」確認接好了，再按「完成」。"); ready(true); }
  else { say(goQr ? "把複製好的連結貼在上面的欄位。" : "把複製好的連結貼在上面的欄位，會自動存起來。"); ready(false); }
  const check = () => {
    const v = inp.value.trim(); if(!v){ ready(false); return; }
    const err = saveFormUrl(v);
    if(err){ say(err, true); ready(false); return; }
    renderTabForm(); render(); ready(true);
    say("✔ 已存好。可以按「送一筆測試」確認接好了，再按「完成」。");
  };
  inp.oninput = inp.onchange = check;
  test.onclick = () => sendFormTest(say);
  done.onclick = () => { closeSheets(); if(goQr) tabletQr(); };
  openSheet("#guideSheet"); inp.focus();
}

/* =========================================================
   老師電腦：產生 QR code
   只帶這次練習用得到的資料：設定、選的學生（代號、名字、年級）、這幾課的教學日期與字組、第 2～4 步的選擇
   ========================================================= */
/* QR code 網址要短才好掃（2026-12-29 維護者回報：回家學習單的 QR code 平板有時掃不到；原本約 990 字、105×105 格）：
   設定只帶和預設值（data.js 的 SETTINGS_DEFAULT）不一樣的，空的欄位（""、{}）不帶。平板讀的時候缺的設定用預設值、缺的欄位當成空的，
   所以舊的 QR code（全部都帶）照樣讀得懂，已經印出去的學習單不用重印 */
const isEmpty = v => v === "" || v == null || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);
const dropEmpty = o => Object.fromEntries(Object.entries(o).filter(([, v]) => !isEmpty(v)));
const sameDefault = (k, v) => k in SETTINGS_DEFAULT && JSON.stringify(SETTINGS_DEFAULT[k]) === JSON.stringify(v);
const wrPack = w => JSON.stringify({...w, hints:[...w.hints]});
function tabletPack(codes = selKids(), home = false){
  const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  return {
    v:1, f:settings.tabletForm.id, e:settings.tabletForm.entry, ...(home ? {h:1} : {}),   /* h＝回家學習單（homesheet.js）：紀錄標成回家（place），不算進統計 */
    d:dropEmpty({
      [KEYS.ui]: ui === "quick" ? "" : ui,   /* 平板沒帶時當成快速開始（setup.js 的 load 預設值） */   /* 快速開始或進階設定（快速開始不用每位學生不同的提示，見 data.js 的 kidCfg） */
      /* 正式評量的條件、設定畫面大小、表單網址平板用不到 */
      /* 練習：正式評量的條件用不到、不帶；正式評量：要帶選項數、主題、遊戲、計時（A3-18），平板才和老師電腦同一個條件 */
      [KEYS.settings]: Object.fromEntries(Object.entries(settings).filter(([k, v]) => !/^(uiScale$|tabletForm$)/.test(k) && (state.kind === "formal" || !/^(formal|clockFormal$)/.test(k)) && !sameDefault(k, v))),
      [KEYS.kids]: codes.map(c => { const k = kidBy(c), p = planOf(k);
        return {code:k.code, name:k.name || "", grade:k.grade, sy:k.sy, ...(p.adjust ? {plans:{[PLAN_KEY]:{adjust:true, level:p.level}}} : {})}; }),   /* 回家學習單：一個 QR code 只放這一位學生，平板上顯示他的名字（2026-12-08 維護者決定，不顯示代號） */
      [KEYS.teach]: pick(teach, state.lessons),
      [KEYS.wordsets]: pick(wordSets, state.lessons)
    }),
    st:dropEmpty({
      kind:state.kind, prepost:state.prepost || "", goal:state.goal, mode:state.mode, limit:state.limit, lessons:state.lessons,
      pChoices:state.pChoices, pHints:[...state.pHints], pRule:state.pRule, qCount:state.qCount, qMethod:state.qMethod,
      themePick:state.themePick,
      /* 線上書寫（寫字第 3 版練習版，2026-12-21）：第 4 步的書寫設定（練習方式、提示、寫錯了、寬鬆度） */
      /* 全部都是預設值時只帶 1（寫字的回家學習單，2026-12-31），網址短、比較好掃 */
      ...(isWrOnline() ? {wo:wrPack(state.wr) === wrPack(wrDefault()) ? 1 : {...state.wr, hints:[...state.wr.hints]}} : {}),
      ow:home ? {} : Object.fromEntries(codes.map(c => [c, ownPack(c)])),   /* 每位學生已收集哪幾張（平板的貼紙簿用） */
      av:Object.fromEntries(codes.map(c => [c, Rewards.get(c).avatar || {}]).filter(([, a]) => a.type === "animal").map(([c, a]) => [c, a.id])),   /* 老師電腦選的動物頭像（2026-12-09 維護者要求：手機、平板上和電腦一樣）；照片太大不帶，平板顯示預設動物 */
      kidHints:isQuick() || home ? {} : Object.fromEntries(codes.filter(c => state.kidHints[c]).map(c => [c, {hints:[...state.kidHints[c].hints], rule:state.kidHints[c].rule}]))
    })
  };
}
/* 已收集哪幾張，壓成短短的字放進 QR code（2026-10-24 維護者決定，平板的貼紙簿用）：
   每個主題一段，用二進位記「第幾張有沒有」（只記有沒有、不記幾張），轉成 36 進位，主題之間用「.」隔開，一位學生約 12 個字。
   這是同一天的快照，用「第幾張」的順序記（不是代號），老師電腦和平板開的是同一版網頁，順序一樣 */
function ownPack(code){
  return Themes.ids.map(t => Rewards.owned(code, t).reduce((m, i) => m | (1 << i), 0).toString(36)).join(".");
}
function ownUnpack(s){
  const out = {};
  String(s || "").split(".").forEach((x, j) => { const t = Themes.ids[j], m = parseInt(x, 36) || 0; if(!t) return;
    Themes.THEMES[t].stickers.forEach((st, i) => { if(m & (1 << i)) (out[t] ||= []).push(st[2]); }); });
  return out;
}
let qrLoading = null;
function loadQr(){
  if(window.qrcode) return Promise.resolve();
  return qrLoading = qrLoading || new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = SHARED_BASE + "vendor/qrcode-generator-1.4.4.js";
    s.onload = () => res();
    s.onerror = () => { qrLoading = null; s.remove(); rej(new Error("QR code 元件載入失敗")); };
    document.head.appendChild(s);
  });
}
async function tabletQr(){
  if(state.kind === "formal") wsStart(state.lessons, "formal");   /* 正式評量用到的字組先鎖定，再打包進 QR code（和電腦上開始評量一樣） */
  const url = location.href.split("#")[0] + "#t=" + b64url(JSON.stringify(tabletPack()));
  const q = quizPlan(), g = GOALS.find(x => x.id === state.goal);
  $("#qrInfo").innerHTML = `${state.kind === "formal" ? "正式評量" + (state.prepost ? "（" + state.prepost + "）" : "") : "練習"}・${g.name}・${esc(lessonsText())}・${state.mode === "flu" ? "流暢性" : `每人 ${q.count} 題`}<br>學生：${esc(selKids().join("、"))}`;
  $("#qrMsg").textContent = location.protocol === "file:" ? "注意：這個網頁是從電腦裡的檔案打開的，平板打不開。請用網站網址打開識字評量，再產生 QR code。"
    : state.kind === "formal" ? "提醒：同一位學生的前測和後測請用同一種裝置（都用平板，或都用大螢幕），結果才好比較。" : "";
  $("#qrBox").innerHTML = `<p class="note">產生中…</p>`;
  openSheet("#qrSheet");
  try {
    await loadQr();
    const qr = qrcode(0, "L"); qr.addData(url); qr.make();
    $("#qrBox").innerHTML = qr.createSvgTag({cellSize:4, margin:4, scalable:true, alt:"平板作答的 QR code"});
  } catch(e){
    $("#qrBox").innerHTML = `<p class="warn">${/overflow/.test(e && e.message || e) ? "這次選的學生或設定太多，QR code 放不下。請少選幾位學生，分成幾個 QR code。" : "QR code 產生失敗，請重新整理網頁再試；也可以按「複製連結」，用其他方式傳給學生。"}</p>`;
  }
  $("#qrCopy").onclick = () => navigator.clipboard.writeText(url).then(() => $("#qrMsg").textContent = "已複製連結。連結裡有學生名字，只傳給學生，不要貼到公開的地方。",
    () => $("#qrMsg").textContent = "這個瀏覽器不允許複製，請改用 QR code。");
}

/* =========================================================
   學生平板：讀取條（先下載這次要用的字型）→ 點自己的名字 → 再按「是我，開始！」確認 → 作答 → 送出
   ========================================================= */
const TABLET_FORM = TABLET && !TABLET.bad ? {id:TABLET.f, entry:TABLET.e} : null;
/* 同一個分頁再掃一次 QR code（或打開另一個 QR 網址）：網址只有 # 後面不同，瀏覽器不會重新載入，
   要自己重新載入，才會回到讀取畫面和選名字（data.js 只在打開網頁時讀網址） */
addEventListener("hashchange", () => { if(/^#t=/.test(location.hash)) location.reload(); });
if(TABLET && TABLET.st) Rewards.useAvatars(TABLET.st.av);
const TAB_MIN_LOAD = 1000;   /* 等待畫面最少顯示幾毫秒 */
function tabletStart(){
  showScreen("#tabPick");
  document.documentElement.classList.remove("tabpre");   /* 換成程式控制的畫面（index.html 開頭的等待畫面） */
  const s = TABLET.st;
  if(TABLET.bad || TABLET.v !== 1 || !s || !TABLET_FORM){ $("#tpLoad").hidden = true; $("#tabPick").classList.remove("loading");
    /* 網址列只剩 #t（設定只存在原來那個分頁，見 data.js 的 TABLET）：多半是從別的瀏覽器複製網址貼過來的 */
    $("#tpMsg").textContent = TABLET.copied ? "這個網址少了練習的設定（從網址列複製的網址不能用）。請直接用這個瀏覽器掃描 QR code，或在原來的頁面按「複製完整網址」再貼過來。"
      : "讀不到這次練習的設定，請重新掃描 QR code；還是不行，請老師重新產生一次。"; return; }
  /* 用不到的課（例如老師的網頁比較新）：請平板重新整理 */
  /* 課本檔沒載入（2026-12-09 維護者用手機 Chrome 掃部件拼圖遇到，原因還沒查到）：先補下載那幾本再試一次；
     還是找不到，訊息寫出是哪幾課，並給「重新整理」按鈕（網址加 ?r= 讓瀏覽器重新下載網頁，不用舊的暫存） */
  const miss = s.lessons.filter(k => !lessonChars(k).length);
  if(s.lessons.length && miss.length && !tabletStart.retried){
    tabletStart.retried = true;
    const v = ($('script[src*="lessons.js"]').src.match(/\?v=[^#]*/) || [""])[0];
    const books = [...new Set(miss.map(k => splitKey(k)[0]))].filter(b => BOOK_FILES.includes(b) && !BOOKS[b]);
    Promise.all(books.map(b => new Promise(ok => { const el = document.createElement("script"); el.src = `../../shared/lessons-${b}.js${v}`; el.onload = el.onerror = ok; document.head.appendChild(el); })))
      .then(() => { books.forEach(b => { if(BOOKS[b] && !BOOK_ORDER.includes(b)) BOOK_ORDER.push(b); }); tabletStart(); });
    return;
  }
  if(!s.lessons.length || miss.length){ $("#tpLoad").hidden = true; $("#tabPick").classList.remove("loading");
    $("#tpMsg").innerHTML = `這個 QR code 的課本這台平板找不到${miss.length ? `（${esc(miss.join("、"))}）` : ""}，請按「重新整理」，或請老師重新產生。<br><button class="go" id="tpReload">重新整理</button>`;
    $("#tpReload").onclick = () => location.replace(location.pathname + "?r=" + Date.now() + location.hash); return; }
  Object.assign(state, {kind:s.kind === "formal" ? "formal" : "practice", prepost:s.kind === "formal" ? (s.prepost || "") : "", answer:"qr", goal:s.goal, mode:s.mode, limit:s.limit, lessons:s.lessons,
    pChoices:s.pChoices, pHints:new Set(s.pHints), pRule:s.pRule, qCount:s.qCount, qMethod:s.qMethod,
    themePick:s.themePick || "none",
    wOnline:!!s.wo, ...(s.wo ? {wr:{...state.wr, ...s.wo, hints:new Set(s.wo === 1 ? state.wr.hints : s.wo.hints || [])}} : {}),
    kidHints:Object.fromEntries(Object.entries(s.kidHints || {}).map(([c, v]) => [c, {hints:new Set(v.hints), rule:v.rule}]))});
  const g = GOALS.find(x => x.id === state.goal);
  $("#tpInfo").textContent = `今天${state.kind === "formal" ? "評量" : "練習"}：${lessonsText()}（${g.name}）`;
  /* 結果畫面只留「再玩一次」（2026-10-23 維護者決定，不用換人）：沒有「回到設定」，平板上也不匯出 Excel */
  $("#rHome").hidden = true; $("#rExport").hidden = true;
  tabletKids();
  /* 讀取條：先下載這次要用的字型（play.js 的 sessionText、loadFonts，最多等 10 秒），下載完才出現名字 */
  const faces = fontsToLoad(isWrOnline() ? wrFontText() : sessionText(state.lessons, !!settings.practiceBpmf));   /* 線上書寫的字型照寫字的題目算（writing.js） */
  /* 等待畫面至少顯示 1 秒（2026-10-24 維護者決定：字型下載過的平板會直接跳過，學生每次看到的流程不一樣）；
     讀取條先跑滿，再出現名字。從網頁打開算起（index.html 開頭的等待畫面那時就出現了） */
  const ready = () => { setBar("#tpBar", 1, 1);
    setTimeout(() => { $("#tpLoad").hidden = true; $("#tabPick").classList.remove("loading"); tpList(); }, Math.max(300, TAB_MIN_LOAD - performance.now())); };
  /* 聽音補部件：教育部筆畫（壓縮後約 1.8 MB）和字型一起下載，最多等 10 秒，學生點名字前就準備好（共用的 Strokes.load） */
  /* 線上書寫：書寫判斷的程式、教育部筆畫、書寫軌跡也在這裡先下載（play.js 的 wrLoad；載不到開始時會再試一次） */
  const strokes = isWrOnline() ? wrLoad().catch(() => null) : wantStrokes() ? Strokes.load(10000) : null;
  if(!faces.length && !strokes) return ready();
  $("#tpPic").innerHTML = loadPic(state.themePick);   /* 讀取中（#tabPick 一開始就有 loading）：只看得到圖片和讀取條 */
  Promise.all([faces.length ? loadFonts(faces, (n, all) => setBar("#tpBar", n, all)) : true, strokes]).then(ready);
}
/* 顯示名字清單（收起確認畫面） */
function tpList(){ if($("#tpLoad").hidden){ $("#tpList").hidden = false; $("#tpConfirm").hidden = true; $("#tabPick").classList.remove("confirming"); } }
/* 平板沒有中文語音時，題目和喇叭都不會唸：點名字的畫面和結果畫面提醒怎麼裝
   （Android 的語音清單要過一下子才會出來，所以等 voiceschanged 或 2 秒後再判斷） */
const VOICE_HELP = "這台平板找不到中文語音，題目和喇叭不會唸出來（作答還是可以進行）。"
  + "Android：設定 → 一般管理 → 語言 → 文字轉換語音輸出，偏好的引擎選「Google 語音服務」，語言選「中文（台灣）」並下載語音資料；"
  + "iPad：設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（台灣）。設定好後重新整理這一頁。";
/* 三星網際網路瀏覽器：一律提醒改用 Chrome（play.js 的 SAMSUNG_BROWSER）；語音清單還是空的（iPhone 一開始常這樣）先不提醒，等清單出來再判斷（2026-12-09） */
const VOICE_HELP_SAMSUNG = "三星瀏覽器常常唸不出題目。請改用 Chrome 打開：按下面的「複製完整網址」，再貼到 Chrome 的網址列（從網址列複製的網址不能用）；或用 Chrome、手機相機再掃一次 QR code。";
function tabletVoice(){
  if(!TABLET) return;
  const none = !("speechSynthesis" in window), bad = none || SAMSUNG_BROWSER || (vlist().length > 0 && !hasZhVoice());
  for(const id of ["#tpVoice", "#rVoice"]){ $(id).textContent = SAMSUNG_BROWSER && !none ? VOICE_HELP_SAMSUNG : VOICE_HELP; $(id).hidden = !bad; }
  $("#tpCopy").hidden = !bad || !TABLET_URL;   /* 沒有聲音時，給「複製完整網址」換到 Chrome 開 */
}
if(TABLET){ setTimeout(tabletVoice, 2000); setTimeout(tabletVoice, 5000);
  if("speechSynthesis" in window && speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", () => setTimeout(tabletVoice, 0)); }
/* 換到別的瀏覽器（例如三星網際網路沒有聲音、改用 Chrome）：網址列只剩 #t，複製了也沒用，
   所以給一個按鈕複製帶著設定的完整網址（2026-12-09 維護者要求）。複製不了時把網址顯示出來讓人自己選取 */
const TABLET_URL = TABLET && !TABLET.bad && TABLET.raw ? location.href.split("#")[0] + "#t=" + TABLET.raw : "";
if(TABLET_URL) $("#tpCopy").onclick = async () => {
  let ok = false;
  try { await navigator.clipboard.writeText(TABLET_URL); ok = true; } catch(e){}
  $("#tpCopyMsg").hidden = false;
  $("#tpCopyMsg").innerHTML = ok ? "已複製，打開 Chrome，在網址列貼上就可以了。" : `複製不了，請長按下面的網址選取、複製：<br><textarea readonly rows="3" style="width:100%">${esc(TABLET_URL)}</textarea>`;
};
function tabletKids(){
  if(!TABLET || TABLET.bad || !TABLET.st) return;
  /* 顯示名字（沒填名字顯示代號）；同名的學生加上代號才分得出來 */
  const same = k => k.name && kids.filter(x => x.name === k.name).length > 1;
  $("#tpList").innerHTML = kids.map(k => `<button class="chip kidchip" data-k="${esc(k.code)}">${Rewards.avatarHtml(k.code)}${esc(same(k) ? kidLabel(k) : kidShow(k))}</button>`).join("");
  /* 防點錯（2026-10-23 維護者要求）：點了名字先出現大頭像和「是你嗎？」，再按「是我，開始！」才開始。
     只有一位學生也要點：手機、平板的瀏覽器要「使用者剛點過」才肯唸題目 */
  $("#tpList").querySelectorAll("button").forEach(b => b.onclick = () => {
    const k = kidBy(b.dataset.k);
    $("#tpMe").innerHTML = `${Rewards.avatarHtml(k.code)}<span>${esc(b.lastChild.textContent)}</span>`;
    $("#tpList").hidden = true; $("#tpConfirm").hidden = false; $("#tabPick").classList.add("confirming");   /* 「是你嗎？」那頁收起上方標題，一屏放得下（見 index.html 的 .confirming） */
    /* 這一頁也是遊戲開始畫面：這次的主題圖和一句話；按「是我，開始！」直接出第一題、馬上唸（play.js 的 sceneStart） */
    const t = Themes.THEMES[state.themePick], card = playNow() === "game" && gameCard(state.themePick);
    $("#tpGame").innerHTML = t ? `<div class="loadpic" aria-hidden="true">${loadPic(state.themePick)}</div><span>${esc(card ? `${t.name}・${card.act}：${t.line}` : `做完可以抽一張${t.name}的貼紙！`)}</span>` : "";
    $("#tpYes").onclick = () => { state.kids = new Set([k.code]); chooseTheme(); };
    $("#tpYes").focus();
  });
}
$("#tpNo").onclick = () => tpList();
/* 做完（finish）時呼叫：這次的紀錄每 20 題（線上書寫照字數，約 8 題）一包送出（第 2 版打包）；送不出去可以再送，或下載紀錄檔交給老師（同樣用「匯入檔案」） */
function tabletSend(g){
  /* 送出去的紀錄不放名字（表單、試算表、下載的紀錄檔都只有代號） */
  const list = records.filter(r => r.session === g.session).map(({id, dirty, ...r}) => ({...r, kidName:""})), box = $("#rSend");
  if(!list.length){ box.hidden = true; return; }
  const {head, rows} = tabletPackRecords(list), parts = [];
  let size = 0;
  for(const r of rows){ const n = JSON.stringify(r).length, last = parts[parts.length - 1];
    if(!last || last.length >= TAB_CHUNK || size + n > TAB_CHARS){ parts.push([r]); size = n; } else { last.push(r); size += n; } }
  const texts = parts.map((recs, i) => JSON.stringify({app:"literacy", kind:"tablet", version:TAB_VERSION, session:g.session,
    part:i + 1, parts:parts.length, savedAt:new Date().toISOString(), head, records:recs}));
  const go = async () => {
    box.hidden = false; box.innerHTML = `<p class="note" style="margin:0">正在把紀錄送給老師…</p>`;
    try {
      for(const t of texts) await postForm(TABLET_FORM, t);
      box.innerHTML = `<p class="hint" style="margin:0">✅ 已經把這次的 ${list.length} 題紀錄送給老師了</p>`;
    } catch(e){
      box.innerHTML = `<p class="warn" style="margin:0">⚠ 紀錄送不出去，可能沒有連上網路。連上網路後按「再送一次」；還是不行，就下載紀錄檔交給老師。</p>
        <div class="row"><button class="save" id="rResend">再送一次</button><button class="ghost" id="rSave">下載紀錄檔</button></div>`;
      $("#rResend").onclick = go;
      $("#rSave").onclick = () => downloadJson({app:"literacy", kind:"tablet", version:1, savedAt:new Date().toISOString(), sessions:1, missing:0, records:list},
        `識字評量_平板_${list[0].kid}_${fileDate(g.session)}.json`, "#rMsg");
    }
  };
  go();
}

/* =========================================================
   老師電腦：讀 Google 試算表下載的 Excel（或 CSV），由 records.js 的「匯入檔案」呼叫
   每一格是一包（kind＝tablet）；同一次練習（session）分成好幾包，拼回來後檢查有沒有缺包。
   回傳和平台資料檔一樣的樣子：{app, kind:"tablet", sheet 從試算表來的, sessions 幾次練習, missing 幾次缺資料, records}；找不到就回傳 null
   ========================================================= */
async function tabletSheet(f){
  await loadXlsx();
  const wb = /\.csv$/i.test(f.name) ? XLSX.read(await f.text(), {type:"string"}) : XLSX.read(await f.arrayBuffer());
  const got = new Map(), all = new Map();
  for(const name of wb.SheetNames) for(const row of XLSX.utils.sheet_to_json(wb.Sheets[name], {header:1, raw:true})) for(const v of row){
    if(typeof v !== "string" || !v.trim().startsWith("{")) continue;
    let d; try { d = JSON.parse(v); } catch(e){ continue; }
    if(!d || d.app !== "literacy" || d.kind !== "tablet" || d.version !== TAB_VERSION || !d.head || !Array.isArray(d.records)) continue;
    const s = got.get(d.session) || {parts:d.parts || 1, have:new Set()};
    s.have.add(d.part || 1); got.set(d.session, s);
    for(const row of d.records){ const r = tabletUnpack(d.head, row); all.set(recKey(r), r); }   /* 同一包送了兩次（再送一次）只算一次 */
  }
  if(!got.size) return null;
  return {app:"literacy", kind:"tablet", sheet:true, sessions:got.size, missing:[...got.values()].filter(s => s.have.size < s.parts).length, records:[...all.values()]};
}
