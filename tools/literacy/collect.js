/* =========================================================
   識字評量：主題、頭像、貼紙（collect.js）
   主題外觀與貼紙圖形在 shared/themes.js，每位學生的收藏與頭像在 shared/rewards.js，
   這個檔案只負責識字評量裡的畫面。
   規則（2026-10-20 定案）：主題只換外觀，計時、提示、答錯規則都不變；作答中不播動畫；
   每完成一次評量抽一張貼紙，不論對錯；中途結束不給；正式評量從基線期起每次都一樣。
   ========================================================= */

/* =========================================================
   11. 主題（設定第 4 步，請學生點一個主題）
   主題卡片畫在 setup.js 的 renderThemePick；按「開始」就用選好的主題開始作答。
   ========================================================= */
/* 這次要不要用主題和貼紙：練習一定用；正式評量看「評量設定」（預設要用） */
const useRewards = () => state.kind !== "formal" || settings.formalTheme;
const themeName = id => (Themes.THEMES[id] || {}).name || "無";
/* 這次會不會玩遊戲（還沒選主題前先判斷；玩遊戲就一定要有主題，場景跟著主題）。
   多位學生各玩各的還不能玩遊戲（正式評量固定個人，所以正式評量只有一位學生或平板時才玩） */
const willFight = () => gameAllowed() && useRewards() && state.kind !== "formal" && playNow() === "game";

function chooseTheme(){
  state.theme = useRewards() && state.themePick !== "none" ? state.themePick : "";
  /* 先下載這次要用的字型（play.js 的 prepareThen）；平板在點名字的畫面已經下載過（tablet.js） */
  /* 線上書寫（寫字第 3 版練習版）：字型照寫字的題目算（writing.js 的 wrFontText），書寫判斷的程式和書寫軌跡一起在讀取畫面下載（play.js 的 wrLoad） */
  TABLET ? startSession() : isWrOnline() ? prepareThen(startSession, wrFontText(), true, wrLoad()) : prepareThen(startSession);
}

/* 作答畫面換上主題的顏色；角落放一個主題小圖示（不會動） */
/* backdrop＝要不要加主題背景插圖（只在練習；正式評量維持固定的主題底色，2026-10-22 維護者決定） */
function applySkin(theme, backdrop){
  const p = $("#play");
  if(theme){ p.dataset.skin = theme; p.classList.add("skin-bg"); $("#pDeco").innerHTML = Themes.icon(theme, Themes.THEMES[theme].stickers[0][0]); }
  else { delete p.dataset.skin; p.classList.remove("skin-bg"); $("#pDeco").innerHTML = ""; }
  $("#pBack").innerHTML = theme && backdrop ? Themes.backdrop(theme) : "";
}

/* =========================================================
   12. 頭像（學生名單裡點頭像更換；預設卡通動物，照片選填）
   ========================================================= */
function avatarPanel(k){
  const a = Rewards.get(k.code).avatar || {};
  return `<div class="avpick" data-code="${esc(k.code)}">
    <p class="note" style="margin:0">選一個卡通角色${k.name ? `給${esc(k.name)}` : ""}：</p>
    <div class="avgrid">${Rewards.ANIMALS.map((x, i) => `<button class="avbtn ${a.type === "animal" && a.id === i ? "on" : ""}" data-av="${i}" aria-label="${x.name}" aria-pressed="${a.type === "animal" && a.id === i}"><span class="av">${Rewards.animalSvg(i)}</span><small>${x.name}</small></button>`).join("")}</div>
    <div class="group"><label class="chip" style="cursor:pointer">上傳照片（選填）<input type="file" accept="image/*" data-photo hidden></label>
      ${a.type === "photo" ? `<span class="note" style="margin:0">目前用照片。</span>` : ""}
      <span class="note" style="margin:0">照片只存在這台電腦，會一起放進備份檔，請妥善保管。</span></div>
  </div>`;
}
function bindAvatarPanel(box, done){
  if(!box) return;
  const code = box.dataset.code;
  box.querySelectorAll("[data-av]").forEach(b => b.onclick = () => { Rewards.setAvatar(code, {type:"animal", id:+b.dataset.av}); done(); });
  box.querySelector("[data-photo]").onchange = async e => {
    const f = e.target.files[0]; if(!f) return;
    try { Rewards.setAvatar(code, {type:"photo", data: await Rewards.photoFromFile(f)}); done(); }
    catch(err){ box.querySelector(".note").textContent = "這張照片讀不進來，請換一張。"; }
  };
}

