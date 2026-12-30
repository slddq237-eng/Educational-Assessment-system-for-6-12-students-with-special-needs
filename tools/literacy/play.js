/* =========================================================
   識字評量：出題與作答（play.js）
   出題、組選項、提示、語音，作答畫面（正確率模式、流暢性模式）與結果畫面。
   ========================================================= */

/* =========================================================
   8. 出題與題目內容
   pickItems()：依出題設定，替一位學生抽出這次要考的字
   makeOptions()：替一個目標字組出選項（同詞易混字、同音字、形近字、課文字）
   hintHtml()：產生各種提示的畫面
   ========================================================= */
const shuffle = a => { for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const charsOf = k => { const [b,n] = splitKey(k); const L = BOOKS[b].lessons[n]; return [...(L.write + L.read)]; };
/* 所有課本的字：shared/lessons.js 先算好的 ALL_LESSON_CHARS（平板只載入這次用到的課本，用算好的才和電腦一樣） */
const ALL_CHARS = [...ALL_LESSON_CHARS];
/* 唸題目「語詞的字」；電腦語音會唸錯的破音字，唸的時候換成同音字（見 shared/bpmf.js 的 BPMF_SAY，畫面不變） */
const sayOf = (c, b) => wordOf(c, b) ? Bpmf.say(wordOf(c, b), c) : c;
/* 題目唸法：課次設了 sayChar（例如康軒一上「真簡單」的數字）只唸字本身，其他唸「語詞的字」；「詞帶字」提示的報讀仍唸語詞 */
const promptOf = it => { const [b, n] = splitKey(it.k); return BOOKS[b].lessons[n].sayChar ? it.c : sayOf(it.c, b); };
const isHan = ch => /\p{Script=Han}/u.test(ch);
/* 這次要考的字（只考有教的字，見 wordsets.js）；選項裡的「課文字」干擾字仍然用整課的字 */
const testChars = k => wsPick(k).filter(c => !goalSkips(c) && !(isWriting() && typeof wrSkip !== "undefined" && wrSkip.has(k + "|" + c)));   /* 部件重組不出拆不開的字（data.js 的 goalSkips）；寫字評量第 3 步「調整題目」拿掉的字（writing.js 的 wrSkip） */

function pickItems(code, q){
  const pool = state.lessons.flatMap(k => testChars(k).map(c => ({c, k})));
  if(q.method === "all") return shuffle(pool);
  if(q.method === "weak"){
    /* 常錯優先：依這位學生過去的紀錄，錯得多、反應慢的字先出；沒考過的字排中間。
       全部紀錄只掃一次、每個字的分數先算好（2026-11-06：以前排序時每比較一次就重掃全部紀錄，紀錄多了按「開始」會卡） */
    const byChar = new Map();
    for(const r of records) if(r.kid === code && r.goal === state.goal && !r.quit && !isHome(r)){ if(!byChar.has(r.char)) byChar.set(r.char, []); byChar.get(r.char).push(r); }
    const scoreOf = c => {
      const rs = byChar.get(c);
      if(!rs) return 0.5;
      const wrong = rs.filter(r => !r.firstCorrect).length / rs.length;
      const sec = rs.reduce((s, r) => s + Math.min(r.correctSec ?? 10, 10), 0) / rs.length;
      return wrong + sec / 20;
    };
    const score = new Map(pool.map(it => [it.c, scoreOf(it.c)]));
    return shuffle(shuffle(pool).sort((a, b) => score.get(b.c) - score.get(a.c)).slice(0, q.count));
  }
  /* 依字頻排名排序（shared/freq.js）：常用的在前；查不到排名的字放最後，維持原本的隨機順序 */
  const rank = it => (typeof FREQ !== "undefined" && FREQ[it.c]) || Infinity;
  const byFreq = list => [...list].sort((a, b) => rank(a) - rank(b));
  const rest = shuffle([...pool]);
  if(q.method === "freq") return shuffle(byFreq(rest).slice(0, q.count));
  /* 平均隨機：先取所選課次中字頻最高的字（練習才有），再依每課分配的題數抽 */
  const take = byFreq(rest).slice(0, q.freqN).map(it => ({...it, boost:true}));
  take.forEach(t => rest.splice(rest.findIndex(it => it.c === t.c && it.k === t.k), 1));
  for(const [k, n] of q.per){
    const fromK = rest.filter(it => it.k === k).slice(0, n);
    take.push(...fromK);
    fromK.forEach(it => rest.splice(rest.indexOf(it), 1));
  }
  while(take.length < q.count && rest.length) take.push(rest.shift());
  return shuffle(take).slice(0, q.count);
}

/* 多位學生輪流：每人一份題目交錯排成佇列（S01 第1題、S02 第1題、S01 第2題…）。
   前一位剛做過的字，下一位不要馬上又出現（看到上一題答案會互相影響）：輪到某位學生時，
   從他剩下的題目挑第一個「字和前一題不同」的；只剩相同的字時才不得已照出（例如大家只考同一個字）。
   每位學生題目的數量和內容不變，只是順序調整；單人時等於原本順序。 */
function interleaveLists(lists){
  const left = lists.map(l => [...l]), out = [];
  const total = left.reduce((s, l) => s + l.length, 0);
  for(let i = 0; out.length < total; i++){
    const j = i % left.length;
    if(!left[j].length) continue;
    const last = out[out.length - 1];
    let at = left[j].findIndex(it => !last || last.kid === it.kid || last.c !== it.c);
    if(at < 0) at = 0;
    out.push(left[j].splice(at, 1)[0]);
  }
  /* 最後幾題可能只剩相同的字排不開：和同一位學生較前面的題目對調位置來修補（只調同一人的順序） */
  const clash = p => p > 0 && out[p].c === out[p - 1].c && out[p].kid !== out[p - 1].kid;
  const bad = p => clash(p) || (p + 1 < out.length && clash(p + 1));
  for(let p = out.length - 1; p > 0; p--){
    if(!clash(p)) continue;
    for(let r = 0; r < out.length; r++){
      if(r === p || out[r].kid !== out[p].kid) continue;
      [out[p], out[r]] = [out[r], out[p]];
      if(!bad(p) && !bad(r)) break;
      [out[p], out[r]] = [out[r], out[p]];
    }
  }
  return out;
}

/* 組選項：先放 1 個同詞易混字（例如「新聞」的「聞」），再輪流放同音字、形近字，不夠用課文字補 */
function makeOptions(c, k, n){
  const b = splitKey(k)[0];
  const [sound = "", shape = ""] = confOf(c, b) || [];
  const used = new Set([c]), out = [];
  const add = (x, type) => { if(x && isHan(x) && !used.has(x) && out.length < n - 1){ used.add(x); out.push({ch:x, type}); } };
  add(shuffle([...wordOf(c, b)].filter(x => x !== c))[0], "同詞易混");
  const s = shuffle([...sound]), h = shuffle([...shape]);
  while(out.length < n - 1 && (s.length || h.length)){ add(s.shift(), "同音"); add(h.shift(), "形近"); }
  shuffle(charsOf(k)).forEach(x => add(x, "課文字"));
  shuffle([...ALL_CHARS]).forEach(x => add(x, "其他字"));
  return shuffle([{ch:c, type:"答案"}, ...out]);
}

/* 部件重組（目標 4-1）的選項：先放形近字，再放有相同部件的字，不夠用課文字補（題目不唸出來，所以不放同音字） */
function makePartsOptions(c, k, n){
  const b = splitKey(k)[0], [, shape = ""] = confOf(c, b) || [], mine = partsOf(c) || [];
  const used = new Set([c]), out = [];
  const add = (x, type) => { if(x && isHan(x) && !used.has(x) && out.length < n - 1){ used.add(x); out.push({ch:x, type}); } };
  shuffle([...shape]).slice(0, Math.ceil((n - 1) / 2)).forEach(x => add(x, "形近"));
  shuffle(ALL_CHARS.filter(x => (partsOf(x) || []).some(p => mine.includes(p)))).forEach(x => add(x, "同部件"));
  shuffle([...shape]).forEach(x => add(x, "形近"));
  shuffle(charsOf(k)).forEach(x => add(x, "課文字"));
  shuffle([...ALL_CHARS]).forEach(x => add(x, "其他字"));
  return shuffle([{ch:c, type:"答案"}, ...out]);
}

/* 聽音選部件（R6，2026-10-31）的選項：答案＝這個字的部件（第二層，沒有再用第三層；重複照寫，例如森＝木 木 木，選項裡就放 3 張木），
   再加干擾部件，總數至少 6 張（部件多時＝部件數＋2）。干擾部件（不重複）2026-11-21 起先照甲乙找（pickLead），不夠再依序用：形近字的部件、這課其他字的部件、所有課本字的部件
   （各評量目標選項怎麼挑的總覽見 docs/materials/distractors.md）。
   不放：答案裡已有的部件、這個字三層裡的任何部件（例如清的「青」，選了也說得通，會讓學生疑惑）、完全由答案部件組成的部件（答案有龶、月時不放青）、
   單一筆畫、字型裡沒有的罕用字（超過 U+20000）、楷書字型沒收的部件 */
const PICK_MIN = 6, ONE_STROKE_PARTS = new Set([..."一丨丿丶乀乙乚乛亅"]);   /* 單一筆畫的部件不當干擾部件（2026-11-21 改名：教育部筆畫檔的 STROKE_PARTS 是另一個東西，同名會讓那個檔載不進來） */
/* 干擾部件（聽音選部件、聽音補部件共用）：回傳 need 個不重複的部件。ans＝答案部件，visible＝畫面上看得到的部件（聽音補部件沒被遮的那幾塊，也不能當干擾）；
   lead＝先試的部件（聽音補部件依遮的位置找的甲、乙，見 fillLead），一樣要過下面的排除規則，不夠再用形近字、同課字、全部課本字的部件補 */
/* 看起來一樣（或是同一個部件當字旁時的寫法）的部件，挑干擾選項時當成同一個。用筆畫畫選項時，別的字裡切出來的「竹」「金」就是竹字頭、金字旁的樣子，
   會和答案的「⺮」「釒」長得一模一樣（2026-11-24 維護者回報：康軒六上第 8 課「策」兩個竹字頭、康軒三上第 7 課「鐵」兩個金字旁） */
const PART_SAME = {"⺮": "竹", "𥫗": "竹", "糹": "糸", "艹": "艸", "⺼": "月", "釒": "金", "訁": "言", "飠": "食", "扌": "手", "亻": "人",
  "氵": "水", "忄": "心", "犭": "犬", "礻": "示", "衤": "衣", "⻊": "足", "𧾷": "足", "罒": "网", "耂": "老", "刂": "刀", "攵": "攴"};
const partKey = p => PART_SAME[p] || p;
function partDistractors(c, k, ans, need, visible = [], srcs = null, lead = []){
  const b = splitKey(k)[0], [, shape = ""] = confOf(c, b) || [];
  /* 這個字自己三層的部件都不放（2026-11-21 修：表的第一層是「上半 下半」，第二層的龶就是上半，放進選項會有兩個對的）；看起來一樣的寫法也不放（PART_SAME） */
  const bad = new Set([c, ...ans, ...visible, ...[1, 2, 3].flatMap(n => (Parts.layer(c, n) || {parts: []}).parts)].map(partKey));
  /* 楷書字型沒收的部件不放（例如龶、𧘇：會借用裝置的字型，位置跑掉或顯示不出來；hasKai 在 exam.js） */
  const inKai = p => typeof hasKai !== "function" || hasKai(p);
  /* srcs：聽音補部件用筆畫畫選項時，干擾部件要找得到筆畫來源（字型有沒有收就不重要了） */
  const ok = p => [...p].length === 1 && isHan(p) && p.codePointAt(0) < 0x20000 && (srcs ? srcs(p).length > 0 : inKai(p)) && !ONE_STROKE_PARTS.has(p) && !bad.has(partKey(p)) && !((partsOf(p) || []).length && partsOf(p).every(q => ans.includes(q)));
  const pool = [], seen = new Set();
  for(const p of lead) if(pool.length < need && ok(p) && !seen.has(partKey(p))){ seen.add(partKey(p)); pool.push(p); }
  const fill = chars => { for(const x of chars){ for(const p of shuffle([...(partsOf(x) || [])])) if(pool.length < need && ok(p) && !seen.has(partKey(p))){ seen.add(partKey(p)); pool.push(p); } if(pool.length >= need) return; } };
  fill(shuffle([...shape]));
  fill(shuffle(charsOf(k).filter(x => x !== c)));
  fill(shuffle(ALL_CHARS.filter(x => x !== c)));
  return pool;
}
/* 聽音選部件用筆畫畫選項（2026-11-21 維護者決定，和聽音補部件一致）：答案部件（第二層）都切得出教育部筆畫時，這題的選項全部用筆畫畫，
   干擾部件也要切得出筆畫；有一個答案部件切不出來就整題用文字（一題裡不混用）。答案部件剛好是這個字第一層的一塊時，直接從這個字切（形狀最準），
   其他從別的課本字第一層裡同名的那一塊切（partSources）。紀錄照舊只記部件名稱 */
function makePartsPickOptions(c, k){
  /* 2026-11-23 起有第二層筆畫分組（data.js 的 pickStrokesOf）的字，答案部件直接從這個字的第二層切（一塊對一塊，形狀最準） */
  const own = G && G.useStrokes ? pickStrokesOf(c) : null;
  const ans = partsOf(c) || [], useSp = !!(G && G.useStrokes) && (!!own || ans.every(p => partSources(p).length > 0));
  const need = Math.max(PICK_MIN, ans.length + 2) - ans.length, lead = pickLead(c, k, need);
  const pool = partDistractors(c, k, ans, need, [], useSp ? p => partSources(p) : null, lead.map(o => o.p));
  /* 從哪個字切：答案部件是這個字第一層的一塊就從這個字切；甲找到的部件是那個字第一層的一塊就從那個字切；其他照 partSources 隨機 */
  const from = new Map(lead.filter(o => o.from && strokeMaskOf(o.from) && layer1Of(o.from).includes(o.p)).map(o => [o.p, [o.from, layer1Of(o.from).indexOf(o.p)]]));
  lead.forEach(o => { const q = o.from && !from.has(o.p) && pickStrokesOf(o.from); if(q) from.set(o.p, [o.from, partsOf(o.from).indexOf(o.p), "q"]); });   /* 甲找到的字有第二層筆畫分組，也從那個字切 */
  const self = strokeMaskOf(c) ? Parts.read(c, {from: 1}).parts : [];
  const src = p => self.includes(p) ? [c, self.indexOf(p)] : from.get(p) || (l => l[Math.floor(Math.random() * l.length)])(partSources(p));
  const opt = type => (ch, j) => ({ch, type, ...(useSp ? {src: type === "答案" && own ? [c, j, "q"] : src(ch)} : {})});
  return shuffle([...ans.map(opt("答案")), ...pool.map(opt("干擾部件"))]);
}
/* 聽音補部件（R5，2026-10-31）：畫面上的字被遮住第一層的一塊部件（idx 第幾塊，1 起算），選出被遮的部件，4 選 1（1 個答案、3 個干擾部件）。
   練習每題隨機遮一塊（非包圍的字每一塊都可能被遮，包圍的字只遮裡面）；正式評量固定遮哪一塊的規則見 Parts.mask（先只開放練習）。
   錯誤類型記「選到干擾部件」 */
function makeFillOptions(c, k, idx){
  const ps = Parts.read(c, {from: 1}).parts, ans = ps[idx - 1];
  /* 題目的字用筆畫畫時，選項也全部用筆畫畫（2026-11-21 維護者決定）：答案＝這個字被遮的那幾筆；干擾部件＝別的課本字第一層裡同名部件的那幾筆，
     優先挑結構相同、位置相同的字（例如遮左邊就找部件在左邊的字），形狀比例比較像。紀錄照舊只記部件名稱（ch） */
  const sp = G && G.useStrokes ? strokeMaskOf(c) : null, srcs = sp ? p => partSources(p, Parts.struct(c), idx) : null;
  const lead = fillLead(c, k, idx), own = new Map(lead.filter(x => x.from && strokeMaskOf(x.from)).map(x => [x.p, [x.from, idx - 1]]));
  const pool = partDistractors(c, k, [ans], 3, ps.filter((_, i) => i !== idx - 1), srcs, lead.map(x => x.p));
  /* 甲找到的部件就從那個字切（位置一定相同）；其他的照 partSources 挑 */
  const pickSrc = p => own.get(p) || (l => l[Math.floor(Math.random() * l.length)])(srcs(p));
  return shuffle([{ch: ans, type:"答案", ...(sp ? {src: [c, idx - 1]} : {})}, ...pool.map(ch => ({ch, type:"選到干擾部件", ...(sp ? {src: pickSrc(ch)} : {})}))]);
}
/* 部件拼圖（R8，2026-12-07 維護者提出）的部件卡：答案＝這個字第一層的每一塊（從這個字切，slot＝它在第幾格）；
   干擾部件和聽音補部件一樣（2026-12-07 維護者決定）：每一格各照 makeFillOptions 找甲、乙，輪流各取一個，共 PUZZLE_DIS 個（不重複、看起來一樣的也不重複） */
const PUZZLE_DIS = 3;
function makePuzzleOptions(c, k){
  const ps = Parts.read(c, {from: 1}).parts, sp = G && G.useStrokes ? strokeMaskOf(c) : null;
  const per = ps.map((_, i) => makeFillOptions(c, k, i + 1).filter(o => o.type !== "答案"));
  const pool = [], seen = new Set(ps.map(partKey));
  for(let r = 0; pool.length < PUZZLE_DIS && r < 3; r++) for(const l of per){ const o = l[r]; if(o && pool.length < PUZZLE_DIS && !seen.has(partKey(o.ch))){ seen.add(partKey(o.ch)); pool.push(o); } }
  return shuffle([...ps.map((ch, i) => ({ch, type:"答案", slot:i, ...(sp ? {src:[c, i]} : {})})), ...pool]);
}
/* 聽音補部件的干擾部件依遮的位置找（2026-11-21 維護者提出，設計見 docs/design/parts-layers.md「部件選項池」；一題的選項從頭到尾怎麼產生見 docs/design/fill-part-options.md）：回傳先試的部件 [{p, from}]，
   甲＝同部件形近：別的課本字第一層塊數、結構一樣，只有被遮的那塊不同（清遮氵 → 晴的日、精的米），學生選了會拼成一個真的字；
     順序：這個字的形近字 → 同一課的字 → 其他課本字（各自打亂）。
   乙＝形近部件：長得像被遮那塊的部件（清遮青 → 責）。用現有資料找：被遮部件第一層有共同部件、結構一樣的部件，或被遮部件本身是字、形近字清單裡有的；
     不放包含被遮部件、或被遮部件包含它的（少 → 不放沙）。
   排法：甲最多先放 2 個、留 1 個位置給乙（乙沒有就再放甲），讓兩種都有機會出現；作答紀錄不分甲乙，照舊記「選到干擾部件」 */
let fillIndex = null;
const layer1Of = x => { const r = Parts.read(x, {from: 1}); return r && r.layer === 1 ? r.parts : null; };
const fillIdx = () => {
  if(!fillIndex){
    fillIndex = {chars: [], parts: new Set()};
    for(const x of ALL_CHARS){ const q = layer1Of(x); if(!q) continue; fillIndex.chars.push([x, q, Parts.struct(x)]); q.forEach(y => { if([...y].length === 1) fillIndex.parts.add(y); }); }
  }
  return fillIndex;
};
/* 乙、形近部件：長得像部件 X 的部件（打亂；聽音補部件、聽音選部件共用）。b＝課本（找形近字清單用） */
const layersOf = y => new Set([1, 2, 3].flatMap(n => (Parts.layer(y, n) || {parts: []}).parts));
function partLookalikes(X, b){
  const idx = fillIdx(), qX = layer1Of(X) || [], stX = Parts.struct(X), inX = layersOf(X);
  const near = [...idx.parts].filter(y => y !== X && qX.length && Parts.struct(y) === stX && (layer1Of(y) || []).length === qX.length && layer1Of(y).some((z, j) => z === qX[j]));
  const conf = [...((confOf(X, b) || [])[1] || "")].filter(y => idx.parts.has(y));
  return shuffle([...new Set([...near, ...conf])]).filter(y => !layersOf(y).has(X) && !inX.has(y));
}
function fillLead(c, k, idx){
  fillIdx();
  const ps = layer1Of(c), st = Parts.struct(c), i = idx - 1, X = ps[i], b = splitKey(k)[0], [, shape = ""] = confOf(c, b) || [];
  const tier = x => shape.includes(x) ? 0 : charsOf(k).includes(x) ? 1 : 2;
  /* 留下的部件要是一個字：「上半」「下半」這種部件表的名稱在不同字裡是不同形狀，不能拿來比 */
  const A = ps.some((y, j) => j !== i && [...y].length !== 1) ? [] : shuffle(fillIndex.chars.filter(([x, q, s]) => x !== c && s === st && q.length === ps.length && q[i] !== X && q.every((y, j) => j === i || y === ps[j])))
    .sort((u, v) => tier(u[0]) - tier(v[0])).map(([x, q]) => ({p: q[i], from: x}));
  const B = partLookalikes(X, b).map(p => ({p}));
  return [...A.slice(0, 2), ...B.slice(0, 1), ...A.slice(2), ...B.slice(1)];
}
/* 聽音選部件的干擾部件也先照甲、乙找（2026-11-21 維護者決定，見 docs/design/fill-part-options.md 第 9 節）：
   甲＝別的課本字第二層部件數一樣、只有一塊不同，取那一塊（清＝氵龶月 → 晴的日、精的米、猜的犭）；順序：形近字 → 同一課 → 其他課本字。
   乙＝長得像任一個答案部件的部件。need 個干擾部件裡甲最多 need－1 個、留 1 個給乙（乙沒有就再放甲）；不夠由 partDistractors 照原本的方法補 */
let pickIndex = null;
function pickLead(c, k, need){
  if(!pickIndex){ pickIndex = []; for(const x of ALL_CHARS){ const q = partsOf(x); if(q) pickIndex.push([x, q]); } }
  const ps = partsOf(c) || [], b = splitKey(k)[0], [, shape = ""] = confOf(c, b) || [];
  const tier = x => shape.includes(x) ? 0 : charsOf(k).includes(x) ? 1 : 2;
  /* 名稱部件：第二層的名稱是小部件接起來的（亠丷冖），各字形狀一樣，可以比；「上半」這種位置名稱在不同字裡形狀不同，不比 */
  const A = ps.some(y => /半|中間|外框|裡面|上面|下面|左邊|右邊/.test(y)) ? [] : shuffle(pickIndex.filter(([x, q]) => x !== c && q.length === ps.length && q.filter((y, j) => y !== ps[j]).length === 1))
    .sort((u, v) => tier(u[0]) - tier(v[0])).map(([x, q]) => ({p: q.find((y, j) => y !== ps[j]), from: x})).filter(o => !ps.includes(o.p));
  const B = shuffle(ps.flatMap(X => [...X].length === 1 ? partLookalikes(X, b) : [])).map(p => ({p}));
  const n = Math.max(1, need - 1);
  return [...A.slice(0, n), ...B.slice(0, 1), ...A.slice(n), ...B.slice(1)];
}
/* 部件 p 可以從哪些字的筆畫切出來：課本字裡有筆畫資料（strokeMaskOf）、第一層有 p 的字，回傳 [字, 第幾塊（0 起算）]。
   有給結構 st、位置 idx（聽音補部件）時先找結構和位置都一樣的，沒有再找位置一樣的，再沒有就全部；沒給（聽音選部件）就是全部 */
let partSrcIndex = null;
function partSources(p, st, idx){
  if(!Strokes.ready()) return [];   /* 筆畫還沒載好時不要建索引（建了會是空的、而且一直留著） */
  if(!partSrcIndex){
    partSrcIndex = new Map();
    const add = (q, s) => { if(!partSrcIndex.has(q)) partSrcIndex.set(q, []); partSrcIndex.get(q).push(s); };
    for(const x of ALL_CHARS){
      if(strokeMaskOf(x)) Parts.read(x, {from: 1}).parts.forEach((q, i) => add(q, {c: x, i, st: Parts.struct(x)}));
      if(pickStrokesOf(x)) partsOf(x).forEach((q, i) => add(q, {c: x, i, q: true}));   /* 第二層筆畫分組（2026-11-23）：只給聽音選部件用（沒給結構、位置時） */
    }
  }
  const all = (partSrcIndex.get(p) || []).filter(s => st === undefined || !s.q);
  const tiers = st === undefined ? [all] : [all.filter(s => s.st === st && s.i === idx - 1), all.filter(s => s.i === idx - 1), all];
  return (tiers.find(t => t.length) || []).map(s => s.q ? [s.c, s.i, "q"] : [s.c, s.i]);
}
/* 選項卡上用筆畫畫的部件：[字, 第幾塊, 哪一種分組] 那幾筆（p＝第一層／字形尺的分組，q＝第二層，2026-11-23），等比例放大置中（只縮放，不變形；共用的 Strokes.svg 預設長邊 86%） */
const partSvgHtml = ([c, i, k = "p"], label) => Strokes.svg(Strokes.of(c)[k][i], {cls: "psvg", label});
/* 被遮住一塊部件的字：一個部件可以有好幾個色塊、可以旋轉（data.js 的 maskShapes）；色塊裁在字格內（旋轉後超出的部分不顯示），純色、沒有外框和問號（2026-10-31 維護者決定：多色塊加了外框和「？」看起來很怪）。
   2026-11-21 起有教育部筆畫資料、而且部件分組和第一層對得上的字（data.js 的 strokeMaskOf），改用筆畫畫字：被遮的部件那幾筆不畫，
   只留一個虛線框標出位置；答對後那幾筆一筆一筆出現（charPop 加 revealed）。筆畫外形原樣（教育部回信的條件），沒有筆畫資料的字照舊用色塊。 */
const maskedCharHtml = (c, idx) => {
  const sp = G && G.useStrokes ? strokeMaskOf(c) : null;
  if(sp) return strokeMaskedHtml(sp, idx);
  const sh = maskShapes(c, idx);
  return `<div class="maskedchar" role="img" aria-label="有一塊部件被遮住的字"><span class="mcg">${esc(c)}</span><span class="mholes">${sh.map(s => `<span class="mhole" style="left:${s[0] * 100}%;top:${s[1] * 100}%;width:${(s[2] - s[0]) * 100}%;height:${(s[3] - s[1]) * 100}%${s[4] ? `;transform:rotate(${s[4]}deg)` : ""}"></span>`).join("")}</span></div>`; };

/* 依筆畫畫的「被遮住一塊部件的字」：座標 0～512，放法和練習簿一樣（筆畫外框的長邊縮放到 88%、置中）；被遮的部件每一筆分開（每筆以 M 開頭），
   答對時依書寫順序一筆一筆出現；虛線框是被遮部件的筆畫範圍（外擴一點，不露出形狀） */
function strokeMaskedHtml(sp, idx){
  const tf = Strokes.fit(sp.b);
  const hid = sp.p[idx - 1], strokes = hid.split(/(?=M)/), [bx0, by0, bx1, by1] = Strokes.box(hid), pad = 14;
  const step = Math.min(.18, 1.4 / strokes.length);   /* 一筆一筆出現：全部在 charPop 停的 2 秒內寫完 */
  return `<div class="maskedchar" role="img" aria-label="有一塊部件被遮住的字"><svg class="msvg" viewBox="0 0 1 1" aria-hidden="true"><g transform="${tf}">
    <rect class="mframe" x="${bx0 - pad}" y="${by0 - pad}" width="${bx1 - bx0 + pad * 2}" height="${by1 - by0 + pad * 2}" rx="18"/>
    ${sp.p.map((d, i) => i === idx - 1 ? "" : `<path class="mstk" d="${d}"/>`).join("")}
    ${strokes.map((d, i) => `<path class="mhid" d="${d}" style="animation-delay:${(i * step).toFixed(2)}s"/>`).join("")}
  </g></svg></div>`;
}

/* 部件重組的題目：部件打亂成一塊一塊（拆不開的字這個目標不出，見 data.js 的 goalSkips） */
/* 2026-12-07 起：有教育部筆畫、部件表第二層有筆畫範圍的字，部件卡改用筆畫切出來（Strokes.parts），看得到每塊實際是哪幾筆；
   名稱部件（井一八這種）也畫得出來。練習和正式評量都用（正式評量 2026-12-07 維護者決定，docs/decisions/2026-12-07-r4-formal-stroke-tiles.md）；
   沒有筆畫的字、或筆畫檔載不到時照舊用文字（整次作答一致，見 startSession 的 useStrokes） */
const strokeParts2 = c => {   /* 這個字第二層每塊的筆畫路徑（塊數要和 partsOf 一樣），沒有就 null */
  const r = Parts.read(c, {from: 2}), ps = partsOf(c), d = Strokes.parts(c, 2);
  return r && r.layer === 2 && ps && d && d.length === ps.length ? d : null;
};
const regroupStrokes = c => G && G.useStrokes ? strokeParts2(c) : null;
/* 同一個字的部件用同一個比例畫（2026-12-07 維護者決定）：最大的部件高或寬是 1em，其他照它在字中的大小，看得出部件真正的大小和胖瘦；
   卡片跟著部件大小變。位置不畫出來（不提示部件在字的哪裡） */
const PT_PAD = 6;   /* 部件外框四周多留的空白（教育部筆畫座標，0～512） */
function regroupTile(d, x, m){
  const [x0, y0, x1, y1] = Strokes.box(d), w = x1 - x0 + PT_PAD * 2, h = y1 - y0 + PT_PAD * 2;
  return `<svg class="psvg" viewBox="${x0 - PT_PAD} ${y0 - PT_PAD} ${w} ${h}" style="width:${(w / m).toFixed(3)}em;height:${(h / m).toFixed(3)}em" role="img" aria-label="${esc(x)}"><path d="${d}"/></svg>`;
}
/* 部件卡（部件重組、寫字評量（看部件寫字、部件提示、考卷）、識字評量的部件提示共用，2026-12-07）：
   sp＝用教育部筆畫（同一個字的部件同一比例）；沒有筆畫的字用文字。回傳照 partsOf 順序的 [{x 部件, i 第幾塊, stk 用筆畫, first 第一筆（書寫順序用）, html}] */
function partTiles(c, sp){
  const ps = partsOf(c) || [], d = sp ? strokeParts2(c) : null, rg = d && Strokes.ranges(c, 2);
  const m = d ? Math.max(...d.map(p => { const [x0, y0, x1, y1] = Strokes.box(p); return Math.max(x1 - x0, y1 - y0) + PT_PAD * 2; })) : 0;
  return ps.map((x, i) => ({x, i, stk: !!d, first: rg ? Math.min(...rg[i]) : i, html: d ? regroupTile(d[i], x, m) : esc(x)}));
}
const tileHtml = t => `<span class="ptile${t.stk ? " pstk" : ""}"${t.stk ? ` data-i="${t.i}"` : ""}>${t.html}</span>`;
const regroupHtml = c => shuffle(partTiles(c, !!regroupStrokes(c))).map(tileHtml).join("");

/* 提示畫面；沒有資料的提示回傳空字串，系統會自動跳到下一個提示 */
const HINT_LEVEL = {word:1, sent:1, pic:2, parts:3, mask:3};
const TEACHER_BTNS = [[4,"口語提示"],[5,"示範"],[6,"肢體提示"],[7,"完全提示"]];
function hintHtml(id, c, b){
  /* 語詞、句子提示加注音（3-4）：目標字挖空，不會看到它的注音；破音字依 shared/bpmf.js 的讀音 */
  /* 報讀提示：這次有開（G.read）就在語詞、句子提示旁加小喇叭，按了念出完整語詞或句子（見 showNextHint） */
  const read = G && G.read ? `<button class="hspk"${speakerStyle()} data-read="${id}" aria-label="念給我聽">${speakerSvg()}</button>` : "";
  const spk = read ? " withspk" : "";   /* 有喇叭的提示框右邊留位置（舊的 Safari 不支援 :has，所以用 class） */
  if(id === "word"){ const w = wordOf(c, b); return w ? `<div class="h bpmf${spk}">${esc(Bpmf.blank(w, c, "○"))}的○${read}</div>` : ""; }
  if(id === "sent"){ const t = sentOf(c, b); return t ? `<div class="h sent bpmf${spk}">${esc(Bpmf.blank(t, c, "（　）"))}${read}</div>` : ""; }
  if(id === "pic") return PICS[c] ? `<div class="pic" role="img" aria-label="圖片提示">${PICS[c]}</div>` : "";
  if(id === "parts"){
    /* 部件（來源與規則見 data.js 的 partsOf）；拆不開的字用黑圓圈遮住字的中心（筆畫太少的字不給，見 HOLE_SKIP），不直接顯示答案。部件重組的題目本身就是部件，不再重複提示 */
    if(G && G.goal === "R4") return "";
    const t = partTiles(c, Strokes.ready());   /* 2026-12-07 起有教育部筆畫就用筆畫部件卡（同一比例），沒有就照舊用文字；不標筆畫出處（維護者要求，同寫字評量的部件提示） */
    if(t.length) return t[0].stk ? `<div class="h hparts"><span class="pieces">${t.map(tileHtml).join('<span class="pplus">＋</span>')}</span></div>` : `<div class="h">${esc(t.map(x => x.x).join(" ＋ "))}</div>`;
    return HOLE_SKIP.has(c) ? "" : `<div class="holech" aria-label="遮住中心的字">${esc(c)}</div>`;
  }
  if(id === "mask") return `<div class="maskch" aria-label="遮住一半的字">${esc(c)}</div>`;
  return "";
}

/* 語音：沿用生字賓果的做法，優先找台灣中文的聲音 */
let voices = [];
const loadVoices = () => { try { voices = speechSynthesis.getVoices(); } catch(e){} };
if("speechSynthesis" in window){ loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
/* 語音清單每次用時沒有就重新問一次（2026-12-09 維護者用 iPhone、三星瀏覽器掃 QR code 都出現「找不到中文語音」）：
   iPhone 的瀏覽器一打開時清單是空的，之後也不一定發 voiceschanged，原本只在打開網頁時讀一次，就一直以為沒有中文語音。
   語言代號也接受 cmn（有些 Android 的國語語音用 cmn-Hant-TW） */
const vlist = () => { if(!voices.length) loadVoices(); return voices; };
const ZH = /^(zh|cmn)/i, TW = /(zh|cmn)[-_](Hant[-_])?TW/i;
const pickVoice = () => vlist().find(v => v.lang === "zh-TW" && /Google/i.test(v.name)) || voices.find(v => v.lang === "zh-TW")
  || voices.find(v => TW.test(v.lang)) || voices.find(v => ZH.test(v.lang)) || null;
/* 個資：Chrome 的「Google」語音會把要唸的文字送到雲端合成。唸學生名字時只用這台電腦內建（localService）的中文語音，
   找不到就不唸名字（speak 回傳 false，由呼叫的地方改成不含名字的說法）。題目的生字語詞照常用 pickVoice()。 */
const localVoice = () => vlist().find(v => v.localService && TW.test(v.lang)) || voices.find(v => v.localService && ZH.test(v.lang)) || null;
const hasZhVoice = () => vlist().some(v => ZH.test(v.lang));
/* 三星網際網路瀏覽器（Samsung Internet）：常常有語音清單卻唸不出聲音（2026-12-09 維護者實測），一律提醒改用 Chrome */
const SAMSUNG_BROWSER = /SamsungBrowser/i.test(navigator.userAgent);
/* Android 的 Chrome（2026-10-23 維護者用 Samsung A52 測到喇叭沒聲音）：
   cancel() 後馬上 speak() 有時整句被吃掉，所以只有正在唸的時候才 cancel，而且稍等一下再唸；
   唸的句子要留著（lastUtter），不然可能被瀏覽器提早清掉，唸完的通知（onend）不會來 */
let lastUtter = null;
function speak(text, onend, rate, withName){
  const done = () => { const sp = $("#speaker"); if(sp) sp.classList.remove("talk"); if(onend) onend(); };
  if(!("speechSynthesis" in window)){ setTimeout(done, 300); return !withName; }
  const v = withName ? localVoice() : pickVoice();
  if(withName && !v) return false;
  try {
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if(busy) speechSynthesis.cancel();
    const u = lastUtter = new SpeechSynthesisUtterance(text);
    u.lang = "zh-TW"; if(v) u.voice = v; u.rate = rate || settings.rate;
    u.onend = u.onerror = done;
    const sp = $("#speaker"); if(sp) sp.classList.add("talk");
    if(busy) setTimeout(() => { if(lastUtter === u) speechSynthesis.speak(u); }, 80); else speechSynthesis.speak(u);
  } catch(e){ setTimeout(done, 300); }
  return true;
}
/* 解鎖聲音（2026-10-24 維護者實測平板一開始沒聲音）：手機、平板（尤其 iPad）要「使用者點下去的那一刻」先發過一次聲音，
   之後隔一段時間才唸（例如等字型下載、播開場動畫）才不會被擋掉。在「開始」按鈕的點擊裡呼叫；一次就好 */
let speechUnlocked = false;
function unlockSpeech(){
  if(speechUnlocked || !("speechSynthesis" in window)) return;
  speechUnlocked = true;
  try { speechSynthesis.resume(); const u = new SpeechSynthesisUtterance(" "); u.volume = 0; u.lang = "zh-TW"; speechSynthesis.speak(u); } catch(e){}
}
/* 音效（取自生字賓果的做法，用瀏覽器直接合成，不需要音檔）：
   答對＝三個音往上的「叮叮叮」；答錯＝兩聲往下的「嗶嗶」，比較明顯；得到貼紙＝一小段歡呼音樂。
   「畫面與聲音」可以關掉音效（語音唸題不受影響）；面板裡的「試聽」按鈕不管開關都會出聲。 */
let actx = null;
function ac(){
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if(actx.state === "suspended") actx.resume(); } catch(e){ actx = null; }
  return actx;
}
function note(f, t0, dur, type, vol){
  const c = ac(); if(!c) return;
  try {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch(e){}
}
const sfx = {
  right(force){ if(settings.sfx || force) [523, 659, 784].forEach((f, i) => note(f, i * 0.08, 0.3, "triangle", 0.22)); },
  wrong(force){ if(settings.sfx || force){ note(220, 0, 0.16, "square", 0.09); note(165, 0.17, 0.26, "square", 0.09); } },
  /* 聽音選部件（2026-10-31）：點選卡片的小「啵」聲（選取較高、取消較低）和按「送出」的「滴」聲；跟著「音效」開關，關掉就安靜。不震動（維護者 2026-10-31 決定） */
  tap(on){ if(settings.sfx) note(on ? 700 : 480, 0, 0.07, "triangle", 0.12); },
  send(){ if(settings.sfx) note(880, 0, 0.09, "triangle", 0.14); },
  /* 換人提示音：三個往上跳的小音「叮嚨咚」，輕快可愛 */
  turn(force){ if(settings.sfx || force){ note(988, 0, 0.12, "triangle", 0.16); note(1319, 0.1, 0.14, "triangle", 0.16); note(1568, 0.2, 0.32, "sine", 0.13); } },
  fanfare(){ if(settings.sfx){ [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.35, "triangle", 0.2)); [523, 659, 784].forEach(f => note(f, 0.5, 1.1, "sine", 0.1)); } }
};
/* 答對時選項旁邊冒出一圈小星星（只在被點的選項上，0.6 秒，不影響計時與版面） */
const BURST = `<span class="burst" aria-hidden="true">${Array.from({length:8}, (_, i) => `<i style="--a:${i * 45}deg">✦</i>`).join("")}</span>`;


/* =========================================================
   9. 作答畫面
   G：這一次評量進行中的所有狀態。
   正確率模式：學生輪流作答，queue 是出題順序（S01 第1題、S02 第1題、S01 第2題…）。
   流暢性模式：每位學生輪流做一回合，時間到換下一位。
   G.cur：目前這一題（目標字、選項、答錯次數、出現過的提示、時間）。
   ========================================================= */
let G = null;
/* 喇叭按鈕的圖：老師可以換成可愛的圖案（data.js 的 SPEAKER_ICONS、設定 speakerIcon，2026-11-21），預設還是喇叭 */

function showScreen(id){
  for(const s of ["#setup", "#play", "#wplay", "#wexam", "#result", "#book", "#teacher", "#tabPick"]) $(s).hidden = s !== id;
  window.scrollTo(0, 0);
}

/* ---------- 開始前先下載這次要用的字型（2026-10-23 維護者要求：讀取畫面＋讀取條，平板和電腦都要） ----------
   楷書（TWKai）、注音字型（BpmfKai）切成很多小檔，畫面出現那個字才下載（見 docs/scripts/make_kai.py）。
   第一次打開時，選項會先用別的字型、下載完才換（舊的 Safari 還會排錯位置），所以開始前先把選項會出現的字
   （課次的生字、干擾字；部件重組再加部件）所在的檔下載好；選項加注音時用注音字型。
   語詞、例句只在提示出現，用到才下載：干擾字分散在各本課本，一課的選項就會用到一半以上的字型檔（約 1.5～2.5 MB），
   不要再加上提示，讓第一次的等待太久。 */
function sessionText(lessons, bpmf){
  let kai = "", ruby = "";
  for(const k of lessons){
    const b = splitKey(k)[0];
    for(const c of charsOf(k)){
      const [sound = "", shape = ""] = confOf(c, b) || [], opts = c + sound + shape + (state.goal === "R4" ? (partsOf(c) || []).join("") : state.goal === "R6" ? [c, ...shape].flatMap(x => partsOf(x) || []).join("") : state.goal === "R5" ? [c, ...shape].flatMap(x => (Parts.read(x, {from: 1}) || {parts: []}).parts).join("") : "");
      if(bpmf) ruby += [...opts].map(x => Bpmf.char(x, b)).join(""); else kai += opts;   /* 加注音時選項只用注音字型 */
    }
  }
  return {TWKai:kai, BpmfKai:ruby};
}
/* 字型檔的 unicode-range（例如「U+4E00, U+4E09-4E0B」）有沒有包含要用的字 */
function rangeHits(range, need){
  for(const part of (range || "").split(",")){
    const m = part.trim().match(/^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i);
    if(!m) return true;   /* 看不懂的寫法：當作要下載，比較保險 */
    const lo = parseInt(m[1], 16), hi = m[2] ? parseInt(m[2], 16) : lo;
    if(lo === hi){ if(need.has(lo)) return true; }
    else for(const c of need) if(c >= lo && c <= hi) return true;
  }
  return false;
}
/* 還沒下載、又會用到的字型檔（瀏覽器不支援 document.fonts 就當作不用等） */
function fontsToLoad(texts){
  const list = [];
  if(!document.fonts || !document.fonts.forEach) return list;
  const need = Object.fromEntries(Object.entries(texts).map(([f, s]) => [f, new Set([...s].map(c => c.codePointAt(0)))]));
  document.fonts.forEach(face => {
    const n = need[face.family.replace(/["']/g, "")];
    if(n && face.status !== "loaded" && rangeHits(face.unicodeRange, n)) list.push(face);
  });
  return list;
}
/* 下載這些字型檔，每下載完一個呼叫 onStep(已完成, 全部)；最多等 wait 毫秒（網路很慢時不要卡住，沒下載完的會在背景繼續） */
function loadFonts(faces, onStep, wait = 10000){
  let n = 0;
  onStep(0, faces.length);
  const all = Promise.all(faces.map(f => f.load().catch(() => {}).then(() => onStep(++n, faces.length))));
  return Promise.race([all.then(() => true), new Promise(res => setTimeout(() => res(false), wait))]);
}
/* 讀取畫面的圖片：這次主題的貼紙隨機一張；沒有主題就隨機一個主題 */
function loadPic(theme){
  const ids = Object.keys(Themes.THEMES), id = Themes.THEMES[theme] ? theme : ids[Math.floor(Math.random() * ids.length)];
  const st = Themes.THEMES[id].stickers;
  return Themes.icon(id, st[Math.floor(Math.random() * st.length)][0]);
}
const setBar = (sel, n, all) => { const p = all ? Math.round(n / all * 100) : 100; $(sel + " i").style.width = p + "%"; $(sel).setAttribute("aria-valuenow", p); };
/* 電腦：按「開始」後先下載；都下載過就直接開始。等超過 3 秒的，讀完要再按一次「開始」
   （瀏覽器要「使用者剛點過」才肯唸題目，等太久就不算剛點過） */
/* 線上書寫（寫字第 3 版練習版，2026-12-21）：按「開始」時才下載書寫判斷（shared/handwriting.js）、作答畫面（write-play.js），
   和教育部筆畫、書寫軌跡；看遮擋寫國字還要遮擋調整資料。載不到（沒網路）就回設定畫面，請老師再按一次。
   平板一打開就要下載（tablet.js 的 tabletStart），那時 app.js 的 loadScript 還沒載入，所以這裡自己載；網址帶本檔的版本號（?v=…） */
const WR_VER = document.currentScript ? (document.currentScript.src.match(/\?v=[^&#]*/) || [""])[0] : "";
const wrScript = src => new Promise((res, rej) => { const el = document.createElement("script"); el.src = src + WR_VER; el.onload = () => res(); el.onerror = () => { el.remove(); rej(new Error(src)); }; document.head.appendChild(el); });
let wrLoading = null;
const wrReady = () => typeof WrPlay !== "undefined" && typeof Handwriting !== "undefined";
const wrLoad = () => wrLoading = wrLoading || Promise.all([
  typeof Handwriting === "undefined" ? wrScript("../../shared/handwriting.js") : null,
  typeof WrPlay === "undefined" ? wrScript("write-play.js") : null,
  Strokes.load(15000), Strokes.loadTrack(15000),
  state.goal === "W4" && typeof MASK_FIX === "undefined" ? loadMaskFix() : null
]).then(() => { if(!wrReady()) throw new Error("write-play"); }).catch(e => { wrLoading = null; throw e; });
function prepareThen(go, texts, withStrokes, extra){   /* extra：一起等的下載（線上書寫的 wrLoad） */   /* withStrokes：寫字組（看部件寫字、部件提示、考卷）也要先下載教育部筆畫 */   /* texts：要用的字（{TWKai, BpmfKai}）；寫字組（writing.js）自己給，識字照這次的課次和選項算 */
  const faces = fontsToLoad(texts || sessionText(state.lessons, state.kind !== "formal" && !!settings.practiceBpmf));
  /* 聽音補部件：教育部筆畫（壓縮後約 1.8 MB）和字型一起在讀取畫面下載，最多等 10 秒（共用的 Strokes.load） */
  const strokes = (texts ? !!withStrokes : wantStrokes()) && !Strokes.ready() ? Strokes.load(10000) : null;
  if(!faces.length && !strokes && !extra) return go();
  const box = $("#loadSheet"), t0 = performance.now();
  $("#ldGo").hidden = true; $("#ldPic").innerHTML = loadPic(state.theme); setBar("#ldBar", 0, 1); box.hidden = false;
  Promise.all([faces.length ? loadFonts(faces, (n, all) => setBar("#ldBar", n, all)) : true, strokes, extra && extra.catch(() => null)]).then(() => {
    const start = () => { box.hidden = true; go(); };
    if(performance.now() - t0 < 3000) return start();
    setBar("#ldBar", 1, 1);   /* 沒下載完（網路很慢）也先讓老師開始，字會慢慢出現 */
    $("#ldGo").hidden = false; $("#ldGo").onclick = start; $("#ldGo").focus();
  });
}

function startSession(){
  if(isWrOnline() && !wrReady()) return void wrLoad().then(startSession, () => { showScreen("#setup"); flowNote("線上書寫的程式沒有下載成功（可能是網路不穩），請再按一次「開始」。"); });
  if(goalCaps().loadMaskFix && typeof MASK_FIX === "undefined" && !maskFixTried) return void loadMaskFix().then(startSession);   /* 聽音補部件：先載入遮擋調整資料再開始 */
  if(wantStrokes() && !Strokes.tried) return void Strokes.load(6000).then(startSession);   /* 聽音補部件：教育部筆畫通常在讀取畫面已經下載（prepareThen、平板的 tablet.js）；沒經過讀取畫面時在這裡最多等 6 秒，載不到就用色塊遮擋 */
  if(state.kind !== "formal" && !goalCaps().hintUnfit?.parts && !Strokes.ready()) Strokes.load();   /* 練習的部件提示用教育部筆畫：背景下載、不等（載好之後的提示才用筆畫） */
  const c = current(), q = quizPlan(), list = selKids();
  G = {
    session: Date.now(), cfg: c, q, kids: list,
    useStrokes: wantStrokes() && Strokes.ready(),   /* 聽音補部件依筆畫畫字（整次作答一致：開始時載到了才用） */
    goal: state.goal, kind: state.kind, mode: state.mode, answer: state.answer,
    /* 前後測（A8）：只有正式評量才標；練習一律不標 */
    prepost: state.kind === "formal" ? state.prepost : "",
    limit: +state.limit, lessons: [...state.lessons],
    /* 每課考的是哪一組字（只考有教的字）；正式評量用到的字組這時鎖定 */
    ws: wsStart(state.lessons, state.kind),
    noHelp: c.noHelp, rule: c.rule || [], hints: c.hints,
    /* 每位學生這次的提示與答錯規則（進階設定的練習可以每人不同，見 data.js 的 kidCfg） */
    per: Object.fromEntries(list.map(k => { const p = kidCfg(c, k); return [k, {hints: p.hints, rule: p.rule || []}]; })),
    /* 版面：選項卡，或全課賓果卡（只在練習；正式評量、流暢性一律是選項卡，選項版面不能變） */
    choices: bingoOK(c) ? 0 : c.choices === "parts" ? PICK_MIN : +c.choices, layout: bingoOK(c) ? "bingo" : "cards", boards: {}, shared: bingoOK(c) && list.length > 1 && state.answer !== "qr",
    /* 主題（設定第 4 步學生點的，""＝不用主題）、要不要給貼紙；遊戲玩法（3-3 打怪獸：solo 自己打、coop 合作，""＝不玩） */
    theme: state.theme || "", rewards: useRewards(), game: "",
    /* 選項加注音（3-4）：只在練習，第 4 步決定；正式評量一律不加 */
    bpmf: state.kind !== "formal" && !!settings.practiceBpmf && !goalCaps().partsAnswer,   /* 聽音選部件、聽音補部件、部件拼圖的選項是部件，不加注音 */
    /* 報讀提示：練習看第 4 步，正式評量看評量設定；部件重組（4-1）沒有題目讀音，報讀會念出答案，所以一律不開 */
    read: state.goal !== "R4" && state.kind !== "formal" && settings.practiceRead !== false,   /* 正式評量不報讀（A3-10） */
    tally: Object.fromEntries(list.map(k => [k, {n:0, first:0, passed:0, secs:[], wrong:0}])),
    quitArm: false
  };
  /* 線上書寫（write-play.js）：寫字的格子；主題、貼紙照識字，主題遊戲是闖關打怪獸（第 2 步，writing-v3.md 第 7 節，write-play.js 的 gameStart、beat）；
     提示設定、答錯規則照第 4 步的書寫設定（writing.js 的 wrHintSet、wrRule），存進紀錄的「提示設定」「答錯規則」 */
  if(isWrOnline()){
    const hs = wrHintSet(), rule = wrRule();
    Object.assign(G, {wr: {...state.wr, hints: hs, mode: wrMode(), retry: wrRetry(), full: wrShowFull()}, layout: "pad", choices: 0, shared: false, bpmf: false, read: false, useStrokes: Strokes.ready(),
      per: Object.fromEntries(list.map(k => [k, {hints: hs, rule}]))});
  }
  G.game = gameFor(G); G.gameType = G.game ? (gameCard(G.theme) || {}).type || "" : "";
  /* 打怪獸的戰利品（大魚、恐龍等）開始前就決定好，打敗怪獸後就是這次的貼紙 */
  if(G.game) G.prize = Themes.drawSticker(G.theme);
  $("#play").dataset.multi = list.length > 1 ? "1" : "";   /* 多位學生：「輪到誰」放大放中間（CSS 的 data-multi） */
  G.coopSame = !!settings.coopSame;   /* 合作時全組同一張貼紙（細部設定，預設否＝各抽各的）；開始時記下來，玩到一半改設定不影響這一次 */
  applySkin(G.theme, G.kind !== "formal");
  $("#pScene").hidden = true; $("#pScene").innerHTML = ""; $("#pBody").hidden = false;
  startClockShow();
  if(G.mode === "flu"){ G.turn = 0; showScreen("#play"); showReady(); return; }
  /* 正確率模式：每位學生各抽一份題目，再交錯排成輪流順序 */
  /* 賓果卡整次只有一張、最多 36 格、一個字只有一格：同一個字出現在好幾課時只問一次（否則第二次那一格已蓋章點不了），
     每位學生最多出 36 題（否則多出來的字不在卡上） */
  /* 接力（E19，2026-11-06 維護者決定）：先抽一份題目，每位學生做一樣的字、各自重新打亂順序；
     「常錯優先」要看每位學生自己的紀錄，所以仍是各抽各的 */
  const relay = G.answer === "oneround" && q.method !== "weak" ? pickItems(list[0], q) : null;
  const lists = list.map(code => {
    const items = relay ? shuffle([...relay]) : pickItems(code, q), seen = new Set();
    return (G.layout === "bingo" ? items.filter(it => !seen.has(it.c) && seen.add(it.c)).slice(0, 36) : items).map(it => ({...it, kid:code}));
  });
  /* 接力（一人一輪，E19）：每人的題目照順序接起來（S01 全部、S02 全部…），換人時照樣出現換人畫面；
     下一位的第一題不要和上一位的最後一題同一個字（剛看到答案），能換就和他自己後面的題目對調 */
  if(G.answer === "oneround") lists.forEach((l, n) => {
    const last = n && lists[n - 1][lists[n - 1].length - 1], at = last ? l.findIndex(it => it.c !== last.c) : 0;
    if(at > 0) [l[0], l[at]] = [l[at], l[0]];
  });
  G.queue = G.shared ? (q.method === "weak" ? sharedBingoQueue(lists) : sharedBingoDraw(list, q)) : G.answer === "oneround" ? lists.flat() : interleaveLists(lists);
  G.pos = 0;
  showScreen("#play");
  const go = () => { G.started = performance.now();   /* 看說明的時間不算進右上角的計時 */
    if(G.game) return partnerOn(G) ? pickPartners(() => { G.started = performance.now(); sceneStart(nextItem); })   /* 選夥伴的時間不算進右上角的計時 */ : sceneStart(nextItem);
    nextItem(); };
  if(G.kind !== "formal") return introCard(go);
  go();
}
/* 練習開始前的說明（2026-12-09 維護者決定）：一開始出現一次「怎麼玩」，題目畫面就不再每題放說明文字（手機上很佔位置）。
   正式評量維持原本每題的說明，不加這個畫面（正式評量條件不變） */
const INTRO = {
  R4: "看拆開的部件，選出它們組成的字。",
  R5: "聽聽看，字被遮住了一塊，選出被遮住的部件。",
  R6: "聽聽看，這個字有哪些部件？全部選出來，再按「送出」。",
  R8: "聽聽看，把部件拖進字格裡對的位置。（點部件再點格子也可以）"
};
const introText = goal => G && G.wr ? WrPlay.intro() : INTRO[goal] || "聽聽看，是哪一個字？把它點出來。";   /* 線上書寫的說明在 write-play.js */
/* 字寶（2026-12-29）：ch＝抱著的字、c＝顏色（ZB_COLOR）、up＝舉手歡呼。只用在題目以外的畫面（樣子在 kid.css） */
const ZB_COLOR = {green:["#5dbb9c","#2c7a69"], blue:["#8fbdf0","#3f78bd"], yellow:["#ffc53d","#f08a24"], pink:["#f7b3a6","#d9705f"]};
function zibao(ch, c = "green", up = false, i = 0){
  const [a, b] = ZB_COLOR[c], eye = x => `<circle cx="${x}" cy="22" r="7" fill="#1f3d36"/><circle cx="${x + 2.5}" cy="19.5" r="2.3" fill="#fff"/>`;
  return `<svg class="zb" style="--i:${i}" aria-hidden="true" viewBox="-24 -36 168 194"><rect x="14" y="146" width="92" height="9" rx="4.5" fill="#1f3d36" opacity=".13"/><rect x="30" y="132" width="16" height="18" rx="7" fill="${b}"/><rect x="74" y="132" width="16" height="18" rx="7" fill="${b}"/>${
    up ? `<path d="M4 74Q-16 52 -12 14M116 74Q136 52 132 14" stroke="${b}" stroke-width="11" fill="none" stroke-linecap="round"/>` : ""}<rect width="120" height="140" rx="30" fill="${a}"/>${eye(42)}${eye(78)}<path d="${up ? "M52 26q8 11 16 0z" : "M54 27q6 6 12 0"}" stroke="#1f3d36" stroke-width="3.2" fill="${up ? "#d64534" : "none"}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="26" cy="31" r="5.5" fill="${b}" opacity=".55"/><circle cx="94" cy="31" r="5.5" fill="${b}" opacity=".55"/><rect x="16" y="42" width="88" height="88" rx="10.5" fill="#fff"/><path d="M60 48V124M22 86H98" stroke="#e6b9b1" stroke-width="1.4" stroke-dasharray="4.4 3.5"/><text x="60" y="114" font-size="74" text-anchor="middle" fill="#1f3d36">${ch}</text></svg>`;
}
const ZB_AT = {貼:"pink", 讚:"yellow"};   /* 貼紙簿、結果；其他（平板點名字的「練」）綠色 */
document.querySelectorAll("[data-zb]").forEach(el => { el.innerHTML = zibao(el.dataset.zb, ZB_AT[el.dataset.zb], el.dataset.zb === "讚"); });
function introCard(go){
  const g = GOALS.find(x => x.id === G.goal) || {};
  $("#pWho").hidden = true; $("#pProg").textContent = "";
  $("#pBody").innerHTML = `<div class="ready intro">${G.wr ? zibao("寫", "blue") : zibao("識")}<div class="introcard"><h2>${esc(g.name || "")}</h2><p class="introtxt">${esc(introText(G.goal))}</p><button class="go" id="introGo">開始</button></div></div>`;
  $("#pClock").style.visibility = "hidden";   /* 看說明時不顯示計時（按「開始」才從 0 算） */
  $("#introGo").onclick = () => { $("#pClock").style.visibility = ""; go(); }; $("#introGo").focus();
}

/* 賓果共用一張卡（E15）：卡最多 36 格、一個字只有一格，所以全隊合計最多 36 題。
   大家選的課本和生字一樣，所以全隊統一抽一次（題數是每人題數×人數，不超過 36），同一個字只留一次，再輪流分給每位學生；
   只有「常錯優先」要看每位學生自己的紀錄，改成各抽一份再合併（sharedBingoQueue：輪流各拿自己名單裡下一個還沒出現過的字） */
function sharedBingoDraw(kidCodes, q){
  const n = kidCodes.length, seen = new Set();
  const team = {...q, count: Math.min(36, q.count * n), freqN: q.freqN * n, per: new Map([...q.per].map(([k, v]) => [k, v * n]))};
  return pickItems(kidCodes[0], team).filter(it => !seen.has(it.c) && seen.add(it.c)).slice(0, 36).map((it, i) => ({...it, kid: kidCodes[i % n]}));
}
function sharedBingoQueue(lists){
  const seen = new Set(), out = [], at = lists.map(() => 0);
  for(let moved = true; moved && out.length < 36;){
    moved = false;
    lists.forEach((l, n) => {
      while(at[n] < l.length && out.length < 36){
        const it = l[at[n]++];
        if(seen.has(it.c)) continue;
        seen.add(it.c); out.push(it); moved = true; break;
      }
    });
  }
  return out;
}

/* ---------- 右上角計時 ----------
   正確率模式：顯示這次評量已經用了多久（分:秒）；流暢性模式：顯示這一回合還剩幾秒。
   練習看「畫面與聲音」的設定（預設顯示），正式評量看「評量設定」（預設不顯示）。每筆紀錄記下有沒有顯示（clock）。 */
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function startClockShow(){
  const g = G;
  g.clock = g.mode === "flu" || (g.kind === "formal" ? !!settings.clockFormal : settings.clockPractice !== false);
  g.started = performance.now();
  const el = $("#pClock"); el.hidden = !g.clock; el.textContent = ""; el.style.visibility = "";
  if(!g.clock) return;
  const tick = () => {
    if(G !== g || g.over){ el.hidden = true; return; }
    if(g.mode === "flu") el.textContent = g.round && !g.round.over ? `⏱ 剩 ${Math.max(0, Math.ceil((g.round.end - performance.now()) / 1000))} 秒` : "";
    else el.textContent = `⏱ ${mmss((performance.now() - g.started) / 1000)}`;
    setTimeout(tick, 250);
  };
  tick();
}

/* 畫上方的學生名字與進度 */
const whoHtml = code => { const k = kidBy(code); return `${Rewards.avatarHtml(code)}輪到 ${esc(k ? kidShow(k) : code)}`; };
function drawBar(it){
  /* 大家共用一張賓果卡：輪到誰改放在卡片正上方中間（newItem 畫），上方列不重複顯示 */
  const w = $("#pWho"); w.innerHTML = whoHtml(it.kid); w.hidden = sharedTurns() || (G.answer === "splitturn" && G.kids.length > 1);   /* 分區輪流：輪到的那一區自己有黃色大名字，上方不重複 */
  if(G.mode === "flu") $("#pProg").textContent = `答對 ${G.round.correct} 個`;
  else { const mine = G.queue.filter(x => x.kid === it.kid), idx = mine.indexOf(it) + 1; $("#pProg").textContent = `第 ${idx} / ${mine.length} 題`; }
}

const sharedTurns = () => G.shared && G.kids.length > 1;
function nextItem(){
  if(G.over) return;   /* 已經按「結束」了，不要再出題（避免結果畫面還在唸題目） */
  if(G.pos >= G.queue.length) return G.game && !G.wr ? sceneWin() : finish();   /* 線上書寫的最後一關在 write-play.js 的 beat 打倒 */
  const it = G.queue[G.pos], prev = G.queue[G.pos - 1];
  /* 多人輪流時，換到另一位學生先出現換人畫面 */
  if(G.kids.length > 1 && (!prev || prev.kid !== it.kid)){
    /* 分區輪流（E14）：不跳換人過場，直接亮起下一位的區；換人時只播一聲提示音（維護者 2026-10-25） */
    if(G.answer === "splitturn"){ if(prev) sfx.turn(); return newItem(it); }
    /* 大家共用一張賓果卡：不跳換人過場（卡片不會消失），只換卡片上方的名字、播換人提醒（維護者 2026-10-26） */
    if(sharedTurns()){ if(prev) turnAlert(it.kid, false); return newItem(it); }
    return turnCard(it.kid, !prev, () => newItem(it));
  }
  newItem(it);
}

/* ---------- 3-1 換人過場 ----------
   畫面中間放大頭像和大字「換 ○○」，播提示音（或依設定唸名字），停約 1.6 秒再出題，讓學生有時間換位置。
   計時從題目唸完才開始，這段停頓不會算進反應時間。正式評量、練習都一樣。 */
const TURN_MS = 1600;
function turnCard(code, first, then){
  const k = kidBy(code), name = k ? kidShow(k) : code, g = G;
  const w = $("#pWho"); w.hidden = false; w.innerHTML = whoHtml(code);
  $("#pProg").textContent = "";
  $("#pBody").innerHTML = `<div class="turncard" role="status"><div class="turnav">${Rewards.avatarHtml(code)}</div>
    <h2>${first ? `先從 ${esc(name)} 開始` : `換 ${esc(name)}`}！</h2><p class="note" style="margin:0">請 ${esc(name)} 準備好</p></div>`;
  turnAlert(code, first);
  setTimeout(() => { if(G === g && !g.over) then(); }, TURN_MS);
}
/* 換人提醒：提醒方式看「畫面與聲音」的設定，預設只有提示音，選了才唸名字 */
function turnAlert(code, first){
  const k = kidBy(code), name = k ? kidShow(k) : code, g = G;
  const style = settings.turnStyle || "chime";
  if(style === "chime" || style === "both") sfx.turn();
  /* 唸名字只用本機語音；這台電腦沒有本機中文語音時改成提示音（「唸出名字」那一種原本沒有提示音） */
  if(style === "voice" || style === "both") setTimeout(() => { if(G === g && !g.over && !speak(`${first ? "先從" : "換"}${name}`, null, null, true) && style === "voice") sfx.turn(); }, style === "both" ? 450 : 0);
}

/* ---------- 3-2 全課賓果卡（只在練習） ----------
   選的所有課要考的字一起排成賓果卡（不夠排滿就用別課的字補），聽到哪個字就點哪個。
   答對的格子蓋上學生的頭像，連成一條線（橫、直、斜）會跳出「連線！」。每位學生整次作答只有一張固定的卡，換課不會換卡。 */
const bingoOK = c => c.choices === "bingo" && !c.formal && !c.flu;
const gridFor = n => n <= 9 ? [3,3] : n <= 16 ? [4,4] : n <= 20 ? [5,4] : n <= 25 ? [5,5] : n <= 30 ? [6,5] : [6,6];
function bingoBoard(kid){
  const id = G.shared ? "shared" : kid;
  if(!G.boards[id]){
    /* 這位學生要考的字（題目最多 36 題，見 startSession）加上每一課要考的所有字 */
    const mine = G.shared ? G.queue : G.queue.filter(x => x.kid === kid);
    const own = [...new Set([...mine.map(x => x.c), ...mine.flatMap(x => testChars(x.k))])].slice(0, 36), [cols, rows] = gridFor(own.length);
    const fill = shuffle(ALL_CHARS.filter(c => !own.includes(c))).slice(0, cols * rows - own.length);
    const lines = [];
    for(let r = 0; r < rows; r++) lines.push(Array.from({length:cols}, (_, c) => r * cols + c));
    for(let c = 0; c < cols; c++) lines.push(Array.from({length:rows}, (_, r) => r * cols + c));
    if(rows === cols){ lines.push(Array.from({length:rows}, (_, i) => i * cols + i)); lines.push(Array.from({length:rows}, (_, i) => i * cols + cols - 1 - i)); }
    G.boards[id] = {cells: shuffle([...own, ...fill]), cols, rows, lines, marks:new Set(), done:new Set(), by:{}};
  }
  return G.boards[id];
}
/* 賓果卡上每個字和目標字的關係，用來記錄「錯誤類型」。
   老師專區錯誤類型的「亂猜會佔」也用它替舊紀錄的每個選項重新分類，那時用 goal 傳入紀錄當時的評量目標 */
function optType(c, x, k, goal = G && G.goal){
  if(goal === "R6") return (partsOf(c) || []).includes(x) ? "答案" : "干擾部件";   /* 聽音選部件：選項是部件，只分答案和干擾部件 */
  if(goal === "R5" || goal === "R8") return ((Parts.read(c, {from: 1}) || {parts: []}).parts).includes(x) ? "答案" : "選到干擾部件";   /* 聽音補部件：同上（紀錄實際用 makeFillOptions 的 type） */
  const b = splitKey(k)[0], [sound = "", shape = ""] = confOf(c, b) || [];
  if(x === c) return "答案";
  if(goal === "R4"){   /* 部件重組：沒有唸題目，只分形近、同部件 */
    if(shape.includes(x)) return "形近";
    if((partsOf(x) || []).some(p => (partsOf(c) || []).includes(p))) return "同部件";
    return charsOf(k).includes(x) ? "課文字" : "其他字";
  }
  if(wordOf(c, b).includes(x)) return "同詞易混";
  if(sound.includes(x)) return "同音";
  if(shape.includes(x)) return "形近";
  return charsOf(k).includes(x) ? "課文字" : "其他字";
}

/* 準備一題：組選項、畫畫面、唸題目；唸完才開始計時 */
/* 舊的 Safari（iOS 15 以前，例如 iPad Air 2，2026-10-23 維護者實測選項變很小）不支援 CSS 的 cqw、cqh：
   量出選項區的寬高交給 CSS（index.html 的 @supports not (width:1cqw)），畫面大小改變時重新量 */
const NO_CQ = !(window.CSS && CSS.supports && CSS.supports("width", "1cqw"));
const optsRO = NO_CQ && window.ResizeObserver ? new ResizeObserver(() => fitOpts()) : null;
function fitOpts(){
  const box = NO_CQ && $("#pBody .optsbox:not(.ghostbox)"), o = box && box.querySelector(".opts");
  if(!o) return;
  o.style.setProperty("--bw", box.clientWidth + "px"); o.style.setProperty("--bh", box.clientHeight + "px");
  if(optsRO){ optsRO.disconnect(); optsRO.observe(box); }
}
if(NO_CQ && !optsRO) addEventListener("resize", fitOpts);
/* 舊的 Safari：字型（例如注音字型）下載完以後沒有重新排版，選項的字會偏右、注音被切掉（2026-10-23 iPad Air 2 實測）。
   字型下載完就讓選項重新排一次 */
if(document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", () => {
  const o = $("#pBody .opts"); if(!o) return;
  o.style.display = "none"; void o.offsetHeight; o.style.display = "";
});
/* 題目欄（部件重組的部件、喇叭、累積的提示）一律放得下、不用捲動（2026-11-02 維護者要求）：
   1. 內容比題目欄高時，先把題目欄加寬（300px 起每次加 60px，最多到作答區寬度的一半；選項區跟著變小），
      加寬時提示可以並排、喇叭和字並排（index.html 的 .prompt.wide）。手機直放、分區輪流只有一欄，不加寬。
   2. 加寬到最大還放不下，再把題目欄裡的東西一起縮小（CSS 的 zoom，--fit），找出放得下的最大比例；最小縮到 0.35 倍，再放不下才捲動。
   出新提示、換題、視窗大小改變、字型下載完都重算一次（先回到 300px、不縮小，再重新找）。
   手機直放、分區輪流的題目欄高度會跟著內容變（縮小內容欄位也變矮），所以找比例時先把欄高固定在原本分到的高度 */
const FIT_MIN = 0.35, PW_MIN = 300, PW_STEP = 60;
function fitPrompt(){
  document.querySelectorAll("#pBody .prompt").forEach(pr => {
    const st = pr.parentElement, canWiden = !pr.closest(".zones") && !layoutIs("stack");   /* 上下排不加寬；左右排（含手機橫放）可以（版面模式見 index.html 開頭） */
    st.style.removeProperty("--pw"); pr.classList.remove("wide"); pr.style.height = "";
    const fits = f => { pr.style.setProperty("--fit", f); return pr.scrollHeight <= pr.clientHeight && pr.scrollWidth <= pr.clientWidth; };   /* 高和寬都要放得下（並排的喇叭和字太寬也算放不下） */
    if(fits(1)) return;
    if(canWiden){
      const max = Math.max(PW_MIN, Math.floor(st.clientWidth / 2));
      pr.classList.add("wide");
      let ok = false;
      for(let w = Math.min(max, PW_MIN + PW_STEP); ; w = Math.min(max, w + PW_STEP)){
        st.style.setProperty("--pw", w + "px");
        if((ok = fits(1)) || w >= max) break;
      }
      fitOpts(); if(G && G.goal === "R6") fitPickGrid();   /* 選項區變小了，選項重新排 */
      if(ok) return;
    }
    pr.style.height = pr.clientHeight + "px";
    let lo = FIT_MIN, hi = 1;
    for(let n = 0; n < 7; n++){ const mid = (lo + hi) / 2; if(fits(mid)) lo = mid; else hi = mid; }
    fits(lo);   /* 欄高維持固定（放開會有不到 1px 的誤差又出現捲軸），下次重算時才放開 */
  });
}
addEventListener("resize", fitPrompt);
if(document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", fitPrompt);
function newItem(it){
  if(G.wr) return WrPlay.item(it);   /* 線上書寫：寫字的格子（write-play.js） */
  const b = splitKey(it.k)[0], board = G.layout === "bingo" ? bingoBoard(it.kid) : null;
  const regroup = G.goal === "R4";   /* 目標 4-1 部件重組：看部件選字，不唸題目 */
  const pickParts = G.goal === "R6";   /* 聽音選部件：聽音，選出全部部件（複選），按「送出」才算作答 */
  const fillPart = G.goal === "R5";    /* 聽音補部件：聽音，畫面上的字被遮住一塊部件，4 選 1 */
  const puzzle = G.goal === "R8";      /* 部件拼圖：聽音，把部件拖進字格裡對的位置（點部件再點格子也可以） */
  const maskAt = fillPart ? (() => { const l = G.useStrokes && strokeMaskOf(it.c) ? maskIdxs(it.c) : fillIdxs(it.c); return l[Math.floor(Math.random() * l.length)]; })() : 0;
  lapTime(it.kid);   /* 把上一題到現在的時間記給上一位學生（結果卡片的「這次玩了多久」，多位學生輪流時每人各自算） */
  G.cur = {it, b, board, opts: board ? board.cells.map(ch => ({ch, type: optType(it.c, ch, it.k)})) : pickParts ? makePartsPickOptions(it.c, it.k) : puzzle ? makePuzzleOptions(it.c, it.k) : fillPart ? makeFillOptions(it.c, it.k, maskAt) : (regroup ? makePartsOptions : makeOptions)(it.c, it.k, G.choices),
           maskAt,
           wrong:0, firstPick:null, firstSec:null, shown:[], hintPos:0, teacher:0, reads:new Set(), t0:null, tShown:performance.now(), done:false,
           sel:[], locked:new Set(),   /* 聽音選部件：sel＝正在選的卡（第幾張）、locked＝已經確定對的卡 */
           /* 部件拼圖：ans＝每一格的答案部件（第一層）、filled＝哪幾格放好了、first＝每一格第一次放的部件、log＝每一次放（部件→第幾格，錯的加 ✗）、sel＝點選模式選到的卡 */
           pz: puzzle ? {ans: Parts.read(it.c, {from: 1}).parts, filled: [], first: {}, log: [], sel: null} : null};
  drawBar(it);
  const split = G.answer === "splitturn" && G.kids.length > 1;   /* 分區輪流：每區只有螢幕的 1/2～1/3 寬，選項一律 2 欄 */
  const nOpts = G.cur.opts.length;
  const cols = board ? board.cols : split || (!pickParts && G.choices === 4) ? 2 : 3, rows = board ? board.rows : Math.ceil(nOpts / cols);
  const stampOf = i => `<span class="stamp2" aria-hidden="true">${Rewards.avatarHtml(board.by[i] || it.kid)}</span>`;   /* 共用一張卡時，每一格蓋答對那位學生的頭像 */
  const cellClass = i => !board ? "" : board.marks.has(i) ? ` marked${[...board.done].some(L => board.lines[L].includes(i)) ? " win" : ""}` : "";
  const stageHtml = `<div class="stage">
      <div class="prompt${pickParts ? " pick" : ""}${fillPart ? " fill" : ""}${puzzle ? " puzzle" : ""}">
        ${fillPart ? maskedCharHtml(it.c, maskAt) : ""}
        ${puzzle ? puzzleBoardHtml(it.c) : ""}
        ${regroup ? `<div class="pieces big" aria-label="拆開的部件">${regroupHtml(it.c)}</div>
        ${G.kind === "formal" ? `<span class="note" style="margin:0">這些部件組成哪一個字？</span>` : ""}`
        : `<button class="speaker"${speakerStyle()} id="speaker" aria-label="再聽一次">${speakerSvg()}</button>
        ${G.kind === "formal" ? `<span class="note" style="margin:0">${pickParts ? `聽聽看，這個字有哪些部件？全部選出來，再按「送出」` : fillPart ? `聽聽看，被遮住的是哪一個部件？` : puzzle ? `聽聽看，把部件拖進字格裡對的位置（點部件再點格子也可以）` : "聽聽看，是哪一個字？"}</span>` : ""}
        ${pickParts ? `<div class="submitrow"><button class="submit" id="submitParts" disabled>送出</button><span class="note" id="pickNote" style="margin:0" aria-live="polite"></span></div>` : ""}`}
        <div class="hintbox" id="hintbox" aria-live="polite"></div>
      </div>
      <div class="optsbox"><div class="opts ${board ? "bingo" : ""}${puzzle ? " pzopts" : ""}" style="--cols:${cols};--rows:${rows}">
        ${G.cur.opts.map((o, i) => `<button class="opt-big${cellClass(i)}${G.bpmf ? " bpmf" : ""}" data-i="${i}" ${board && board.marks.has(i) ? "disabled" : ""}><span class="och">${o.src ? partSvgHtml(o.src, o.ch) : esc(G.bpmf ? Bpmf.char(o.ch, b) : o.ch)}</span>${board && board.marks.has(i) ? stampOf(i) : ""}</button>`).join("")}
      </div></div>
    </div>`;
  /* 分區輪流（E14）：每位學生一區並排，輪到的那一區亮起、有題目和選項，其他區變暗、選項只剩空框。
     每區大小固定，換人時學生不用換位置看；其他區只留名字和進度，讓等待的人知道自己還要做幾題 */
  const zoneHtml = code => {
    const k = kidBy(code), mine = G.queue.filter(x => x.kid === code), on = code === it.kid;
    const idx = on ? mine.indexOf(it) + 1 : mine.filter(x => G.queue.indexOf(x) < G.pos).length;
    const head = `<div class="zhead">${Rewards.avatarHtml(code)}<b>${esc(k ? kidShow(k) : code)}</b><span>${on ? `第 ${idx} / ${mine.length} 題` : `已做 ${idx} / ${mine.length} 題`}</span></div>`;
    if(on) return `<section class="zone on" aria-current="true">${head}${stageHtml}</section>`;
    return `<section class="zone wait">${head}<div class="stage"><div class="prompt"><span class="zwait">等一下</span></div>
      <div class="optsbox ghostbox"><div class="opts" style="--cols:${cols};--rows:${rows}">${Array.from({length:nOpts}, () => `<span class="opt-ghost"></span>`).join("")}</div></div></div></section>`;
  };
  const banner = sharedTurns() ? `<div class="turnbanner" role="status"><div class="who">${whoHtml(it.kid)}</div></div>` : "";
  $("#pBody").innerHTML = `${banner}${split ? `<div class="zones" style="--n:${G.kids.length}">${G.kids.map(zoneHtml).join("")}</div>` : stageHtml}
    ${G.mode === "flu" || TABLET || (G.kind !== "formal" && !settings.practiceHintBar) ? "" : `<div class="tbar" data-side="${settings.hintSide === "left" ? "left" : "right"}"><span>老師提示紀錄</span>${TEACHER_BTNS.map(([lv, t]) => `<button class="chip" data-t="${lv}">${t}</button>`).join("")}</div>`}`;
  fitOpts(); fitPrompt();
  if(pickParts){ fitPickGrid(); requestAnimationFrame(fitPickGrid); }
  if(puzzle) puzzleBind();
  else $("#pBody").querySelectorAll(".opt-big").forEach(btn => btn.onclick = () => pickParts ? togglePart(+btn.dataset.i, btn) : pick(+btn.dataset.i, btn));
  if(pickParts) $("#submitParts").onclick = submitParts;
  if(!regroup) $("#speaker").onclick = () => speak(promptOf(it));
  $("#pBody").querySelectorAll("[data-t]").forEach(btn => btn.onclick = () => {
    G.cur.teacher = Math.max(G.cur.teacher, +btn.dataset.t); btn.classList.add("on");
  });
  if(regroup){ G.cur.t0 = performance.now(); return; }   /* 部件重組沒有唸題目：畫面出現就開始計時 */
  const startClock = () => { if(G && G.cur && G.cur.it === it && !G.cur.t0) G.cur.t0 = performance.now(); };
  speak(promptOf(it), startClock);
  setTimeout(startClock, 6000);   /* 萬一這台電腦沒有語音，6 秒後也開始計時 */
}

/* 學生點了一個選項 */
function pick(i, btn){
  const cur = G.cur;
  if(!cur || cur.done || btn.disabled) return;
  /* 正式評量（正確率模式）：新的一題出現後 0.7 秒內不收點選，免得學生連點太快，把下一題的答案也點到（維護者 2026-10-25） */
  if(G.kind === "formal" && G.mode !== "flu" && performance.now() - cur.tShown < 700) return;   /* 流暢性要連續快點，不鎖 */
  const o = cur.opts[i], sec = Math.round((performance.now() - (cur.t0 || cur.tShown)) / 100) / 10;
  if(cur.firstPick === null){ cur.firstPick = o; cur.firstSec = sec; }
  /* 練習的選項卡：答對、答錯在選項右上角跳出大大的綠勾、紅叉。
     正式評量不回饋對錯（A3-7、A3-8，2026-10-25）：不變色、不搖動、沒有動畫、沒有對錯音效，選了的選項只是淡淡標示 */
  const fb = G.kind !== "formal";
  if(fb && G.layout === "cards") btn.classList.add("fx");
  if(o.type === "答案"){
    if(fb){ btn.classList.add("right"); btn.insertAdjacentHTML("beforeend", BURST); sfx.right(); } else btn.classList.add("picked");
    if(cur.board) bingoMark(i);
    return endItem(true, sec);
  }
  cur.wrong++;
  if(fb){ btn.classList.add("wrong", "shake"); sfx.wrong(); } else btn.classList.add("picked");
  btn.disabled = true;
  if(G.mode === "flu" || G.noHelp) return endItem(false, null);
  const act = G.per[cur.it.kid].rule[cur.wrong - 1] || "free";   /* 規則沒寫到的次數：不處理，讓學生自己點（答案選項一直都在） */
  if(act === "next") showNextHint();
  if(act === "reveal") reveal();
}

/* 聽音選部件：把選項排成「卡片最大」的行列數（2026-10-31 維護者反映分區作答時選項太小、下方版面沒填滿）。
   選項 6～7 張，區的寬高每次不一樣（學生人數、螢幕大小），所以畫好之後量選項區，從 1 欄到全部一欄一欄試，取每張卡邊長最大的行列數 */
function fitPickGrid(){
  if(!G || G.goal !== "R6" || !G.cur) return;
  const box = $("#pBody .optsbox:not(.ghostbox)"); if(!box) return;
  const n = G.cur.opts.length, w = box.clientWidth, h = box.clientHeight, gap = 16;
  if(!w || !h) return;
  let best = null;
  for(let c = 1; c <= n; c++){
    const r = Math.ceil(n / c), cell = Math.min((w - (c - 1) * gap) / c, (h - (r - 1) * gap - 10) / r);
    if(!best || cell > best.cell + 0.5) best = {c, r, cell};
  }
  $("#pBody").querySelectorAll(".opts").forEach(o => { o.style.setProperty("--cols", best.c); o.style.setProperty("--rows", best.r); });
}
window.addEventListener("resize", () => { if(G && G.goal === "R6") fitPickGrid(); });

/* 聽音選部件（R6，2026-10-31）：點一下選取、再點一下取消；按「送出」才算作答；全部選對才算對（維護者 2026-10-31 決定）。
   送出後：選對的卡鎖住（綠色）、選錯的卡（干擾部件，或同一個部件選太多張）打叉不能再選，學生繼續選剩下的再送出；答錯規則照現有的（提示、顯示答案）。
   紀錄：第一次送出的結果記在 firstPick、firstCorrect、errorType（少選、選到干擾部件）；最後送出的選擇記在 pickSet，這題的答案記在 answerSet（見 endItem）。
   聽音選部件先只開放練習（設定第 1 步擋住正式評量），所以一律有對錯回饋。 */
const answerParts = () => G.cur.opts.filter(o => o.type === "答案").map(o => o.ch);
function togglePart(i, btn){
  const cur = G.cur;
  if(!cur || cur.done || btn.disabled || cur.locked.has(i)) return;
  const at = cur.sel.indexOf(i);
  if(at >= 0){ cur.sel.splice(at, 1); btn.classList.remove("sel", "pop"); btn.setAttribute("aria-pressed", "false"); sfx.tap(false); }
  else { cur.sel.push(i); btn.classList.add("sel"); btn.setAttribute("aria-pressed", "true"); sfx.tap(true); btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop"); }   /* 選取時彈一下 */
  const go = $("#submitParts"); if(go) go.disabled = !cur.sel.length;
}
function submitParts(){
  const cur = G.cur;
  if(!cur || cur.done || !cur.sel.length) return;
  sfx.send();
  const sec = Math.round((performance.now() - (cur.t0 || cur.tShown)) / 100) / 10;
  const left = {};
  answerParts().forEach(p => left[p] = (left[p] || 0) + 1);
  cur.locked.forEach(i => left[cur.opts[i].ch]--);
  const good = [], bad = [];
  for(const i of cur.sel){ const p = cur.opts[i].ch; if(left[p] > 0){ left[p]--; good.push(i); } else bad.push(i); }
  const miss = Object.values(left).reduce((a, n) => a + n, 0), ok = !bad.length && !miss;
  const card = i => $(`#pBody .opt-big[data-i="${i}"]`);
  cur.final = [...cur.locked, ...cur.sel];   /* 這次送出後，畫面上選的全部（記進 pickSet） */
  if(cur.firstPick === null){ cur.firstPick = {ch: cur.sel.map(i => cur.opts[i].ch).join(""), type: ok ? "答案" : bad.length ? "選到干擾部件" : "少選"}; cur.firstSec = sec; }
  good.forEach(i => { const b = card(i); b.classList.remove("sel"); b.classList.add("right", "fx"); b.disabled = true; cur.locked.add(i); });
  cur.sel = [];
  if(ok){ card(good[good.length - 1]).insertAdjacentHTML("beforeend", BURST); sfx.right(); return endItem(true, sec); }
  cur.wrong++;
  bad.forEach(i => { const b = card(i); b.classList.remove("sel"); b.classList.add("wrong", "fx", "shake"); b.disabled = true; });
  sfx.wrong();
  const go = $("#submitParts"); if(go) go.disabled = true;
  const note = $("#pickNote"); if(note) note.textContent = bad.length ? (miss ? "打叉的不是這個字的部件，再選選看" : "多選了不是這個字的部件（打叉的）") : `還有 ${miss} 個部件沒選到`;
  /* 答案部件都選到了、但多選了干擾部件：沒有東西可以再選，這題算錯，直接進下一題（不然「送出」按不了，會卡住；維護者 2026-10-31） */
  if(!miss) return endItem(false, null);
  if(G.mode === "flu" || G.noHelp) return endItem(false, null);
  const act = G.per[cur.it.kid].rule[cur.wrong - 1] || "free";
  if(act === "next") showNextHint();
  if(act === "reveal") reveal();
}

/* 部件拼圖（R8，2026-12-07 維護者提出；設計見 docs/design/parts-puzzle.md）
   字格：照教育部筆畫，第一層每一塊部件的位置畫一個虛線框（框＝那幾筆的外框）；放對了那幾筆就出現在框裡（照原本在字裡的位置、大小，每塊不同顏色），
   全部放好後變成單色的完整字。框重疊（包圍字）時，小的框在上面，拖到裡面那塊的位置就是放進小框。
   操作：拖拉部件卡到框裡；或點部件卡（框起來）再點框（動作控制比較弱、拖不準的學生也能作答）。
   放錯（干擾部件，或對的部件放到別的框）：卡片搖一下彈回；干擾部件打叉、不能再用；答錯規則照現有的（提示、顯示答案）。只開放練習，一律有回饋。
   紀錄（endItem）：answerSet＝每一格的答案部件、placeFirst＝每一格第一次放的部件（沒放過空白）、dropLog＝每一次放的順序（部件→第幾格，錯的加 ✗）；
   第一次放錯就記在 firstPick（錯誤類型「放錯位置」或「選到干擾部件」），全部放對前沒有錯過才算第一次就對 */
const PZ_PAD = 10, PZ_INSET = 7;
const PZ_TINT = ["#eef5fc", "#fdf8e6", "#eef8f0"];   /* 字形尺的淡藍、淡黃、淡綠（同 shared/ruler-cell.js 的 TINT，生字簿、考卷看到的顏色） */
/* 每一格的範圍（教育部筆畫座標 0～512）：2026-12-07 起優先用字形尺的分區（shared/ruler.js 的 RULER，經 RulerCell.blocks；生字簿、寫字考卷同一種分法，維護者決定），
   要字形尺有這個字、分區塊數＝第一層部件數，而且每一塊部件的中心都在對應的分區裡（順序對得上）；不然用那幾筆的外框（原本的做法） */
function puzzleRects(c, sp){
  const bx = sp.p.map(d => Strokes.box(d));
  const bl = typeof RULER !== "undefined" && RULER[c] && typeof RulerCell !== "undefined" ? RulerCell.blocks(c, true) : null;
  const fits = bl && bl.length === bx.length && bx.every(([x0, y0, x1, y1], i) => { const [l, t, w, h] = bl[i], cx = (x0 + x1) / 1024, cy = (y0 + y1) / 1024; return cx >= l && cx <= l + w && cy >= t && cy <= t + h; });
  if(fits) return {ruler: true, rects: bl.map(([l, t, w, h], i) => ({i, x0: l * 512 + PZ_INSET, y0: t * 512 + PZ_INSET, x1: (l + w) * 512 - PZ_INSET, y1: (t + h) * 512 - PZ_INSET}))};
  return {ruler: false, rects: bx.map(([x0, y0, x1, y1], i) => ({i, x0: x0 - PZ_PAD, y0: y0 - PZ_PAD, x1: x1 + PZ_PAD, y1: y1 + PZ_PAD}))};
}
function puzzleBoardHtml(c){
  const sp = strokeMaskOf(c); if(!sp) return "";
  const {ruler, rects} = puzzleRects(c, sp);
  rects.sort((u, v) => (v.x1 - v.x0) * (v.y1 - v.y0) - (u.x1 - u.x0) * (u.y1 - u.y0));   /* 大的先畫，小的（包圍字裡面那一塊）在上面 */
  return `<div class="pzboard${ruler ? " ruler" : ""}" role="group" aria-label="字格：把部件放到對的位置"><svg class="pzsvg" viewBox="0 0 512 512">
    ${ruler ? "" : `<path class="pzguide" d="M256 0V512M0 256H512"/>`}
    ${rects.map(r => `<rect class="pzslot" data-s="${r.i}" x="${r.x0}" y="${r.y0}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}" rx="14"${ruler ? ` style="--tint:${PZ_TINT[r.i % PZ_TINT.length]}"` : ""} role="button" aria-label="第 ${r.i + 1} 格"/>`).join("")}
    ${sp.p.map((d, i) => `<path class="pzpart" data-s="${i}" d="${d}" style="--pc:${ASM_COLORS[i % ASM_COLORS.length]}"/>`).join("")}
  </svg></div>`;
}
const pzRoot = () => $("#pBody .zone.on") || $("#pBody");
const pzCard = i => pzRoot().querySelector(`.opt-big[data-i="${i}"]`);
function puzzleBind(){
  const root = pzRoot();
  root.querySelectorAll(".opt-big").forEach(btn => btn.onpointerdown = e => puzzleDown(e, btn));
  root.querySelectorAll(".pzslot").forEach(r => r.onclick = () => { const cur = G.cur; if(cur && cur.pz && cur.pz.sel !== null) puzzleDrop(cur.pz.sel, +r.dataset.s); });
}
function puzzleSelect(i){
  const cur = G.cur, was = cur.pz.sel;
  if(was !== null){ const b = pzCard(was); if(b){ b.classList.remove("sel"); b.setAttribute("aria-pressed", "false"); } }
  cur.pz.sel = was === i ? null : i;
  if(cur.pz.sel !== null){ const b = pzCard(i); b.classList.add("sel"); b.setAttribute("aria-pressed", "true"); }
  pzRoot().querySelector(".pzboard")?.classList.toggle("picking", cur.pz.sel !== null);
  sfx.tap(cur.pz.sel !== null);
}
/* 拖拉：按下去移動超過 8px 才算拖（不然當作點一下）；拖的時候卡片的筆畫跟著手指走，放開時看底下是哪一格 */
function puzzleDown(e, btn){
  const cur = G.cur; if(!cur || cur.done || btn.disabled) return;
  e.preventDefault();
  const i = +btn.dataset.i, sx = e.clientX, sy = e.clientY, src = btn.querySelector(".och").getBoundingClientRect();
  let ghost = null;
  const move = ev => {
    if(!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8){
      ghost = document.createElement("div"); ghost.className = "pzghost"; ghost.innerHTML = btn.querySelector(".och").innerHTML;
      ghost.style.width = src.width + "px"; ghost.style.height = src.height + "px"; document.body.appendChild(ghost); btn.classList.add("lifted");
    }
    if(ghost) ghost.style.transform = `translate(${ev.clientX - src.width / 2}px,${ev.clientY - src.height / 2}px)`;
  };
  const up = ev => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    if(!ghost){ if(ev.type === "pointerup") puzzleSelect(i); return; }
    const hit = ev.type === "pointerup" && document.elementsFromPoint(ev.clientX, ev.clientY).find(el => el.classList && el.classList.contains("pzslot") && pzRoot().contains(el));
    const ok = hit ? puzzleDrop(i, +hit.dataset.s) : false;
    btn.classList.remove("lifted");
    if(ok){ ghost.remove(); return; }
    /* 沒放對：飛回原本的卡片再消失 */
    const back = btn.querySelector(".och").getBoundingClientRect();
    ghost.style.transition = "transform .3s ease-in"; ghost.style.transform = `translate(${back.left}px,${back.top}px)`;
    setTimeout(() => ghost.remove(), 320);
  };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
}
/* 把第 i 張卡放進第 s 格；放對回傳 true */
function puzzleDrop(i, s){
  const cur = G.cur; if(!cur || cur.done || !cur.pz) return false;
  const o = cur.opts[i], btn = pzCard(i), pz = cur.pz;
  if(!o || !btn || btn.disabled || pz.filled[s]) return false;
  const sec = Math.round((performance.now() - (cur.t0 || cur.tShown)) / 100) / 10;
  if(!(s in pz.first)) pz.first[s] = o.ch;
  const ok = o.type === "答案" && partKey(o.ch) === partKey(pz.ans[s]);
  pz.log.push(`${o.ch}→${s + 1}${ok ? "" : "✗"}`);
  if(pz.sel !== null) puzzleSelect(pz.sel);   /* 取消點選 */
  if(ok){
    pz.filled[s] = true;
    pzRoot().querySelector(`.pzpart[data-s="${s}"]`)?.classList.add("on");
    pzRoot().querySelector(`.pzslot[data-s="${s}"]`)?.classList.add("filled");
    btn.disabled = true; btn.classList.add("used");
    if(pz.ans.every((_, j) => pz.filled[j])){
      if(cur.firstPick === null){ cur.firstPick = {ch: pz.ans.join(""), type: "答案"}; cur.firstSec = sec; }
      sfx.right(); endItem(true, sec);
    } else sfx.tap(true);
    return true;
  }
  cur.wrong++;
  if(cur.firstPick === null){ cur.firstPick = {ch: o.ch, type: o.type === "答案" ? "放錯位置" : "選到干擾部件"}; cur.firstSec = sec; }
  sfx.wrong();
  btn.classList.remove("shake"); void btn.offsetWidth; btn.classList.add("shake", "fx");
  if(o.type !== "答案"){ btn.classList.add("wrong"); btn.disabled = true; }
  const act = G.per[cur.it.kid].rule[cur.wrong - 1] || "free";
  if(act === "next") showNextHint();
  if(act === "reveal") reveal();
  return false;
}

/* 賓果卡蓋章、檢查有沒有新的連線 */
function bingoMark(i){
  const B = G.cur.board;
  B.marks.add(i); B.by[i] = G.cur.it.kid;
  const fresh = B.lines.map((L, n) => n).filter(n => !B.done.has(n) && B.lines[n].every(x => B.marks.has(x)));
  if(!fresh.length) return;
  fresh.forEach(n => { B.done.add(n); B.lines[n].forEach(x => { const el = $(`#pBody .opt-big[data-i="${x}"]`); if(el) el.classList.add("win"); }); });
  G.cur.line = true;
  const ban = document.createElement("div"); ban.className = "bbanner"; ban.textContent = fresh.length > 1 ? `連成 ${fresh.length} 條線！` : "連線！";
  $("#play").appendChild(ban); setTimeout(() => ban.remove(), 1700);
  setTimeout(() => sfx.fanfare(), 250);
}

/* 依提示順序顯示下一個「有資料」的提示 */
function showNextHint(){
  const cur = G.cur, hints = G.per[cur.it.kid].hints;
  while(cur.hintPos < hints.length){
    const id = hints[cur.hintPos++], html = hintHtml(id, cur.it.c, cur.b);
    if(!html) continue;
    cur.shown.push(id);
    $("#hintbox").insertAdjacentHTML("beforeend", html);
    /* 報讀：按小喇叭念出完整語詞（例如「努力的努」）或整句，並記下按過哪一種 */
    $("#hintbox").querySelectorAll(`[data-read="${id}"]`).forEach(btn => btn.onclick = () => {
      if(cur.done) return;
      cur.reads.add(id); speak(id === "word" ? sayOf(cur.it.c, cur.b) : Bpmf.sayText(sentOf(cur.it.c, cur.b)));
    });
    fitPrompt();   /* 提示多了也放得下，不用捲動 */
    return;
  }
}

/* 顯示答案並唸一次，這題記為沒通過 */
function reveal(){
  const cur = G.cur;
  if(G.goal === "R6"){   /* 聽音選部件：全部答案部件都框起來 */
    cur.final = cur.final || [...cur.locked, ...cur.sel];
    cur.opts.forEach((o, i) => { if(o.type === "答案"){ const b = $(`#pBody .opt-big[data-i="${i}"]`); if(b) b.classList.add("show"); } });
    speak(promptOf(cur.it));
    return endItem(false, null, true);
  }
  if(G.goal === "R8" && cur.pz){   /* 部件拼圖：還沒放的格子直接把部件畫出來，答案的卡框起來 */
    pzRoot().querySelectorAll(".pzpart").forEach(p => p.classList.add("on", "shown"));
    cur.opts.forEach((o, i) => { if(o.type === "答案"){ const b = pzCard(i); if(b && !b.disabled) b.classList.add("show"); } });
    speak(promptOf(cur.it));
    return endItem(false, null, true);
  }
  const i = cur.opts.findIndex(o => o.type === "答案");
  const btn = $(`#pBody .opt-big[data-i="${i}"]`); if(btn) btn.classList.add("show");
  speak(promptOf(cur.it));
  endItem(false, null, true);
}

/* 部件題答對：R4、R6 跳出生字卡，R5 揭開遮擋；停 2 秒，只在練習的正確率模式（規則見 literacy-play.md「部件題答對跳出正確的生字」） */
const CHARPOP_GOALS = ["R4", "R5", "R6", "R8"], CHARPOP_MS = 2000;
function charPop(c){
  if(!CHARPOP_GOALS.includes(G.goal) || G.kind === "formal" || G.mode === "flu") return false;
  const pr = $("#pBody .zone.on .prompt") || $("#pBody .prompt"); if(!pr) return false;
  const mc = G.goal === "R5" && pr.querySelector(".maskedchar");
  if(mc){ mc.classList.add("revealed"); mc.setAttribute("aria-label", `答對了，是「${c}」`); return true; }
  /* 部件拼圖：字格裡已經拼好了，各塊的顏色變成單色的完整字（2026-12-07） */
  const pzb = G.goal === "R8" && pr.querySelector(".pzboard");
  if(pzb){ pzb.classList.add("done"); pzb.setAttribute("aria-label", `答對了，是「${c}」`); return true; }
  /* 字卡蓋在題目欄上；分區輪流、上下排（手機、平板直放）的題目欄太矮，蓋住整個作答區 */
  const st = pr.parentElement, box = pr.closest(".zones") || getComputedStyle(st).gridTemplateColumns.split(" ").length < 2 ? st : pr, w = box.offsetWidth, h = box.offsetHeight;
  const el = document.createElement("div");
  el.className = "charpop"; el.setAttribute("role", "status"); el.setAttribute("aria-label", `答對了，是「${c}」`);
  el.style.cssText = `left:${box === st ? 0 : pr.offsetLeft}px;top:${box === st ? 0 : pr.offsetTop}px;width:${w}px;height:${h}px;--ps:${Math.max(80, Math.min(w, h) * 0.62)}px`;
  /* 有教育部筆畫的字用筆畫畫（2026-12-09 維護者用手機發現楷書字偏下：楷書字型上下留白不對稱，手機上更明顯）；
     照筆畫資料原本的方格位置畫（同部件重組拼回字），不放大成一樣大，位置不受字型影響。部件重組另外在 assemblePop 換成會飛的部件 */
  const whole = Strokes.ready() && Strokes.whole(c);   /* 所有裝置都用筆畫畫字（2026-12-09 維護者決定）：楷書字型的字偏下，用筆畫才置中；筆畫沒載到才用字型 */
  el.innerHTML = whole ? `<span class="pch pstk">${Strokes.svg(whole, {cls:"pchsvg", tf:`matrix(${.86 / 512} 0 0 ${.86 / 512} .07 .07)`, label:c})}</span>` : `<span class="pch">${esc(c)}</span>`;
  st.appendChild(el);
  return G.goal === "R4" && assemblePop(c, el, pr) || true;
}
/* 部件重組練習答對：部件從部件卡飛回它在字裡的位置（每塊不同顏色），拼好後變成單色的完整字（2026-12-07 維護者選的做法，同給教育部的附件五）。
   部件用教育部筆畫（regroupStrokes，和部件卡同一份），每塊照原本的座標畫在字格裡，所以拼回去的位置、大小就是它在字中的樣子；
   照書寫順序一塊一塊飛（2026-12-07 維護者決定）：每塊比前一塊晚 ASM_GAP 毫秒出發、飛 ASM_FLY 毫秒，全部到位後變單色 0.4 秒；
   字卡至少停 CHARPOP_MS（2 秒），部件多的字（例如齊 5 塊）停到拼好再多 0.5 秒（回傳要停幾毫秒）。
   沒有筆畫的字照舊是楷書字卡；系統設定「減少動態效果」時直接顯示拼好的字 */
const ASM_GAP = 300, ASM_FLY = 600;
const ASM_COLORS = ["#2f7fd0", "#e07b28", "#2a9d6b", "#a259c4", "#d64b6a", "#8a7a1c"];
function assemblePop(c, el, pr){
  const d = regroupStrokes(c); if(!d) return;
  const card = el.querySelector(".pch");
  card.classList.add("asm"); card.textContent = "";
  card.innerHTML = d.map((p, i) => `<svg class="asmp" viewBox="0 0 512 512" aria-hidden="true" style="--pc:${ASM_COLORS[i % ASM_COLORS.length]}"><path d="${p}"/></svg>`).join("");
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){ card.classList.add("ink"); return 0; }
  const parts = [...card.querySelectorAll(".asmp")];
  const rg = Strokes.ranges(c, 2) || parts.map((_, i) => [i]);
  const order = parts.map((_, i) => i).sort((a, b) => Math.min(...rg[a]) - Math.min(...rg[b]));   /* 書寫順序：每塊第一筆的先後 */
  order.forEach((i, k) => { parts[i].style.transitionDelay = `${k * ASM_GAP}ms`; parts[i].style.opacity = "0"; });
  parts.forEach((s, i) => {
    const t = pr.querySelector(`.ptile.pstk[data-i="${i}"] path`); if(!t) return;
    const a = s.querySelector("path").getBoundingClientRect(), b = t.getBoundingClientRect(), r = s.getBoundingClientRect();
    if(!a.width || !b.width) return;
    const k = Math.max(b.width, b.height) / Math.max(a.width, a.height);
    s.style.transformOrigin = `${a.left - r.left}px ${a.top - r.top}px`;
    s.style.transform = `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${k})`;
  });
  card.getBoundingClientRect();   /* 先排版好起點，再加上動畫回到原位 */
  requestAnimationFrame(() => { card.classList.add("go"); parts.forEach(s => { s.style.transform = ""; s.style.opacity = ""; }); });
  const done = (parts.length - 1) * ASM_GAP + ASM_FLY;
  setTimeout(() => { parts.forEach(s => s.style.transitionDelay = "0ms"); card.classList.add("ink"); }, done + 150);
  return Math.max(CHARPOP_MS, done + 150 + 400 + 500);
}

/* 一題結束：存紀錄，然後進下一題 */
function endItem(passed, correctSec, revealed){
  const cur = G.cur; cur.done = true;
  const popped = passed && !cur.wr && charPop(cur.it.c);   /* 答對跳出正確的生字（見上方 charPop）；線上書寫已經看過標準字，不跳 */
  $("#pBody").querySelectorAll(".opt-big").forEach(b => b.disabled = true);
  const it = cur.it, [b, n] = splitKey(it.k), k = kidBy(it.kid) || {};
  const sysLevel = Math.max(0, ...cur.shown.map(id => HINT_LEVEL[id]));
  const rec = {
    place: TABLET && TABLET.h ? "home" : "",   /* 作答地點：回家學習單（tablet.js 的 h:1）記 home，其他不記（空白＝學校） */
    fmt: RECORD_FORMAT, device: deviceType(),   /* 紀錄格式版本、作答的裝置類型（見 data.js） */
    session: G.session, at: new Date().toISOString(), kid: it.kid, kidName: k.name || "",
    grade: k.code ? kidGrade(k) : "", studyGrade: k.code ? studyGrade(k) : "",
    kind: G.kind, goal: G.goal, mode: G.mode, answer: G.answer, method: G.q.method,
    timeLimit: G.mode === "flu" ? G.limit : "", book: b, bookName: bookName(b), lesson: n,
    char: it.c, word: wordOf(it.c, b), boost: !!it.boost,
    choices: cur.opts.length, options: cur.opts.map(o => o.ch).join(""),
    firstPick: cur.firstPick ? cur.firstPick.ch : "", firstCorrect: !!cur.firstPick && cur.firstPick.type === "答案",
    errorType: cur.firstPick && cur.firstPick.type !== "答案" ? cur.firstPick.type : "",
    passed, revealed: !!revealed, wrongCount: cur.wrong, crossed: cur.wrong,
    hintLevel: Math.max(sysLevel, cur.teacher), hints: cur.shown.map(hintName).join("、"),
    teacherPrompt: cur.teacher ? TEACHER_BTNS.find(t => t[0] === cur.teacher)[1] : "",
    firstSec: cur.firstSec, correctSec: passed ? correctSec : null,
    prepost: G.prepost, daysAfter: daysAfterEnd(key(b,n), it.kid),   /* 前後測；教學後天數（教學結束當天＝0） */
    planId: "", planVer: "", rphase: "",   /* 研究計畫代號、版本、研究時期（研究計畫做出來前都是空白，A8 第 6、17 點） */
    /* 當時的條件（研究用的進階分析會用到）：提示設定、答錯規則用代碼存，Excel 再翻成中文 */
    hintSet: G.per[it.kid].hints.join(","), rule: G.noHelp ? "none" : G.per[it.kid].rule.join(","), layout: G.layout,
    theme: G.theme, game: G.game, gameType: G.gameType, reward: "", rewardCode: "", bpmf: !!G.bpmf,   /* 抽到的貼紙：文字和代號（做完時由 collect.js 的 drawStickers 填）*/
    read: !!G.read, readUsed: [...cur.reads].map(id => ({word:"語詞", sent:"句子"})[id]).join("、"),   /* 報讀：這次有沒有開、這題按了哪幾種提示的喇叭 */
    fontScale: settings.fontScale, rate: settings.rate, sfx: settings.sfx,
    clock: !!G.clock,                      /* 作答時右上角有沒有顯示計時 */
    /* 聽音選部件（R6，2026-10-31）：這題的答案部件、最後送出的選擇（部件，空格分開，重複照寫）、答案部件取自第幾層（部件資料之後會改，所以記當時的） */
    /* 聽音補部件（R5，2026-10-31）：被遮的部件記在 answerSet、取自第 1 層，另記被遮的是第幾塊、字的結構（結構之後老師會改，所以記當時的） */
    ...(G.goal === "R5" ? {answerSet: cur.opts.find(o => o.type === "答案").ch, partsLayer: 1, maskIdx: cur.maskAt, maskStruct: Parts.struct(it.c)} : {}),
    /* 部件拼圖（R8，2026-12-07）：每一格的答案部件（第一層，照格子順序）、每一格第一次放的部件、每一次放的順序（只加新欄位，A8 第 24 點） */
    ...(G.goal === "R8" && cur.pz ? {answerSet: cur.pz.ans.join(" "), partsLayer: 1, placeFirst: cur.pz.ans.map((_, s) => cur.pz.first[s] || "").join(" "), dropLog: cur.pz.log.join(" ")} : {}),
    ...(G.goal === "R6" ? {answerSet: answerParts().join(" "), pickSet: (cur.final || [...cur.locked, ...cur.sel]).map(i => cur.opts[i].ch).join(" "), partsLayer: (Parts.read(it.c, {from: 2}) || {}).layer || ""} : {}),
    ...G.ws[it.k],   /* 只考有教的字：ws＝第幾組（""＝整課，"p"＝練習自己點的）、wsChars＝這課考的字、wsAll＝整課幾個字 */
    /* 線上書寫（2026-12-21）：沒有選項，第一次就答對、答錯次數、用到的提示照寫字的意思，另加寫字的欄位（write-play.js 的 rec，records.md「寫字紀錄」） */
    ...(cur.wr ? WrPlay.rec(cur) : {})
  };
  saveRecord(rec);
  /* 打怪獸：做完幾題、前進幾格（練習＝第一次就答對的題數；正式評量維持原本「每題都前進」，等 A3 討論） */
  if(G.game){ G.doneN++;
    /* 線上書寫的闖關打怪獸（4-4 C）：每個字都打得到，打掉這個字的愛心數 */
    if(cur.wr){ const h = WrPlay.damage(cur); G.hits += h; G.blockHits += h; }
    else if(rec.firstCorrect || G.kind === "formal"){ G.hits++; G.blockHits++; } }
  const t = G.tally[it.kid];
  t.n++; if(cur.wr ? WrPlay.firstOk(cur, rec) : rec.firstCorrect) t.first++;   /* 線上書寫：結果畫面照學生看到的對錯算，紀錄不變 */
  if(passed){ t.passed++; t.secs.push(correctSec); } else t.wrong++;
  if(G.mode === "flu"){
    if(rec.firstCorrect) G.round.correct++; else G.round.wrong++;
    $("#pProg").textContent = `答對 ${G.round.correct} 個`;
    /* 只接著出「這一回合」的下一題：回合結束後換下一位很快按開始時，不會多出一題到別人的回合 */
    const g = G, rd = G.round;
    setTimeout(() => { if(G === g && g.round === rd && !rd.over) newItem(nextFluItem()); }, rec.firstCorrect ? 300 : 600);
    return;
  }
  G.pos++;
  const g = G;
  setTimeout(() => { if(G !== g || g.over) return; if(g.game && g.wr) return WrPlay.beat(it.kid); if(g.game && g.pos < g.queue.length && g.doneN % sceneEvery() === 0) sceneBeat(it.kid, nextItem); else nextItem(); },
    cur.wr ? 0 : passed ? Math.max(cur.line ? 1800 : 900, popped ? (popped === true ? CHARPOP_MS : popped) : 0) : revealed ? 2200 : 1000);
}

/* ---------- 3-3 打怪獸 ----------
   正確率模式、選項卡、有選主題才可以玩；練習看第 4 步的玩法（預設打怪獸），正式評量看評量設定（預設不玩）。
   一位學生＝自己打（solo）；多位學生輪流、第 3 步選合作＝大家合作打同一隻（coop）；多位學生各玩各的還不能玩。
   遊戲分對抗類、建築類（data.js 的 GAME_CARDS），紀錄的 gameType 記是哪一類。
   場景只在「題目之間」出現：開始前一段、每做完幾題一段（固定 1.8 秒），最後一題做完是打敗怪獸。
   幾題一段看細部設定的 sceneEvery（預設 3 題，2026-10-22 維護者決定：每題都跳會打斷注意力）；合作時算全隊輪流的題數。
   以下只改練習；正式評量不玩遊戲（A3-16，2026-10-25 維護者決定：各玩各的做出來前先停用）。
   前進多少＝這幾題「第一次就答對」的題數（答對 3 題疊 3 層蛋糕）；都沒答對就播各主題的「再加油」動畫、不前進。
   最後一律打敗怪獸、拿到貼紙（鼓勵參與），但蛋糕高度、外星人剩的血，照答對的題數呈現。
   作答時看不到場景，選項的版面和沒玩時完全一樣。 */
const SCENE_MS = 1800;
/* Excel 的「遊戲玩法」：game＝個人 solo／合作 coop，gameType＝對抗類 fight／建築類 build（2026-10-24 起才有，以前都叫打怪獸） */
const TEAM_NAME = {solo:"個人", coop:"合作"};
const gameName = r => !r.game ? "無" : `${r.gameType ? `遊戲・${GAME_TYPES[r.gameType] || r.gameType}` : "打怪獸"}（${TEAM_NAME[r.game] || r.game}）`;
const gameAllowed = () => state.mode === "acc" && !bingoOK(current());
function gameFor(g){
  if(g.mode !== "acc" || (g.layout !== "cards" && !g.wr) || !g.theme || !window.Scenes || !Scenes[g.theme]) return "";
  if(g.kind === "formal" || playNow() !== "game") return "";   /* 正式評量不玩遊戲（A3-16） */
  return g.kids.length < 2 ? "solo" : "coop";   /* 多位學生玩遊戲就是大家合作（各玩各的的遊戲還沒做） */
}
const sceneEvery = () => +settings.sceneEvery || 3;
/* 場景上方的一行字：答對 k 題時做了什麼；都沒答對時的「再加油」 */
const SCENE_ACT = {ocean: k => `把大魚拉近 ${k} 格`, space: k => `命中外星人 ${k} 次`, dino: k => `敲了恐龍蛋 ${k} 下`, dessert: k => `疊了 ${k} 層蛋糕`};
const SCENE_MISS = {ocean:"大魚掙扎了一下，再加油！", space:"外星人反擊了，再加油！", dino:"恐龍蛋還沒動靜，再加油！", dessert:"哎呀，蛋糕歪了，再加油！"};
/* 切換作答畫面與場景；cap＝場景上方的一行字（可以帶頭像） */
function showScene(on, cap = "", code = "", team = ""){
  $("#pBody").hidden = on; $("#pScene").hidden = !on;
  if(on) $("#sceneCap").innerHTML = `${team || (code ? Rewards.avatarHtml(code) : "")}<span>${esc(cap)}</span>`;
}
/* ---------- 貼紙夥伴（練習的打怪獸加強，2026-10-26 維護者決定；第一版沒有按鈕互動） ----------
   細部設定打開「貼紙夥伴出場」才有；只有太空、恐龍（GAME_CARDS 的 partner）：海洋是釣魚、甜點是做蛋糕，不用夥伴攻擊（2026-10-26 維護者決定）；平板沒有貼紙收藏（D3），不出場。
   開始前輪流請有貼紙的學生點自己貼紙簿裡的貼紙當夥伴，沒有貼紙的用預設那張；過場時夥伴出現在怪獸下方。
   攻擊特效依星等不同，只是外觀：打到幾格還是看第一次就答對幾題（g.blockHits），夥伴不影響分數和紀錄。 */
const partnerOn = g => !!(g.game && settings.partner && !TABLET && (gameCard(g.theme) || {}).partner);
const defaultPartner = theme => Math.max(0, (Themes.LISTS[theme] || []).findIndex(d => d.stars === 1 && !d.evo));
const FX_COUNT = {1:3, 2:6, 3:10, 4:16};   /* 星等越高，火花越多；光環、光暈、光柱在 CSS（.pt.t2～t4） */
const FX_RINGS = {1:0, 2:1, 3:2, 4:3};
function pickPartners(then){
  const g = G;
  g.partner = Object.fromEntries(g.kids.map(c => [c, defaultPartner(g.theme)]));
  const todo = g.kids.filter(c => Rewards.owned(c, g.theme).length);
  const next = () => {
    if(G !== g || g.over) return;
    const code = todo.shift(); if(code === undefined) return then();
    const k = kidBy(code), th = g.theme;
    const own = [...new Set(Rewards.owned(code, th))].sort((a, b) => Themes.stars(th, b) - Themes.stars(th, a) || a - b);
    const w = $("#pWho"); w.hidden = false; w.innerHTML = whoHtml(code);   /* 上方和下面都標出輪到誰，不然不知道換誰選 */
    $("#pProg").textContent = "";
    $("#pBody").innerHTML = `<div class="ready"><div class="turnav">${Rewards.avatarHtml(code)}</div><h2>${esc(k ? kidShow(k) : code)}，選一個夥伴一起挑戰！</h2>
      <div class="pickrow">${own.map(i => `<button class="pickp" data-i="${i}">${Themes.stickerSvg(th, i)}<span>${esc(Themes.THEMES[th].stickers[i][1])}</span><b>${"★".repeat(Themes.stars(th, i))}</b></button>`).join("")}</div></div>`;
    $("#pBody").querySelectorAll(".pickp").forEach(b => b.onclick = () => { g.partner[code] = +b.dataset.i; next(); });
  };
  next();
}
/* 怪獸下方的夥伴列：stand＝站著等、hit＝出擊（依星等放特效）、miss＝沒打中、休息一下 */
function showPartners(kids, mode){
  const g = G, box = $("#pScene"); if(!g.partner) return;
  const old = box.querySelector(".partners"); if(old) old.remove();
  box.insertAdjacentHTML("beforeend", `<div class="partners ${mode}">${kids.map(c => {
    const i = g.partner[c], st = Themes.stars(g.theme, i) || 1;
    const fx = mode === "hit" ? `<span class="beam"></span><span class="fx"><u></u>${"<b></b>".repeat(FX_RINGS[st])}${Array.from({length:FX_COUNT[st]}, (_, n) => `<i style="--a:${-80 + 160 * (n + .5) / FX_COUNT[st]}deg;--w:${st === 4 && n % 2 ? .2 : 0}s"></i>`).join("")}</span>` : "";
    return `<div class="pt t${st}"><div class="mv">${fx}<div class="pimg">${Themes.stickerSvg(g.theme, i)}</div></div><span>${mode === "miss" ? "休息一下…" : esc(Themes.THEMES[g.theme].stickers[i][1])}</span></div>`;
  }).join("")}</div>`);
  const home = PARTNER_HOME[g.theme], row = box.querySelector(".partners");
  if(home){
    const sv = box.querySelector(".scenehold svg").getBoundingClientRect(), bx = box.getBoundingClientRect();
    row.classList.add("inscene");
    row.style.cssText = `--pu:${sv.height * [.27, .27, .22, .18][Math.min(kids.length, 3)]}px;left:${sv.left - bx.left + sv.width * home[0]}px;top:${sv.top - bx.top + sv.height * home[1]}px`;
    const hero = box.querySelector(".hero"); if(hero) hero.style.display = "none";
  }
  box.querySelector(".scenehold").classList.remove("bonk");   /* 場景再顯示時，沒撞怪獸的那次不要又晃一次 */
  if(mode !== "hit") return;
  /* 衝過去撞怪獸：算出從夥伴現在的位置到怪獸（場景中央偏上）要走多遠；全隊一起出場時錯開一點，才不會疊在一起 */
  const holdEl = box.querySelector(".scenehold"), hold = (holdEl.querySelector("svg") || holdEl).getBoundingClientRect(), pts = [...box.querySelectorAll(".pt")];
  let top = 0;
  pts.forEach((el, n) => {
    const m = el.querySelector(".mv"), r = el.querySelector(".pimg").getBoundingClientRect();
    const [hx, hy] = PARTNER_HIT[g.theme] || [.5, .5];
    m.style.setProperty("--dx", `${hold.left + hold.width * hx + (n - (pts.length - 1) / 2) * 90 - (r.left + r.width / 2)}px`);
    m.style.setProperty("--dy", `${hold.top + hold.height * hy - (r.top + r.height / 2)}px`);
    top = Math.max(top, +(el.className.match(/t(\d)/) || [0, 1])[1]);
  });
  const sh = box.querySelector(".scenehold");   /* 撞到的瞬間怪獸那一塊晃一下，星等越高晃越大 */
  sh.style.setProperty("--sh", `${[0, 3, 5, 8, 12][top]}px`); sh.classList.remove("bonk"); void sh.offsetWidth; sh.classList.add("bonk");
}
/* 夥伴撞的位置：場景（.scenehold）裡怪獸的中心，左上角為 0、右下角為 1（算在場景的圖上，不是整個欄位，欄位比圖寬）；太空的外星人在右邊，恐龍蛋在中間 */
const PARTNER_HIT = {space:[.72, .58], dino:[.5, .5]};
/* 夥伴站的位置（場景圖上的比例，腳的位置）：太空站在原本太空人的位置（太空人藏起來）；沒有寫的主題站在怪獸下方一排 */
const PARTNER_HOME = {space:[.26, .95]};
/* 海洋（釣魚）合作：場景上方一排全隊頭像，輪到（剛作答）的那位亮起來（2026-10-26 維護者決定；多根釣竿不做） */
const teamHtml = (g, active) => g.game === "coop" && g.theme === "ocean" ? `<span class="team">${g.kids.map(c => `<span class="tm ${c === active ? "on" : ""}">${Rewards.avatarHtml(c)}</span>`).join("")}</span>` : "";
const partnerKids = (g, code) => g.game === "coop" ? g.kids : [code];

/* 開始前：看看要打的怪獸，停 1.8 秒。
   平板（2026-10-24 維護者決定）：「是你嗎？」那一頁已經是遊戲開始畫面，按「開始」後直接出第一題、馬上唸，不再停 1.8 秒 */
function sceneStart(then){
  if(G.wr) return WrPlay.gameStart(then);   /* 線上書寫：闖關，第 1 關（write-play.js） */
  const g = G, box = $("#pScene"), t = Themes.THEMES[g.theme];
  box.innerHTML = `<div class="scenecap" id="sceneCap"></div><div class="scenehold"></div>`;
  g.scene = Scenes[g.theme](box.querySelector(".scenehold"), g.queue.length, g.prize);
  g.hits = 0; g.doneN = 0; g.blockHits = 0;
  g.scene.setPlayer(g.queue[0].kid);
  if(TABLET){ $("#pProg").textContent = `做完 ${g.queue.length} 題就成功！`; return then(); }
  showScene(true, `${g.game === "coop" ? "大家一起：" : ""}${t.line}`, "", teamHtml(g, g.queue[0].kid));
  showPartners(partnerKids(g, g.queue[0].kid), "stand");
  $("#pProg").textContent = `做完 ${g.queue.length} 題就成功！`;
  setTimeout(() => { if(G === g && !g.over){ showScene(false); then(); } }, SCENE_MS);
}
/* 每做完幾題：主角換成剛剛作答的學生；這幾題答對幾題就前進幾格，都沒答對就播「再加油」，停 1.8 秒 */
function sceneBeat(code, then){
  const g = G, k = kidBy(code), n = g.blockHits, who = g.game === "coop" ? "大家" : k ? kidShow(k) : code;
  g.blockHits = 0;
  g.scene.setPlayer(code);
  if(n){ showScene(true, `${who}${g.game === "coop" ? "" : " "}${SCENE_ACT[g.theme](n)}！`, g.game === "coop" ? "" : code, teamHtml(g, code)); g.scene.hit(g.hits, g.queue.length - g.pos); }
  else { showScene(true, SCENE_MISS[g.theme], g.game === "coop" ? "" : code, teamHtml(g, code)); g.scene.miss(g.queue.length - g.pos); }
  showPartners(partnerKids(g, code), n ? "hit" : "miss");
  setTimeout(() => { if(G === g && !g.over){ showScene(false); then(); } }, SCENE_MS);
}
/* 最後一題做完：打敗怪獸，播完才到結果畫面（結果畫面再揭曉貼紙） */
function sceneWin(){
  const g = G; if(g.winning) return; g.winning = true;
  const t = Themes.THEMES[g.theme], last = g.queue[g.queue.length - 1].kid, k = kidBy(last);
  g.scene.setPlayer(last);
  showScene(true, g.game === "coop" ? t.coopWin : `${k ? kidShow(k) : last} ${t.winBanner}`, g.game === "coop" ? "" : last, teamHtml(g, last));
  showPartners(partnerKids(g, last), "hit");
  const r = g.scene.win(g.hits);   /* 一律完成；蛋糕高度、外星人剩的血照答對題數 */
  setTimeout(() => { if(G === g && !g.over) sfx.fanfare(); }, r.bannerAt);   /* 上方的字已經寫了結果，不另外跳大字，免得蓋住怪獸 */
  setTimeout(() => { if(G === g && !g.over) finish(); }, r.delay);
}

/* ---------- 流暢性模式：一位學生一回合 ---------- */
function showReady(){
  const code = G.kids[G.turn], k = kidBy(code);
  const w = $("#pWho"); w.hidden = false; w.innerHTML = whoHtml(code);
  $("#pProg").textContent = "";
  $("#pTimer").hidden = true;
  $("#pBody").innerHTML = `<div class="ready"><div class="turnav">${Rewards.avatarHtml(code)}</div><h2>${G.turn ? "換 " : ""}${esc(k ? kidShow(k) : code)}，準備好了嗎？</h2>
    <p class="note" style="margin:0">${LIMITS.find(l => +l[0] === G.limit)[1]}內，聽到哪個字就點哪個，越多越好！</p>
    <button class="go" id="roundGo">開始</button></div>`;
  $("#roundGo").onclick = startRound;
}
function startRound(){
  const code = G.kids[G.turn];
  G.round = {kid: code, correct: 0, wrong: 0, over: false, end: performance.now() + G.limit * 1000, last: G.lastFluChar || null};
  $("#pTimer").hidden = false;
  const bar = $("#pTimer i");
  const tick = () => {
    if(!G || !G.round || G.round.over) return;
    const left = G.round.end - performance.now();
    bar.style.width = `${Math.max(0, left / (G.limit * 10))}%`;
    if(left <= 0) return endRound();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  newItem(nextFluItem());
}
/* 流暢性模式的下一題：從所選課次隨機抽，不連續出同一個字 */
function nextFluItem(){
  const pool = G.lessons.flatMap(k => testChars(k).map(c => ({c, k})));
  /* 只能從「不是上一題那個字」的裡面抽；全部都是同一個字（例如兩課都只考「麗」）就照抽，
     以前用「抽到同一個字就重抽」，這種情況會一直重抽、網頁卡死（2026-11-06 健檢） */
  const other = pool.filter(x => x.c !== G.round.last), from = other.length ? other : pool;
  const it = from[Math.floor(Math.random() * from.length)];
  G.round.last = G.lastFluChar = it.c;   /* 換人時，下一位的第一題也不重複上一位最後一題 */
  return {...it, kid: G.round.kid};
}
function endRound(){
  G.round.over = true;
  try { speechSynthesis.cancel(); } catch(e){}
  const t = G.tally[G.round.kid];
  t.roundCorrect = G.round.correct; t.roundWrong = G.round.wrong;
  G.turn++;
  if(G.turn >= G.kids.length) return finish();
  showReady();
}

/* 結束按鈕：按兩次才結束，避免學生誤觸 */
$("#pQuit").onclick = () => {
  if(!G) return;
  /* 3 秒內沒按第二次就取消；只取消「這一次」評量的，避免上一次的計時器把新的一次也取消 */
  const g = G;
  if(!g.quitArm){ g.quitArm = true; $("#pQuit").textContent = "再按一次結束"; setTimeout(() => { if(G === g && !g.over){ g.quitArm = false; $("#pQuit").textContent = "結束"; } }, 3000); return; }
  if(G.round) G.round.over = true;
  G.quit = true;
  finish();
};


/* =========================================================
   10. 結果畫面
   ========================================================= */
/* 每位學生各自玩了多久：從他的一題出現，到下一題出現（含答題、過場、打怪獸動畫）；別人的回合不算。換題時呼叫，nextKid＝null 表示整次結束 */
function lapTime(nextKid){
  const now = performance.now(), last = G.lap;
  if(last && G.tally[last.kid]) G.tally[last.kid].playMs = (G.tally[last.kid].playMs || 0) + now - last.t;
  G.lap = nextKid ? {kid: nextKid, t: now} : null;
}
function finish(){
  if(G.over) return;
  G.over = true;   /* 之後還在排隊的出題、換人畫面都會停下來 */
  try { speechSynthesis.cancel(); } catch(e){}
  $("#pTimer").hidden = true; $("#pQuit").textContent = "結束";
  const g = G;
  lapTime(null);
  $("#result .brand small").textContent = isWriting(g.goal) ? "寫字評量" : "識字評量";   /* 線上書寫（平板的網址沒有 ?area=write）也寫「寫字評量」 */
  if(g.scene){ g.scene.stop(); $("#pScene").hidden = true; $("#pBody").hidden = false; }
  /* 哪些學生做完了：正確率模式＝自己的題目都答完；流暢性模式＝自己那一回合時間到。
     按「結束」提早離開時，沒做完的學生這次的紀錄標成「中途結束」（不列入分析），也不抽貼紙。 */
  g.done = new Set(g.kids.filter(code => g.mode === "flu" ? g.tally[code].roundCorrect !== undefined
    : g.queue.filter(x => x.kid === code).length === g.tally[code].n));
  const left = g.kids.filter(code => !g.done.has(code));
  if(left.length) records.filter(r => r.session === g.session && left.includes(r.kid)).forEach(r => { r.quit = true; updateRecord(r); });
  $("#rTitle").textContent = left.length ? "這次先到這裡" : "完成了！";
  /* 練習才有鼓勵的話和卡片彈出；獎盃動畫正式評量也有（A3-14，只看有沒有做完）；進步鼓勵語正式評量不加（A3-15） */
  const lively = g.kind !== "formal";
  $("#rList").classList.remove("lively", "wait");
  $("#rList").innerHTML = g.kids.map((code, i) => {
    const t = g.tally[code], k = kidBy(code), name = esc(k ? kidShow(k) : code);
    const head = `<div class="rcard" data-kid="${esc(code)}" style="--i:${i}"><b class="rname2">${Rewards.avatarHtml(code)}${name}</b>`;
    if(!g.done.has(code)) return `${head}<span class="big">這次還沒做完</span>
      <div class="rrows"><div>做完才可以抽貼紙。</div><div>下次再來一次吧！</div></div></div>`;
    const cheer = lively ? `<div class="cheer2">${esc(cheerLine(g, code))}</div>` : "";
    if(g.mode === "flu"){
      const perMin = Math.round((t.roundCorrect || 0) * 60 / g.limit);
      return `${head}<span class="rlabel">1 分鐘裡，你認出了</span><span class="big">${perMin} 個字</span>
        <div class="rrows"><div>答對了 <b>${t.roundCorrect || 0}</b> 個字</div><div>還要再練習的有 <b>${t.roundWrong || 0}</b> 個字</div><div>時間是 <b>${LIMITS.find(l => +l[0] === g.limit)[1]}</b></div></div>
        ${cheer}</div>`;
    }
    return `${head}<span class="rlabel">你第一次就${g.wr ? "寫" : "答"}對了</span><span class="big">${t.first} 題</span>
      <div class="rrows"><div>這次一共做了 <b>${t.n}</b> 題</div><div>這次玩了 <b>${playTime(t.playMs)}</b></div></div>
      ${cheer}</div>`;
  }).join("") || `<p class="note">這次沒有作答紀錄。</p>`;
  $("#rNote").textContent = (g.kind === "formal" ? "這次是正式評量，結果已經存好了。" : "這次是練習，結果已經存好了。")
    + (left.length ? "有學生沒做完，做過的題目會留著、標成「中途結束」，但不算進老師專區的統計。" : "");
  showScreen("#result");
  drawStickers(g);             /* 先抽好貼紙、寫進紀錄（見 collect.js），平板送出的紀錄才有抽到什麼 */
  $("#rBook").hidden = !g.rewards || !g.done.size;   /* 有抽貼紙才有「看貼紙簿」 */
  if(TABLET) tabletSend(g);   /* 平板作答：把這次的紀錄送到老師的 Google 表單（見 tablet.js） */
  /* 每位有作答的學生抽一張貼紙（見 collect.js）；練習先播完獎盃、卡片彈出後再抽 */
  if(!lively) return g.done.size ? showTrophy(g, () => { if(G === g) giveStickers(g); }) : giveStickers(g);
  /* 卡片先藏著，獎盃消失後才一張張彈出 */
  const list = $("#rList"), go = () => { list.classList.replace("wait", "lively"); setTimeout(() => { if(G === g) giveStickers(g); }, g.kids.length * 180 + 400); };
  list.classList.add("wait");
  if(g.done.size) showTrophy(g, go); else go();
}

/* 玩了多久，給學生看：不到 1 分鐘「45 秒」，1 分鐘以上「2 分 15 秒」 */
function playTime(ms){
  const sec = Math.max(1, Math.round((ms || 0) / 1000));
  return sec >= 60 ? `${Math.floor(sec / 60)} 分 ${sec % 60} 秒` : `${sec} 秒`;
}
/* 一次作答（同一位學生、同一個 session）的成績：第一次就答對幾題、答對平均秒數、每分鐘幾個 */
function sessionStats(rs){
  const secs = rs.filter(r => r.passed && r.correctSec != null).map(r => r.correctSec);
  const first = rs.filter(r => r.firstCorrect).length;
  return {n: rs.length, first, avg: secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : null,
    perMin: rs[0] && rs[0].timeLimit ? first * 60 / rs[0].timeLimit : null};
}
/* 練習結果的鼓勵語：跟「同一位學生、同一個目標和模式、考同一批字的上一次練習」比，
   只說進步的地方，沒進步或第一次做就說努力的話（不說退步）。只從舊紀錄算，不新增紀錄欄位。 */
function cheerLine(g, code){
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const charsOf = rs => [...new Set(rs.map(r => r.char))].sort().join("");
  const mine = records.filter(r => r.session === g.session && r.kid === code);
  const now = sessionStats(mine), chars = charsOf(mine);
  const past = {};
  for(const r of records) if(r.kid === code && r.session !== g.session && !r.quit && !isHome(r) && r.kind === "practice" && r.goal === g.goal && r.mode === g.mode) (past[r.session] = past[r.session] || []).push(r);
  /* 線上書寫先不和上次比（練習方式可能不同，「答對、反應快」的說法也不合），只說努力的話 */
  const prev = g.wr ? null : Object.values(past).filter(rs => charsOf(rs) === chars).sort((a, b) => a[0].at < b[0].at ? 1 : -1)[0];
  if(prev){
    const p = sessionStats(prev);
    if(g.mode === "flu"){
      const d = Math.round(now.perMin) - Math.round(p.perMin);
      if(d > 0) return pick([`每分鐘比上次多認出 ${d} 個字，進步好多！`, `比上次多認出 ${d} 個字，你越來越快了！`]);
    } else {
      const more = now.first - p.first, faster = now.avg != null && p.avg != null ? Math.round((p.avg - now.avg) * 10) / 10 : 0;
      if(more > 0) return pick([`你比上次多答對 ${more} 個字，好厲害！`, `這次多答對了 ${more} 個字，越來越會了！`]);
      if(more >= 0 && faster >= 0.1) return pick([`你比上次快了 ${faster} 秒，超棒！`, `反應比上次快 ${faster} 秒，好厲害！`]);
    }
  }
  if(g.mode !== "flu" && now.n && now.first === now.n) return pick(["全部第一次就答對，太強了！", "一題都沒錯，真厲害！"]);
  return pick([`今天完成了 ${now.n} 題，很認真！`, "你很努力，繼續加油！", "每練習一次，就更熟一點喔！", "認真做完了，給自己拍拍手！"]);
}
/* 練習做完先跳出獎盃與彩帶，約 2.5 秒自己消失，點一下或按任意鍵就跳過；
   電腦設定「減少動態效果」時不播，直接看結果 */
function showTrophy(g, then){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return then();
  const n = g.done.size, box = document.createElement("div");
  box.className = "trophy"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "完成了");
  const colors = ["#d64534", "#f5b400", "#2c7a69", "#2a78d6", "#e87ba4"];
  const conf = Array.from({length: 36}, (_, i) => `<i class="conf" style="left:${Math.random() * 100}%;background:${colors[i % 5]};--x:${Math.round(Math.random() * 160 - 80)}px;--d:${(Math.random() * .8).toFixed(2)}s"></i>`).join("");
  /* 字寶抱的字：正式評量不說鼓勵的話（A3-15），只說「做完了」 */
  box.innerHTML = `${conf}<div class="tbox">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M30 22h60v18c0 22-13 36-30 36S30 62 30 40z" fill="#f5b400" stroke="#1f3d36" stroke-width="4" stroke-linejoin="round"/>
      <path d="M30 30H16c0 16 8 24 18 25M90 30h14c0 16-8 24-18 25" fill="none" stroke="#1f3d36" stroke-width="4" stroke-linecap="round"/>
      <path d="M53 75h14v14H53z" fill="#e0a300" stroke="#1f3d36" stroke-width="4"/>
      <rect x="38" y="89" width="44" height="14" rx="4" fill="#2c7a69" stroke="#1f3d36" stroke-width="4"/>
      <circle cx="51" cy="44" r="3.5" fill="#1f3d36"/><circle cx="69" cy="44" r="3.5" fill="#1f3d36"/>
      <path d="M52 53q8 7 16 0" fill="none" stroke="#1f3d36" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="45" cy="51" r="3" fill="#ff9d8a"/><circle cx="75" cy="51" r="3" fill="#ff9d8a"/>
      <path class="tstar" d="M14 10l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" fill="#f5b400"/>
      <path class="tstar" d="M104 6l2 4 4.4.6-3.2 3.1.8 4.4-4-2.1-4 2.1.8-4.4-3.2-3.1 4.4-.6z" fill="#e87ba4" style="animation-delay:.5s"/>
    </svg>
    <div class="pals">${[...(g.kind === "formal" ? "做完了" : "太棒了")].map((c, i) => zibao(c, ["yellow", "green", "blue"][i], true, i)).join("")}</div>
    <div class="tmsg">${n > 1 && n === g.kids.length ? "大家都完成了！" : "完成了！"}</div><div class="tskip">點一下繼續</div></div>`;
  document.body.appendChild(box);
  sfx.fanfare();
  let gone = false;
  const close = () => { if(gone) return; gone = true; box.remove(); removeEventListener("keydown", close); then(); };
  box.onclick = close; addEventListener("keydown", close);
  setTimeout(close, 2600);
}
$("#rAgain").onclick = () => { if(G) chooseTheme(); };
$("#rHome").onclick = () => { G = null; showScreen("#setup"); render(); };
$("#rExport").onclick = () => { if(G) exportXlsx(records.filter(r => r.session === G.session), `識字評量_${fileDate(G.session)}.xlsx`, "#rMsg"); };
