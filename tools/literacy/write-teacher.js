/* =========================================================
   老師專區「寫字」分頁（寫字第 3 版練習版第 3 步，2026-12-23；規劃見 docs/plans/writing-v3.md 第 8 節，維護者選 9-1～9-4）
   app.js 的 loadTeacher 在 teacher.js 之後下載本檔；teacher.js 的 renderTeacher 在 T.tab === "write" 時呼叫 renderWriteTab。
   只讀線上書寫的紀錄（layout "pad"），不寫回；識字的分頁照舊用 okRec 排除寫字紀錄。中途結束、回家作業、封存的學生不算（同識字）。
   一位學生（9-4）：總體紀錄、寫對率的變化（照模式分開，只算寫完再檢查的題）、錯誤類型和常沒寫對的部件、常寫錯的字（點字看每次的筆跡）。
   全部學生合計（9-4）：一致率（全部、分模式、分寬鬆度、分書寫工具），和用存下的筆跡重算寬、中、嚴的一致率。
   寫對＝有老師判斷（wTeacher）用老師的，沒有用程式的（wOk）；兩個都空白（程式不能判斷、老師還沒看）不算。
   ========================================================= */
const WT_MODES = [["dict", "默寫"], ["W5", "描寫"], ["W6", "抄寫"], ["W7", "遮擋書寫（CCC）"]];   /* 四種模式（plans/writing-modes.md）；W1～W4 都是默寫 */
const WT_MIN = 30;   /* 一致率少於 30 題淡色、標「僅供參考」（做的時候定，2026-12-23） */
const WT_TOLS = ["loose", "mid", "strict"];
const WT_ERRS = ["少寫一筆", "多寫一筆", "筆形不對", "順序不對", "方向相反", "位置偏移", "沒寫"];   /* handwriting.js 的錯誤類型（1-2） */
const wtMode = r => ["W5", "W6", "W7"].includes(r.goal) ? r.goal : "dict";
const wtModeName = m => (WT_MODES.find(x => x[0] === m) || ["", m])[1];
const wtBool = v => v === true || v === false;
const wtFree = r => r.wMode === "free";   /* 寫完再檢查；一筆一筆檢查（trace、order）每一筆都有提示，不算寫對率和一致率 */
const wtOk = r => wtBool(r.wTeacher) ? r.wTeacher : wtBool(r.wOk) ? r.wOk : null;
/* 一筆一筆檢查的題：每一筆都一次就寫對（firstCorrect）算寫對；常寫錯的字用 */
const wtOkAny = r => wtFree(r) ? wtOk(r) : wtBool(r.firstCorrect) ? r.firstCorrect : null;
function wtAll(){ const hid = archivedCodes(); return records.filter(r => r.layout === "pad" && !r.quit && !isHome(r) && !hid.has(r.kid)); }

/* 用存下的筆跡重算（9-3）：要 shared/handwriting.js 和教育部筆畫、軌跡，打開分頁時才下載（play.js 的 wrScript），算過的記起來 */
let wtLoading = null, wtTried = false;   /* 下載過一次（不管成功與否）就不再自動重試，避免載不到時一直重畫 */
const wtReady = () => typeof Handwriting !== "undefined" && Strokes.trackReady();
const wtLoad = () => wtLoading = wtLoading || Promise.all([
  typeof Handwriting === "undefined" ? wrScript("../../shared/handwriting.js") : null, Strokes.load(15000), Strokes.loadTrack(15000)
]).catch(() => null).then(() => { wtTried = true; if(T.tab === "write") renderTeacher(); });
const wtInk = s => (s || "").split(";").filter(Boolean).map(st => { const n = st.split(" ").map(Number), pts = []; for(let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); return pts; });
const wtCache = new Map();
function wtRescore(r, tol){
  const k = `${r.id ?? r.at}|${r.kid}|${r.char}|${tol}`;
  if(!wtCache.has(k)){ const s = Handwriting.score(r.char, wtInk(r.wInk), tol); wtCache.set(k, s ? s.correct : null); }
  return wtCache.get(k);
}