/* =========================================================
   13. 得到貼紙（結果畫面）
   每位這次有做完的學生各抽一張（中途按「結束」、沒做完的不給）；抽到什麼記在這位學生這次的最後一筆作答紀錄（「獎勵」「獎勵代號」欄）。
   做完的那一刻就先抽好、寫進紀錄（drawStickers，平板要在送出紀錄前抽好），結果畫面的動畫播完才揭曉（giveStickers）。
   ========================================================= */
const VERB = id => (Themes.GACHA_VERB || {})[id] || "得到了";
function drawStickers(g){
  if(!g.rewards || g.got) return;
  g.got = [];
  for(const code of g.kids){
    if(!g.done.has(code)) continue;   /* 沒做完（中途按結束）就不給 */
    const theme = g.theme || Themes.ids[Math.floor(Math.random() * Themes.ids.length)];
    /* 打怪獸：打敗怪獸得到的東西（開始前就決定好）就是這次的貼紙；合作時預設大家得到一樣的，細部設定可改成各抽各的（開始時記在 g.coopSame） */
    const pick = g.game && (g.game !== "coop" || g.coopSame) ? g.prize : undefined;
    /* 平板不存收藏（2026-10-24 決定）：只抽、寫進紀錄送給老師，老師匯入後才收進貼紙簿 */
    const idx = TABLET ? (pick ?? Themes.drawSticker(theme)) : Rewards.award(code, theme, {tool:"識字評量", session:g.session, idx:pick});
    if(TABLET) (tabletGot[code] ||= []).push(Themes.codeOf(theme, idx));   /* 平板的貼紙簿看得到今天抽到的（不存起來） */
    else Rewards.evolve(code);   /* 電腦：收進收藏後檢查進化（平板要等老師匯入後才算，見 importStickers） */
    const text = Themes.stickerName(theme, idx);
    const mine = records.filter(r => r.session === g.session && r.kid === code);
    if(mine.length){ const r = mine[mine.length - 1]; r.reward = text; r.rewardCode = Themes.codeOf(theme, idx); updateRecord(r); }
    g.got.push({code, theme, idx, text});
  }
}
/* 結果畫面：每張卡片加上這次的貼紙，再一位一位播「得到貼紙」的大畫面 */
function giveStickers(g){
  drawStickers(g);
  if(!g.got || g.awarded) return;
  g.awarded = true;
  for(const {code, theme, idx} of g.got){
    const card = $(`#rList .rcard[data-kid="${CSS.escape(code)}"]`);
    if(card) card.insertAdjacentHTML("beforeend", `<div class="sticker">${Themes.stickerSvg(theme, idx)}<div>得到新貼紙<br><b>${esc(Themes.THEMES[theme].stickers[idx][1])}</b>${Themes.stars(theme, idx) ? `<br><span class="rstar">${"★".repeat(Themes.stars(theme, idx))}</span>` : ""}</div></div>`);
  }
  showReveals(g.got);
}
/* 匯入平板的作答紀錄後：紀錄裡的貼紙代號收進學生的貼紙簿（同一次作答只收一次）；回傳收了幾張 */
function importStickers(recs){
  let n = 0;
  for(const r of recs){
    const f = r.rewardCode && !r.quit ? Themes.findCode(r.rewardCode) : null;
    if(!f || Rewards.hasSession(r.kid, r.session) || !Rewards.afterReset(r.kid, r.at)) continue;   /* 老師重置貼紙之前的紀錄不再補發 */
    Rewards.award(r.kid, f.theme, {tool:"識字評量（平板）", session:r.session, sticker:r.rewardCode}); n++;
  }
  /* 收完再檢查進化；學生下次打開貼紙簿時補播（renderBook） */
  if(n) new Set(recs.map(r => r.kid)).forEach(k => Rewards.evolve(k));
  return n;
}
/* 一位一位：先開扭蛋機（gacha.js，拉拉桿揭曉），再顯示「得到貼紙」的大畫面，按「收進貼紙簿」換下一位 */
function showReveals(list){
  if(!list.length) return;
  showGacha(list[0], () => showCard(list));
}
function showCard(list){
  const {code, theme, idx} = list[0], k = kidBy(code), name = k ? kidShow(k) : code;
  const t = Themes.THEMES[theme], stars = Themes.stars(theme, idx), label = Themes.rareLabel(theme, idx);
  const box = document.createElement("div"); box.className = "reveal";
  box.style.setProperty("--rc", stars ? Themes.RARE_GLOW[stars] : t.stickers[idx][0]);
  box.innerHTML = `<div class="rays2"></div><div class="box" role="dialog" aria-modal="true" aria-label="得到貼紙">
    <div class="who2">${Rewards.avatarHtml(code)}<b>${esc(name)}</b></div>
    ${Themes.stickerSvg(theme, idx)}${stars ? `<div class="stars">${"★".repeat(stars)}</div>` : ""}
    <div class="rname">${esc(t.stickers[idx][1])}</div>${label ? `<div class="rare">${esc(label)}</div>` : ""}
    <div style="font-size:20px">${esc(name)}${VERB(theme)}${esc(t.stickers[idx][1])}！</div>
    <button class="go" data-ok>收進貼紙簿</button></div>`;
  document.body.appendChild(box);
  box.querySelector("[data-ok]").focus();
  if(stars < 3) sfx.fanfare();   /* 極稀有、傳說在扭蛋機打開時已經有一大段音效 */
  /* 唸名字只用本機語音，沒有就只唸得到什麼（見 play.js 的 speak） */
  setTimeout(() => { if(!speak(`${name}${VERB(theme)}${t.stickers[idx][1]}！`, null, null, true)) speak(`${VERB(theme)}${t.stickers[idx][1]}！`); }, 600);
  /* 按「收進貼紙簿」：這位學生有剛進化的貼紙，先播「進化！」再換下一位（2026-12-10） */
  box.querySelector("[data-ok]").onclick = () => { box.remove(); showEvo(code, "進化！", () => showReveals(list.slice(1))); };
}
/* 「進化！」畫面（2026-12-10，docs/design/game-design.md「進化」）：一張一張播這位學生還沒看過的進化貼紙，播了就標成看過。
   title：扭蛋揭曉後接著播寫「進化！」；平板作答、老師匯入後在貼紙簿補播寫「有新的貼紙解鎖了！」。平板上不播（平板不存收藏）。
   2026-12-10 維護者要求更炫、更長：極稀有 7 秒、傳說 10 秒，分四段（時間在 EVO_T，要調整改那裡）：
     1. 變暗：背景和框慢慢變暗，中間出現白色剪影，三圈光圈往內收，低音慢慢往上爬
     2. 蓄力：剪影搖晃、越來越亮越來越大，四周的光點被吸進中間，音越爬越快
     3. 爆發：光芒往外散開、慢慢顯出顏色，星星彩帶分三波噴出、閃亮雨（gacha.js 的 celebrate），響亮的和弦
     4. 收尾：框慢慢變亮，標題、星星一顆一顆、名字、星等依序出現，唸出得到什麼，最後出現「收進貼紙簿」
   全程有「跳過」直接看結果；沒有快速明暗交替（變亮變暗都至少 1 秒），電腦設「減少動態效果」時直接顯示結果 */
const EVO_T = {3:{dark:1400, charge:2100, burst:1400, end:2100}, 4:{dark:2000, charge:3000, burst:2000, end:3000}};
const evoSfx = {
  /* 一段往上爬的音：n 個音、從 f0 開始、總長 sec 秒 */
  rise(n, f0, sec, vol){ if(!settings.sfx) return; const d = sec / n;
    for(let i = 0; i < n; i++) note(f0 * Math.pow(2, i / 12), i * d, d * 1.3, "triangle", vol + i * 0.003); },
  /* 收尾：三個和弦往上，最後一個拉長 */
  finale(st){ if(!settings.sfx) return;
    [[523, 659, 784], [587, 740, 880], [659, 831, 988, 1319]].forEach((ch, j) => ch.forEach(f => note(f * (st === 4 ? 1 : 0.89), j * 0.45, j === 2 ? 1.8 : 0.5, j === 2 ? "sine" : "triangle", 0.09))); }
};
function showEvo(code, title, done){
  const list = TABLET ? [] : Rewards.unseenEvo(code);
  if(!list.length) return done();
  Rewards.markSeen(code);
  const k = kidBy(code), name = k ? kidShow(k) : code;
  const next = i => {
    if(i >= list.length) return done();
    const {theme, idx} = list[i], t = Themes.THEMES[theme], nm = t.stickers[idx][1];
    const st = Themes.stars(theme, idx) >= 4 ? 4 : 3, T = EVO_T[st];
    const box = document.createElement("div"); box.className = "reveal evolve s" + st;
    box.style.setProperty("--rc", Themes.RARE_GLOW[st] || t.stickers[idx][0]);
    box.style.setProperty("--ec", st === 4 ? "#f5c02e" : "#a77cf0");
    box.style.setProperty("--dk", T.dark + "ms"); box.style.setProperty("--ch", T.charge + "ms");
    const sparks = Array.from({length: st === 4 ? 28 : 20}, (_, j) =>
      `<i style="--a:${j * 360 / (st === 4 ? 28 : 20)}deg;--d:${160 + (j % 4) * 50}px;animation-delay:${(j * 97) % T.charge}ms"></i>`).join("");
    box.innerHTML = `<div class="rays2"></div><div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="who2">${Rewards.avatarHtml(code)}<b>${esc(name)}</b></div>
      <div class="evotitle">${esc(title)}</div>
      <div class="evostage"><div class="evorings"><i></i><i></i><i></i></div><div class="evosparks">${sparks}</div><div class="evoglow"></div>
        ${Themes.stickerSvg(theme, idx).replace("<svg ", `<svg class="evoart" `)}<div class="gfx"></div></div>
      <div class="stars">${"★".repeat(st).split("").map((x, j) => `<span style="animation-delay:${400 + j * 250}ms">${x}</span>`).join("")}</div>
      <div class="rname">${esc(nm)}</div><div class="rare">${esc(Themes.rareLabel(theme, idx))}</div>
      <div class="evosay">${esc(name)}的貼紙進化了，得到${esc(nm)}！</div>
      <p class="row" style="justify-content:center;margin:0"><button class="go" data-ok>收進貼紙簿</button><button class="ghost" data-skip>跳過</button></p></div>
      <div class="grain" aria-hidden="true"></div>`;
    document.body.appendChild(box);
    const $e = s => box.querySelector(s), timers = [];
    const at = (ms, f) => timers.push(setTimeout(() => { if(box.isConnected) f(); }, ms));
    let ended = false;
    const end = () => { if(ended) return; ended = true; timers.forEach(clearTimeout);
      box.classList.remove("p1", "p2", "p3", "p4"); box.classList.add("done"); $e("[data-ok]").focus();   /* 按鈕用 <p> 包：矮螢幕會藏掉框裡最後一個 <div>（themes.css） */
      setTimeout(() => { if(!speak(`${name}的貼紙進化了！得到${nm}！`, null, null, true)) speak(`貼紙進化了！得到${nm}！`); }, 300); };
    $e("[data-skip]").onclick = end;
    $e("[data-ok]").onclick = () => { box.remove(); next(i + 1); };
    if(calmMotion()){ if(typeof gachaSfx !== "undefined") gachaSfx.open(st); return end(); }
    $e("[data-skip]").focus();
    let ms = 0;
    box.classList.add("p1"); evoSfx.rise(8, 110, T.dark / 1000, 0.05);                                        /* 1. 變暗 */
    at(ms += T.dark, () => { box.classList.add("p2"); evoSfx.rise(st === 4 ? 18 : 14, 196, T.charge / 1000, 0.05); });   /* 2. 蓄力 */
    at(ms += T.charge, () => { box.classList.add("p3"); if(typeof gachaSfx !== "undefined") gachaSfx.open(st);           /* 3. 爆發 */
      celebrate($e(".gfx"), $e(".grain"), st); });
    at(ms += T.burst, () => { box.classList.add("p4"); evoSfx.finale(st); });                                   /* 4. 收尾 */
    at(ms + T.end, end);
  };
  next(0);
}