const wtTile = (label, value, sub) => `<div class="tstat"><span>${esc(label)}</span><b>${esc(value)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
const wtSec = (title, body) => `<section class="ssec"><h3 class="ttitle">${title}</h3>${body}</section>`;
const wtNote = t => `<p class="note">${t}</p>`;
const wtPct = (a, b) => b ? `${pct(a, b)}%` : "—";

function wtSummary(rs){
  const sess = sessionsOf(rs), days = new Set(rs.map(dayOf)).size;
  const modes = WT_MODES.filter(([m]) => rs.some(r => wtMode(r) === m)).map(([m, name]) => {
    const all = rs.filter(r => wtMode(r) === m), free = all.filter(wtFree), known = free.filter(r => wtOk(r) !== null);
    if(!free.length) return wtTile(`${name}寫對率`, "—", `${all.length} 題都是一筆一筆檢查`);
    return wtTile(`${name}寫對率`, wtPct(known.filter(wtOk).length, known.length), `寫完再檢查 ${known.length} 題・老師判斷 ${free.filter(r => wtBool(r.wTeacher)).length} 題`);
  });
  return `<div class="tstats">${wtTile("做過", `${sess.length} 次`, `${days} 天・${rs.length} 題`)}${modes.join("")}</div>`
    + wtNote("寫對率＝第一次按「寫好了」就寫對的比例。老師有改判的照老師的，沒有的照程式的。「一筆一筆檢查」每一筆都有提示，所以不算。");
}

function wtTrend(rs){
  const have = WT_MODES.filter(([m]) => rs.some(r => wtMode(r) === m));
  const mode = have.some(([m]) => m === T.wmode) ? T.wmode : have[0][0];
  const list = rs.filter(r => wtMode(r) === mode && wtFree(r) && wtOk(r) !== null).map(r => ({...r, firstCorrect: wtOk(r)}));
  const chips = have.length > 1 ? `<div class="trow"><span class="tl">看哪個模式</span>${chipRow(have, mode, "twmode")}</div>` : "";
  if(!list.length) return chips + wtNote(`「${esc(wtModeName(mode))}」還沒有寫完再檢查、有判斷結果的題（一筆一筆檢查的題不算）。`);
  return chips + granRow() + `<div class="tchart">${dailyChart(list, "acc", T.gran)}</div>`
    + wtNote(`每個點是那段時間「${esc(wtModeName(mode))}」的寫對率，共 ${list.length} 題。描寫、抄寫看得到字，比默寫容易，所以分開看，不要互相比。`);
}

function wtErrors(rs){
  const free = rs.filter(r => wtFree(r) && wtOk(r) === false), step = rs.filter(r => !wtFree(r) && r.wErr);
  if(!free.length && !step.length) return wtNote("還沒有沒寫對的題。");
  const has = (r, t) => (r.wErr || "").split(" ").includes(t), noType = free.filter(r => !r.wErr).length;
  const rows = WT_ERRS.map(t => [t, free.filter(r => has(r, t)).length, step.filter(r => has(r, t)).length]).filter(x => x[1] || x[2]);
  const table = `<div class="tscroll"><table class="rec"><thead><tr><th>錯誤類型</th><th>整個字寫完才檢查（沒寫對 ${free.length} 題）</th><th>一筆一筆檢查</th></tr></thead><tbody>
    ${rows.map(([t, a, b]) => `<tr><td>${esc(t)}</td><td>${a ? `${a} 題（${wtPct(a, free.length)}）` : "—"}</td><td>${b ? `${b} 題` : "—"}</td></tr>`).join("")}
    ${noType ? `<tr><td>老師判斷沒寫對（程式沒找到錯）</td><td>${noType} 題（${wtPct(noType, free.length)}）</td><td>—</td></tr>` : ""}</tbody></table></div>`;
  const parts = new Map(); free.forEach(r => (r.wBadParts || "").split(" ").filter(Boolean).forEach(p => parts.set(p, (parts.get(p) || 0) + 1)));
  const top = [...parts].sort((a, b) => b[1] - a[1]).slice(0, SIMPLE_CHIPS);
  return table + wtNote("同一題可能有好幾種錯。錯誤類型是程式找出來的，僅供參考。")
    + `<h4 class="wtsub">常沒寫對的部件</h4>` + (top.length
      ? `<div class="schips">${top.map(([p, n]) => `<div class="schip"><b class="wtpart">${esc(p)}</b><span>${n} 次</span></div>`).join("")}</div>`
        + wtNote("沒寫對的字裡，程式找到最常出錯的部件。")
      : wtNote("還沒有找到沒寫對的部件（有些字沒有部件資料）。"));
}

function wtChars(rs){
  const list = [...groupBy(rs.filter(r => wtOkAny(r) !== null), r => r.char)].map(([c, l]) => ({c, n: l.length, w: l.filter(r => !wtOkAny(r)).length}))
    .filter(x => x.w >= 1).sort((a, b) => b.w - a.w || a.n - b.n).slice(0, SIMPLE_CHIPS);
  if(!list.length) return wtNote("還沒有寫錯的字。");
  return `<div class="schips">${list.map(x => `<div class="schip"><button class="charlink" data-twchar="${esc(x.c)}" title="看「${esc(x.c)}」每次寫的筆跡">${esc(x.c)}</button><span>沒寫對 ${x.w} 次<br>寫對率 ${wtPct(x.n - x.w, x.n)}</span></div>`).join("")}</div>`
    + wtNote("四種寫法一起算。點字可以看這個字每次寫的樣子。")
    + (T.wchar ? wtCharInk(rs, T.wchar) : "");
}
/* 點一個字：這個字每次寫的筆跡（黑色），底下淡灰色是標準字（畫法同作答紀錄的「看筆跡、改判」，records.js 的 inkPolys） */
function wtCharInk(rs, c){
  const list = rs.filter(r => r.char === c).sort((a, b) => a.at < b.at ? -1 : 1);
  if(!list.length) return "";
  const std = (Strokes.ready() && Strokes.each(c)) || null;
  const judge = r => !wtFree(r) ? `一筆一筆檢查・一次就寫對的筆 ${r.wTotal ?? "—"}%`
    : wtOk(r) === true ? `✔ 寫對${wtBool(r.wTeacher) ? "（老師）" : ""}` : wtOk(r) === false ? `✘ 沒寫對${wtBool(r.wTeacher) ? "（老師）" : r.wErr ? `（${esc(r.wErr.split(" ").join("、"))}）` : ""}` : "— 還沒有判斷";
  return `<div class="wrdet"><h3>「${esc(c)}」每次寫的筆跡（${list.length} 次） <button class="linkbtn" id="wtCharClose">收起來</button></h3>
    <div class="wrdgrid">${list.map(r => `<figure class="wrdi"><svg viewBox="0 0 512 512" role="img" aria-label="${esc(c)}的筆跡">${std ? std.map(d => `<path d="${d}"/>`).join("") : `<text x="256" y="430" text-anchor="middle">${esc(c)}</text>`}<g>${inkPolys(r.wInk)}</g></svg>
      <figcaption>${esc(new Date(r.at).toLocaleString("zh-TW", {hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"}))}・${esc(wtModeName(wtMode(r)))}<br>${judge(r)}</figcaption></figure>`).join("")}</div></div>`;
}

/* 一致率（9-2、9-3；全部學生合計）：老師判斷和程式判斷一樣的比例，只算兩個都有值、寫完再檢查的題 */
function wtAgree(all){
  const rs = all.filter(r => wtFree(r) && wtBool(r.wOk) && wtBool(r.wTeacher));
  if(!rs.length) return wtNote("還沒有老師判斷過的題。到「作答紀錄」點一次寫字評量的「看筆跡、改判」：不同意的題按「寫對」或「沒寫對」，看完按「其他題都和程式一樣」，這裡就會算一致率。");
  const row = (label, l) => { const n = l.length, same = l.filter(r => r.wOk === r.wTeacher).length;
    return `<tr${n < WT_MIN ? ` class="wtfaint"` : ""}><td>${esc(label)}</td><td>${n}</td><td><b>${wtPct(same, n)}</b>${n < WT_MIN ? "（僅供參考）" : ""}</td><td>${l.filter(r => r.wOk && !r.wTeacher).length}</td><td>${l.filter(r => !r.wOk && r.wTeacher).length}</td></tr>`; };
  const group = (title, keyOf, order) => { const g = groupBy(rs, keyOf), keys = [...g.keys()].sort((a, b) => order(a) - order(b));
    return `<tr class="wtgrp"><th colspan="5">${title}</th></tr>` + keys.map(k => row(k, g.get(k))).join(""); };
  const toolName = r => r.wTool ? r.wTool.split(",").map(t => WR_TOOL_X[t] || t).join("、") : "沒有記錄";
  const modeOrder = n => WT_MODES.findIndex(x => x[1] === n), tolOrder = n => ["寬", "中", "嚴"].indexOf(n);
  const table = `<div class="tscroll"><table class="rec wtagree"><thead><tr><th></th><th>題數</th><th>一致率</th><th>程式寫對、老師沒寫對（程式太鬆）</th><th>程式沒寫對、老師寫對（程式太嚴）</th></tr></thead><tbody>
    ${row("全部", rs)}${group("分模式", r => wtModeName(wtMode(r)), modeOrder)}${group("分寬鬆度（當時用的；描寫自動嚴一級）", r => WR_TOL_X[r.wTol] || "沒有記錄", tolOrder)}${group("分書寫工具", toolName, () => 0)}</tbody></table></div>`;
  return table + wtNote(`一致率＝程式和老師判斷一樣的比例。少於 ${WT_MIN} 題的用淡色，僅供參考。一致率要到九成以上，才會考慮開放正式評量。`)
    + `<h4 class="wtsub">用存下的筆跡重算：換成寬、中、嚴，哪一種最接近老師</h4>` + wtRe(rs);
}
function wtRe(rs){
  if(!wtReady()){
    if(wtTried) return wtNote("教育部筆畫資料載不到（沒有網路？），重新整理網頁再試。");
    wtLoad();
    return wtNote("正在下載教育部筆畫資料，好了會自動算出來……");
  }
  const ink = rs.filter(r => r.wInk);
  const cells = WT_TOLS.map(t => { const l = ink.map(r => [r, wtRescore(r, t)]).filter(x => x[1] !== null), same = l.filter(([r, ok]) => ok === r.wTeacher).length;
    return {t, n: l.length, same, loose: l.filter(([r, ok]) => ok && !r.wTeacher).length, strict: l.filter(([r, ok]) => !ok && r.wTeacher).length}; });
  const best = Math.max(...cells.map(c => c.n ? c.same / c.n : -1));
  const back = ink.filter(r => WT_TOLS.includes(r.wTol)).map(r => wtRescore(r, r.wTol) === r.wOk), backSame = back.filter(Boolean).length;
  return `<div class="tscroll"><table class="rec wtagree"><thead><tr><th>重算用的寬鬆度</th><th>題數</th><th>和老師一致</th><th>程式太鬆</th><th>程式太嚴</th></tr></thead><tbody>
    ${cells.map(c => `<tr${c.n < WT_MIN ? ` class="wtfaint"` : ""}><td>${esc(Handwriting.TOL_NAME[c.t])}${c.n && c.same / c.n === best ? "（最接近）" : ""}</td><td>${c.n}</td><td><b>${wtPct(c.same, c.n)}</b></td><td>${c.loose}</td><td>${c.strict}</td></tr>`).join("")}</tbody></table></div>`
    + wtNote(`筆跡每一筆只存 12 個點（簡化過），重算的結果不一定和當時一樣：用當時的寬鬆度重算，和當時程式判斷一樣的有 ${backSame}／${back.length} 題。這張表用來看寬鬆度的標準要不要調，不會改作答紀錄。`);
}

function renderWriteTab(){
  const box = $("#tSimple"), side = $("#tSide"), all = wtAll(), have = new Set(all.map(r => r.kid)), withData = kids.filter(k => have.has(k.code));
  box.hidden = false;
  if(!withData.length){ side.innerHTML = ""; box.innerHTML = `<section class="card tpanel"><p class="hint" style="margin:0">還沒有線上書寫的作答紀錄。學生在「線上書寫評量」寫過字後，這裡就會出現。</p></section>`; return; }
  if(!have.has(T.wkid)) T.wkid = withData[0].code;
  const rs = all.filter(r => r.kid === T.wkid), kid = kidBy(T.wkid);
  if(T.wchar && !rs.some(r => r.char === T.wchar)) T.wchar = "";
  if(!Strokes.ready() && !Strokes.tried) Strokes.load().then(() => { if(T.tab === "write") renderTeacher(); });   /* 標準字的外形（看筆跡用） */
  side.innerHTML = `<div class="trow"><span class="tl">看誰</span>${chipRow(withData.map(k => [k.code, esc(kidLabel(k))]), T.wkid, "twkid")}</div>`;
  box.innerHTML = `<section class="ssec"><h2 class="sname">${esc(kid ? kidLabel(kid) : T.wkid)}<small style="font-size:18px;color:var(--muted)">　線上書寫</small></h2></section>`
    + wtSec("總體紀錄", wtSummary(rs)) + wtSec("寫對率的變化", wtTrend(rs)) + wtSec("錯誤類型", wtErrors(rs)) + wtSec("常寫錯的字", wtChars(rs))
    + `<section class="ssec"><details class="wtagr" ${T.wagr ? "open" : ""}><summary><b>程式判斷得準不準</b>（全部學生合計，給想檢查程式的老師看，平常不用看）</summary>${wtAgree(all)}</details></section>`;
  const re = () => { const y = window.scrollY; saveT(); renderTeacher(); window.scrollTo(0, y); };
  side.querySelectorAll("[data-twkid]").forEach(b => b.onclick = () => { T.wkid = b.dataset.twkid; T.wchar = ""; re(); });
  box.querySelectorAll("[data-twmode]").forEach(b => b.onclick = () => { T.wmode = b.dataset.twmode; re(); });
  box.querySelectorAll("[data-tgran]").forEach(b => b.onclick = () => { T.gran = b.dataset.tgran; re(); });
  box.querySelectorAll("[data-twchar]").forEach(b => b.onclick = () => { T.wchar = T.wchar === b.dataset.twchar ? "" : b.dataset.twchar; re(); });
  box.querySelector(".wtagr").ontoggle = e => { T.wagr = e.target.open; };
  const close = $("#wtCharClose"); if(close) close.onclick = () => { T.wchar = ""; re(); };
  bindChart(box);
}