/* =========================================================
   14. 貼紙簿（學生自己看：選名字 → 看四個主題收集了哪些）
   ========================================================= */
let bookKid = null, bookFrom = "#setup";
/* 平板上今天抽到的貼紙（只在這個分頁，不存起來；老師匯入後才真的收進貼紙簿） */
const tabletGot = {};
/* 某位學生的收藏 {主題:[貼紙代號…]}。電腦：這台電腦存的（rewards.js）。
   平板（2026-10-24 維護者決定）：產生 QR code 時帶來的「老師電腦上已收集哪幾張」（tablet.js 的 ownPack，只記有沒有、不記幾張），加上今天抽到的 */
function bookStickers(code){
  if(!TABLET) return Rewards.get(code).stickers || {};
  const st = ownUnpack(((TABLET.st || {}).ow || {})[code]);
  for(const c of tabletGot[code] || []){ const f = Themes.findCode(c); if(f) (st[f.theme] ||= []).push(c); }
  return st;
}
/* 抽中機率（2026-10-24 維護者決定：寫百分比，加一條照比例分段的彩色長條；長條只是圖，文字才是內容）。
   四個主題的機率一樣，所以貼紙簿最上面固定寫一次就好（維護者要求，不要每個主題都寫） */
const ODDS_COLOR = {1:"#6cc66a", 2:"#4fa8f0", 3:"#a77cf0", 4:"#f5c02e"};
function oddsHtml(){
  const t = Themes.ids[0], odds = Themes.tierOdds(t), evo = Themes.LISTS[t].filter(d => d.evo).length;
  return `<div class="card odds"><div class="oddsbar" aria-hidden="true">${odds.map(o => `<span style="flex:${o.pct};background:${ODDS_COLOR[o.stars]}"></span>`).join("")}</div>
    <p class="oddstxt">抽中機會（每個主題都一樣）：${odds.map(o => `<span><i style="background:${ODDS_COLOR[o.stars]}"></i>${"★".repeat(o.stars)} ${o.label} ${o.pct}%</span>`).join("")}${evo ? `<span class="evo">每個主題有 ${evo} 張要進化才拿得到，抽不到</span>` : ""}</p></div>`;
}
/* 貼紙簿的排列：照稀有度（普通 → 稀有 → 極稀有 → 傳說），同一級裡抽得到的在前、只能進化的在後（2026-10-24 維護者要求）；
   只改畫面上的順序，貼紙代號和收藏都不變 */
const bookOrder = theme => Themes.THEMES[theme].stickers.map((s, i) => i)
  .sort((a, b) => Themes.stars(theme, a) - Themes.stars(theme, b) || Themes.isEvo(theme, a) - Themes.isEvo(theme, b) || a - b);
/* 貼紙簿的一格（2026-10-24 維護者決定）：收集到的是彩色圖和名稱；還沒收集的——
   一、二星是灰色圖和名稱，三星是全黑剪影、名稱「???」，四星（傳說）再加金框和「傳說」字樣；只能進化的另外寫「進化才能得到」 */
function bookCard(theme, i, name, n, evo){
  const st = Themes.stars(theme, i), starTxt = `<span class="rstar">${"★".repeat(st)}</span>`;
  if(n) return `<div class="stk ${st === 4 ? "lgd" : ""}">${Themes.stickerSvg(theme, i)}<div>${esc(name)}${n > 1 ? ` ×${n}` : ""}</div>${starTxt}</div>`;
  evo = evo ? `<small class="evo">${esc(evo)}</small>` : "";
  if(st <= 2) return `<div class="stk no gray">${Themes.stickerSvg(theme, i)}<div>${esc(name)}</div>${starTxt}${evo}</div>`;
  return `<div class="stk no shadow ${st === 4 ? "lgd" : ""}">${Themes.stickerSvg(theme, i)}<div>???</div>${st === 4 ? `<span class="legendtag">傳說</span>` : starTxt}${evo}</div>`;
}
function renderBook(){
  if(!kidBy(bookKid)) bookKid = null;
  /* 平板只看得到正在作答的這位學生 */
  const who = TABLET ? kids.filter(k => state.kids.has(k.code)) : kids;
  $("#bookNames").innerHTML = who.length ? who.map(k => `<button class="chip kidchip ${bookKid === k.code ? "on" : ""}" data-k="${esc(k.code)}" aria-pressed="${bookKid === k.code}">${Rewards.avatarHtml(k.code)}${esc(kidShow(k))}</button>`).join("")
    : `<p class="note">還沒有學生，請老師先到「學生名單」加入。</p>`;
  $("#bookNames").querySelectorAll("[data-k]").forEach(b => b.onclick = () => { bookKid = b.dataset.k; renderBook(); });
  if(!bookKid){ $("#bookBody").innerHTML = kids.length ? `<p class="hint">點自己的名字，看看收集了哪些貼紙。</p>` : ""; return; }
  const st = bookStickers(bookKid);
  /* 這位學生有還沒看過的進化貼紙（例如平板作答、老師匯入後才解鎖的）：先播再顯示貼紙簿 */
  if(!TABLET && Rewards.unseenEvo(bookKid).length){ $("#bookBody").innerHTML = ""; return showEvo(bookKid, "有新的貼紙解鎖了！", renderBook); }
  $("#bookBody").innerHTML = oddsHtml() + Themes.ids.map(id => {
    const t = Themes.THEMES[id], cnt = {};
    (st[id] || []).forEach(c => { const f = Themes.findCode(c); if(f && f.theme === id) cnt[f.idx] = (cnt[f.idx] || 0) + 1; });
    const have = Object.keys(cnt).length;
    /* 只能進化的貼紙寫條件和進度（2026-12-10）；平板只知道有哪幾張、不知道幾張，「抽到 15 張」不寫進度 */
    const evo = {}; Themes.evoStatus(id, st[id]).forEach(s => evo[s.idx] = Themes.evoText(s, TABLET && s.kind === "total" ? false : true));
    return `<section class="card booksec"><h2>${esc(t.name)}　<small>${have} / ${t.stickers.length}（星星越多越稀有）</small></h2>
      <div class="stkrow">${bookOrder(id).map(i => bookCard(id, i, t.stickers[i][1], cnt[i], evo[i])).join("")}</div></section>`;
  }).join("");
}
/* 打開貼紙簿：從設定畫面（選單），或從結果畫面（2026-10-24 維護者要求：玩完可以直接看貼紙簿，看完回到結果畫面） */
function openBook(from, code){
  bookFrom = from; if(code) bookKid = code;
  $("#bookBack").textContent = from === "#result" ? "回到結果" : "回到設定";
  renderBook(); showScreen("#book");
}
$("#openBook").onclick = () => openBook("#setup");
$("#bookBack").onclick = () => showScreen(bookFrom);
$("#rBook").onclick = () => { if(G) openBook("#result", G.kids[0]); };

/* 備份檔裡一起放收藏與頭像（備份檔第 2 版） */
/* 還原備份後、打開網頁時都檢查一次進化：條件定案前已經達成的，一上線就解鎖（2026-12-10）；平板不存收藏，不檢查 */
addBackupPart("rewards", () => Rewards.exportAll(), list => { const n = Rewards.importAll(list); Rewards.evolveAll(); return n; });
if(!TABLET) Rewards.ready.then(() => Rewards.evolveAll());
