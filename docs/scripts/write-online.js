/* =========================================================
   識字評量「線上書寫」測試（docs/scripts/write-online.js，2026-12-21 寫字第 3 版練習版第 1 步加；smoke.js 會呼叫）
   做什麼：打開首頁「線上書寫評量」卡片的網址（?area=wonline，2026-12-22 和紙本的寫字評量分開），照教育部書寫軌跡用程式「寫字」，確認：
     1. 設定：一打開就是線上書寫、標題「寫字評量」（2026-12-28 改名，原本「線上書寫評量」）、沒有紙本／線上切換；線上書寫是 4 步、不能選分區輪流（7-1）、摘要和「開始」按鈕正常
     2. 自己寫：照標準寫判斷寫對（5 顆愛心）；少寫一筆判斷沒寫對、出現「再寫一次」，再寫對算最後答對；提示下一筆記進「用到的提示」；
        默寫沒有「描寫範字」：設定不能勾、學生沒有按鈕、格子裡沒有淡淡的字（2026-12-24 拿掉；設定裡留著舊的 trace 也不理它）
     3. 描寫練習：第一筆故意寫成最後一筆，跳 ✘、答錯次數 1、第一次就答對＝否、寬鬆度自動嚴一級；筆順練習照順序寫完＝第一次就答對
     4. 紀錄：寫字欄位（程式判斷、錯誤類型、四個百分率、筆跡每筆 12 點、書寫練習方式）、Excel「評量目標」有「寫字・」、老師專區排除寫字紀錄
     5. 作答紀錄的「看筆跡、改判」：按「寫對」記進寫對（老師判斷），Excel 跟著變
     9. 寫字分析（第 3 步，2026-12-23，writing-v3.md 第 8 節）：「其他題都和程式一樣」把沒按的題補成程式判斷；老師專區「寫字」分頁有寫對率、
        折線圖、錯誤類型、一致率（第 2 題程式沒寫對、老師寫對＝3 題 67%）、用存下的筆跡重算寬中嚴；點常寫錯的字看到筆跡
     6. 平板：QR code 帶著書寫設定，平板打開後能寫、做完照字數分包送出（每包不超過約 1.6 萬字），老師電腦拆包後寫字欄位都在
     8. 四種模式（2026-12-23，docs/plans/writing-modes.md）：第 1 步先選模式（描寫、抄寫、遮擋書寫（CCC）、默寫），默寫才有原本四種題目；
        教學模式先唸語詞、出現語詞（這個字標顏色）和延伸造詞，按「開始寫」才寫（寫的時候格子左邊不放語詞、只留喇叭），寫完再出現語詞；抄寫旁邊有範字；
        遮擋書寫（CCC）範字看幾秒才遮住（看得到時不能寫）、格子上倒數，可以「再看一次」（一樣倒數），寫錯打開比較、標出錯的筆，蓋起來再寫（沒有訂正，2026-12-24）；
        描寫預設一筆一筆檢查；紀錄記 W5～W7、檢查方式、用到的提示、看範字次數
     10. 學生看到的成績「看筆畫和筆順」（2026-12-30）：有選時，順序全部顛倒算寫對、愛心變少、提醒注意筆順；沒選時，前兩筆連成一筆、順序顛倒都是「寫對了！」5 顆，
        結果畫面照學生看到的算；少寫一筆仍然沒寫對；兩種設定的作答紀錄（程式判斷、答錯次數、錯誤類型、四個百分率）完全一樣；一筆一筆檢查時不能選
     8b. 看遮擋寫國字的題目（連注音）在筆電（1280×800）、平板橫放（1180×820）不會跑出左邊的題目欄（2026-12-23 截圖發現左半邊被切掉）
     7. 闖關打怪獸（第 2 步；2026-12-23 改成寫完全部的字一關）：第 4 步沒有「每關」；一位學生寫 5 個字是一隻外星人（25 格血），
        每寫完一個字打一下、打掉這個字的愛心數，中間沒有過關，最後打敗外星人，紀錄記遊戲和主題、最後抽到貼紙
   用到的字不寫死：用課本第一課（有 3 個以上的字），題目抽到哪個字就照那個字的軌跡寫。
   ========================================================= */
module.exports = async function writeOnline(browser, base){
  const errs = [];
  const open = async (url, vp = {width: 1280, height: 800}) => {
    const page = await browser.newPage({viewport: vp});
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.request().url().startsWith('https://docs.google.com/') ? r.fulfill({status: 200, body: 'ok'}) : r.abort());
    page.on('pageerror', e => errs.push(`程式錯誤：${e.message}`));
    await page.goto(base + url, {waitUntil: 'load', timeout: 20000});
    await page.waitForTimeout(800);
    return page;
  };
  /* 在頁面裡用的小工具：照軌跡寫字（觸控筆）、等一下 */
  const HELP = () => {
    window.__wait = ms => new Promise(r => setTimeout(r, ms));
    window.__write = strokes => { const pad = document.querySelector("#wpPad"), R = pad.getBoundingClientRect();
      const ev = (type, [x, y]) => pad.dispatchEvent(new PointerEvent(type, {pointerId: 2, pointerType: "pen", isPrimary: true, bubbles: true, cancelable: true, button: 0, clientX: R.left + x / 512 * R.width, clientY: R.top + y / 512 * R.height}));
      for (const s of strokes) { ev('pointerdown', s[0]); s.slice(1).forEach(p => ev('pointermove', p)); ev('pointerup', s[s.length - 1]); } };
    window.__setup = (mode, extra = {}) => {
      kids.length = 0; kids.push({code: "T1", name: "", grade: 4}, {code: "T2", name: "", grade: 4});
      const bk = state.book, ls = BOOKS[bk].lessons;
      settings.practicePlay = "color";   /* 預設「一般」、不用主題；闖關打怪獸（第 7 段）自己改 */
      /* mode：free＝默寫、寫完再檢查；order＝默寫、一筆一筆檢查；trace＝描寫（W5）一筆一筆檢查（2026-12-23 起檢查方式是提示「一筆一筆檢查」） */
      Object.assign(state, {goal: mode === "trace" ? "W5" : "W1", wOnline: true, answer: "turn", kids: new Set(["T1"]), qCount: 3, qMethod: "even", themePick: "none", theme: ""}, extra);
      state.lessons = Object.keys(ls).map(n => `${bk}-${n}`).filter(k => lessonSize(k) >= 3).slice(0, 1);
      Object.assign(state.wr, {chk: {W5: mode === "trace", dict: mode === "order"}, retry: 1, tol: "mid", pre: false, look: 2, hints: new Set(["trace", "next", "ruler"])});
      render();
    };
    /* 下一題要有軌跡（沒有軌跡的字不能照標準寫）：抽到沒有的字就換掉，只在測試裡換 */
    window.__start = async () => {
      await wrLoad();
      startSession();
      G.queue = G.queue.filter(it => Strokes.track(it.c));
      document.querySelector("#introGo").click(); await __wait(200); await __go();
    };
    /* 教學模式：先看語詞，按「開始寫」 */
    window.__go = async () => { const b = document.querySelector("#wpStart"); if (b) { b.click(); await __wait(30); } };
    window.__next = async () => { document.querySelector("#wpGo").click(); await __wait(80); await __go(); };
  };
  try {
    const page = await open('tools/literacy/index.html?area=wonline');
    await page.evaluate(HELP);
    /* 1. 設定 */
    const s1 = await page.evaluate(() => {
      const out = {wo0: state.wOnline, title: document.title, sw: document.querySelectorAll('[data-wo]').length};
      __setup("free"); Object.assign(out, {steps: wsteps().length, list: answerList().map(a => a.id)});
      state.kids = new Set(["T1", "T2"]); state.answer = "splitturn"; out.split = step3Miss(); state.answer = "turn"; state.kids = new Set(["T1"]);
      render(); showStep(4); out.go = document.querySelector("#go").disabled; out.sum = document.querySelector("#sum").textContent;
      out.trace = !!document.querySelector('[data-wh="trace"]'); out.next = !!document.querySelector('[data-wh="next"]');
      return out;
    });
    if (!s1.wo0 || s1.title !== '寫字評量' || s1.sw) errs.push(`「寫字評量」網址（?area=wonline）一打開應該就是線上書寫、標題對、沒有紙本切換：線上=${s1.wo0}、標題=${s1.title}、切換鈕 ${s1.sw} 個`);
    if (s1.trace || !s1.next) errs.push('默寫第 4 步的提示應該有「提示下一筆」、沒有「描寫範字」（2026-12-24 拿掉）');
    if (s1.steps !== 4) errs.push(`線上書寫的設定應該是 4 步，現在 ${s1.steps} 步`);
    if (s1.list.includes('splitturn') || !s1.split) errs.push('線上書寫不能選「分區輪流」（7-1），卻可以選');
    if (s1.go || !/寫字・看注音寫國字/.test(s1.sum) || !/線上書寫/.test(s1.sum)) errs.push(`線上書寫第 4 步的摘要或「開始」按鈕不對：${s1.sum.slice(0, 80)}`);
    /* 2. 自己寫：第 1 題照標準寫；第 2 題少寫一筆 → 再寫一次 → 寫對；第 3 題用了提示下一筆再寫；每一題格子裡都沒有淡淡的字 */
    const s2 = await page.evaluate(async () => {
      await __start();
      const out = [];
      for (let q = 0; q < 3; q++) {
        const t = Strokes.track(G.cur.it.c);
        if (document.querySelector("#wpTrace, #wpGhost > *")) out.ghost = true;
        if (q === 1) { __write(t.slice(1)); document.querySelector("#wpDone").click(); await __wait(50);
          out.push({v: document.querySelector(".wrverdict").textContent, btn: document.querySelector("#wpGo").textContent}); await __next(); }
        if (q === 2) { document.querySelector("#wpNext").click(); }
        __write(t); document.querySelector("#wpDone").click(); await __wait(50);
        out.push({v: document.querySelector(".wrverdict").textContent, hearts: document.querySelectorAll(".wrhearts .on").length});
        if (q === 0) {   /* 看筆順是大按鈕，和「下一題」並排，按了標準字一筆一筆出現（2026-12-24） */
          const an = document.querySelector("#wpAnim"), A = an && an.getBoundingClientRect(), B = document.querySelector("#wpGo").getBoundingClientRect();
          if (an) an.click();
          out[0].anim = !!an && A.height >= 44 && A.width >= 120 && Math.abs(A.top + A.height / 2 - B.top - B.height / 2) < 4 && document.querySelectorAll(".wrcmp .std path.hide").length > 0;
        }
        await __next();
      }
      await __wait(400);
      await loadTeacher();   /* 老師專區的 okRec 在 teacher.js（按了才下載） */
      const recs = records.filter(r => r.session === G.session);
      return {out, ghost: !!out.ghost, over: !!G.over, recs: recs.map(r => ({...r})), xl: recs.map(r => Object.fromEntries(COLS.map(([h, f]) => [h, String(f(r))]))), ok: recs.map(r => okRec(r))};
    });
    const [a, b1, b2, c] = s2.out, [r1, r2, r3] = s2.recs;
    if (!a.anim) errs.push('寫完看標準字時，「看筆順」應該是和「下一題」並排的大按鈕，按了一筆一筆出現');
    if (a.v !== '寫對了！' || a.hearts !== 5) errs.push(`自己寫：照標準寫應該「寫對了！」5 顆愛心，結果「${a.v}」${a.hearts} 顆`);
    if (!/再寫一次/.test(b1.v) || b1.btn !== '再寫一次' || b2.v !== '寫對了！') errs.push(`自己寫：少寫一筆應該出現「再寫一次」，再寫對算寫對：${JSON.stringify([b1, b2])}`);
    if (s2.ghost) errs.push('默寫的格子裡不應該有淡淡的字，也不應該有「描寫範字」按鈕');
    if (c.v !== '寫對了！') errs.push('自己寫：用了提示再照標準寫，應該寫對');
    if (!s2.over || s2.recs.length !== 3) errs.push(`自己寫 3 題，應該做完、存 3 筆紀錄，現在 ${s2.recs.length} 筆`);
    else {
      if (r1.layout !== 'pad' || r1.wOk !== true || r1.firstCorrect !== true || r1.wTotal !== 100 || r1.wMode !== 'free' || r1.rule !== 'retry') errs.push(`第 1 題的紀錄不對：${JSON.stringify({layout: r1.layout, wOk: r1.wOk, firstCorrect: r1.firstCorrect, wTotal: r1.wTotal, wMode: r1.wMode, rule: r1.rule})}`);
      if (!r1.wInk || r1.wInk.split(';').some(s => s.split(' ').length !== 24)) errs.push('筆跡每一筆要有 12 個點（x y 共 24 個數字）');
      if (r2.wOk !== false || r2.firstCorrect !== false || r2.passed !== true || r2.wrongCount !== 1 || !/少寫一筆/.test(r2.wErr)) errs.push(`第 2 題（少寫一筆、再寫對）的紀錄不對：${JSON.stringify({wOk: r2.wOk, firstCorrect: r2.firstCorrect, passed: r2.passed, wrongCount: r2.wrongCount, wErr: r2.wErr})}`);
      if (/描寫範字/.test(r3.hints) || /trace/.test(r3.hintSet) || !/提示下一筆/.test(r3.hints)) errs.push(`第 3 題只用了提示下一筆，「用到的提示」卻是「${r3.hints}」`);
      const x = s2.xl[1];
      if (!/^寫字・/.test(x['評量目標']) || x['寫對（程式判斷）'] !== '否' || x['檢查方式'] !== '寫完再檢查' || x['版面'] !== '書寫格子' || x['答錯規則'] !== '再寫一次') errs.push(`Excel 的寫字欄位不對：${JSON.stringify({目標: x['評量目標'], 程式: x['寫對（程式判斷）'], 方式: x['書寫練習方式'], 版面: x['版面'], 規則: x['答錯規則']})}`);
      if (s2.ok.some(v => v === true)) errs.push('老師專區應該先排除寫字紀錄（okRec），卻算進去了');
    }
    /* 5. 作答紀錄：看筆跡、改判 */
    const s5 = await page.evaluate(async () => {
      const sid = G.session; renderRecSheet(); openSheet("#recSheet");
      const b = document.querySelector(`[data-wrs="${sid}"]`); if (!b) return {err: '作答紀錄沒有「看筆跡、改判」'};
      b.click(); await __wait(100);
      const n = document.querySelectorAll("#recWr .wrdi polyline").length, j = document.querySelector('#recWr [data-wtj="1|1"]'); j.click();
      const r = records.filter(x => x.session === sid).sort((a, b) => a.at < b.at ? -1 : 1)[1];
      return {n, t: r.wTeacher, xl: COLS.find(c => c[0] === "寫對（老師判斷）")[1](r)};
    });
    if (s5.err) errs.push(s5.err);
    else if (!s5.n || s5.t !== true || s5.xl !== '是') errs.push(`改判：按「寫對」應該記進寫對（老師判斷）＝是，現在 ${s5.t}／${s5.xl}（畫了 ${s5.n} 筆筆跡）`);
    /* 9. 老師確認（9-2）和老師專區「寫字」分頁（9-1、9-3、9-4）：第 2 題老師改判寫對，其他 2 題按「其他題都和程式一樣」補成程式的 */
    const s9 = await page.evaluate(async () => {
      const sid = G.session, same = document.querySelector("#wrdSame"), out = {same: same && same.textContent};
      if (same) { same.click(); await __wait(50); }
      const rs = records.filter(x => x.session === sid);
      out.teacher = rs.map(r => r.wTeacher); out.done = (document.querySelector("#recWr .wrdsame") || {}).textContent || "";
      document.querySelector("#recSheet [data-close]") && document.querySelector("#recSheet [data-close]").click();
      await loadTeacher(); renderTeacher(); showScreen("#teacher");
      document.querySelector('#tTabs [data-ttab="write"]').click(); await __wait(50);
      const box = document.querySelector("#tSimple"), t0 = Date.now();
      while (!/最接近/.test(box.textContent) && Date.now() - t0 < 15000) await __wait(200);   /* 用存下的筆跡重算要下載 handwriting.js */
      out.text = box.textContent; out.hidden = box.hidden; out.chart = !!box.querySelector(".tchart svg");
      out.all = [...box.querySelectorAll("table.wtagree")][0].querySelector("tbody tr").textContent;
      out.noWrong = /還沒有寫錯的字/.test(box.textContent);   /* 3 題老師都判寫對 */
      showScreen("#setup");
      return out;
    });
    if (!/其他 2 題/.test(s9.same || '') || s9.teacher.some(v => v !== true) || !/每一題都有老師判斷/.test(s9.done)) errs.push(`「其他題都和程式一樣」應該把沒按的 2 題補成程式判斷（都是寫對）：${JSON.stringify({same: s9.same, teacher: s9.teacher, done: s9.done})}`);
    if (s9.hidden || !/默寫寫對率/.test(s9.text) || !s9.chart || !/錯誤類型/.test(s9.text)) errs.push(`老師專區「寫字」分頁應該有寫對率、折線圖、錯誤類型：${s9.text.slice(0, 200)}`);
    if (!/^全部3(67%|66%)/.test(s9.all.replace(/\s|（僅供參考）/g, ''))) errs.push(`一致率：3 題裡第 2 題程式沒寫對、老師寫對，應該是 3 題 67%，現在「${s9.all}」`);
    if (!/最接近/.test(s9.text)) errs.push('用存下的筆跡重算寬、中、嚴的一致率沒有出現');
    if (!s9.noWrong) errs.push('3 題老師都判寫對，「常寫錯的字」應該是「還沒有寫錯的字」');
    /* 3. 描寫練習（第 1 題第一筆寫成最後一筆）、筆順練習（照順序寫完） */
    for (const mode of ['trace', 'order']) {
      const s3 = await page.evaluate(async mode => {
        document.querySelector("#recSheet [data-close]") && document.querySelector("#recSheet [data-close]").click();
        __setup(mode, {qCount: 2}); await __start();
        for (let q = 0; q < 2; q++) {
          const t = Strokes.track(G.cur.it.c);
          if (q === 0 && mode === 'trace') { __write([t[t.length - 1]]); await __wait(60); var fx = !!document.querySelector("#wpFx line"); await __wait(900); }
          __write(t); await __wait(50); await __next();
        }
        await __wait(300);
        return {fx, recs: records.filter(r => r.session === G.session).map(r => ({wMode: r.wMode, firstCorrect: r.firstCorrect, wrongCount: r.wrongCount, wTol: r.wTol, rule: r.rule, wOk: r.wOk}))};
      }, mode);
      const r = s3.recs[0] || {};
      if (s3.recs.length !== 2) errs.push(`${mode}：寫 2 題應該存 2 筆紀錄，現在 ${s3.recs.length} 筆`);
      else if (mode === 'trace' && (!s3.fx || r.wrongCount !== 1 || r.firstCorrect !== false || r.wTol !== 'strict' || r.wMode !== 'trace' || r.rule !== 'stroke')) errs.push(`描寫練習：第一筆寫錯應該跳 ✘、答錯 1 次、第一次就答對＝否、寬鬆度嚴一級：${JSON.stringify({fx: s3.fx, ...r})}`);
      else if (mode === 'order' && (r.firstCorrect !== true || r.wrongCount !== 0 || r.wMode !== 'order' || r.wOk !== '')) errs.push(`筆順練習：照順序寫完應該第一次就答對、程式判斷空白：${JSON.stringify(r)}`);
    }
    /* 9（續）. 描寫第 1 題第一筆寫錯（一筆一筆檢查不是一次就寫對）→「寫字」分頁的常寫錯的字有它，點下去看到筆跡 */
    const s9b = await page.evaluate(async () => {
      renderTeacher(); showScreen("#teacher"); document.querySelector('#tTabs [data-ttab="write"]').click(); await __wait(50);
      const c = document.querySelector("#tSimple [data-twchar]"), out = {char: c && c.dataset.twchar};
      if (c) { c.click(); await __wait(50); out.ink = document.querySelectorAll("#tSimple .wrdi polyline").length; }
      document.querySelector('#tTabs [data-ttab="one"]').click(); showScreen("#setup");
      return out;
    });
    if (!s9b.char || !s9b.ink) errs.push(`常寫錯的字點下去應該看到每次的筆跡：${JSON.stringify(s9b)}`);
    /* 7. 闖關打怪獸：場景一個字停 1.8 秒，5 個字約 20 秒 */
    const s7 = await page.evaluate(async () => {
      const out = {caps: [], labs: [], progs: []};
      __setup("free", {qCount: 5, themePick: "space", theme: "space"}); state.wr.retry = 0;
      settings.practicePlay = "game"; settings.partner = false; render();   /* 不請學生選貼紙夥伴（前面幾段已經抽到貼紙） */
      out.play = document.querySelector("#playArea").textContent.replace(/\s+/g, "");
      out.lv = document.querySelectorAll("#playArea [data-wlv]").length; out.sum = document.querySelector("#sum").textContent;
      await __start();
      out.game = G.game; out.intro = document.querySelector("#pScene").hidden ? "" : document.querySelector("#sceneCap").textContent.trim();
      out.lab0 = (document.querySelector("#sceneLab") || {}).textContent;
      for (let q = 0; q < 5; q++) {
        for (let w = 0; w < 80 && !(G.pos === q && !document.querySelector("#pBody").hidden && document.querySelector("#wpDone")); w++) await __wait(100);
        if (G.pos !== q || !document.querySelector("#wpDone")) return {...out, err: `第 ${q + 1} 個字沒有出現寫字的格子`};
        const t = Strokes.track(G.cur.it.c);
        __write(q === 1 ? t.slice(0, Math.max(1, t.length - 2)) : t); document.querySelector("#wpDone").click(); await __wait(50); await __next(); await __wait(500);
        out.caps.push(document.querySelector("#pScene").hidden ? "" : document.querySelector("#sceneCap").textContent.trim());
        out.labs.push((document.querySelector("#sceneLab") || {}).textContent); out.progs.push(document.querySelector("#pProg").textContent);
      }
      for (let w = 0; w < 120 && !G.over; w++) await __wait(100);
      const recs = records.filter(r => r.session === G.session).sort((a, b) => a.at < b.at ? -1 : 1);
      return {...out, over: G.over, head: document.querySelector("#result .brand small").textContent,
        recs: recs.map(r => ({game: r.game, gameType: r.gameType, theme: r.theme, code: r.rewardCode, h: r.wOk === "" ? 3 : Handwriting.hearts(r.wTotal)}))};
    });
    if (s7.err) errs.push(`闖關打怪獸：${s7.err}`);
    else {
      if (!/闖關打怪獸/.test(s7.play) || !/寫字不能玩賓果/.test(s7.play) || !/寫完全部的字/.test(s7.play) || s7.lv || /每關/.test(s7.sum)) errs.push(`線上書寫第 4 步的「怎麼玩」不對（寫完全部的字打倒一隻，沒有「每關」）：${s7.play.slice(0, 80)}／${s7.lv}`);
      if (s7.game !== 'solo' || !/寫完全部的字/.test(s7.intro) || s7.lab0 !== '外星人還有 25 格血') errs.push(`一位學生寫 5 個字應該是個人遊戲、一隻 25 格血的外星人：${s7.game}／${s7.intro}／${s7.lab0}`);
      const hs = s7.recs.map(r => r.h), bad = s7.caps.slice(0, 4).filter((c, i) => !c.includes(`${hs[i]} 顆愛心`) || /過關/.test(c));
      if (bad.length || !/打敗外星人/.test(s7.caps[4]) || s7.progs.some(t => /關/.test(t))) errs.push(`闖關的場景不對（每個字打一下、打掉這個字的愛心數 ${hs.join("、")}、中間不過關、最後打敗外星人）：${JSON.stringify([s7.caps, s7.progs])}`);
      if (!s7.over || s7.head !== '寫字評量') errs.push(`闖關打完應該到結果畫面、標題「寫字評量」：${s7.over}／${s7.head}`);
      if (s7.recs.length !== 5 || s7.recs.some(r => r.game !== 'solo' || r.gameType !== 'fight' || r.theme !== 'space') || !s7.recs[4].code) errs.push(`闖關的紀錄要記遊戲、主題，最後一題有抽到的貼紙：${JSON.stringify(s7.recs)}`);
    }
    /* 8. 四種模式 */
    const s8 = await page.evaluate(async () => {
      const said = []; const sp = window.speak; window.speak = t => said.push(t);
      const out = {};
      const cards = () => [...document.querySelectorAll("#goals button.goal")].map(b => b.querySelector("b").textContent);
      __setup("free"); showStep(1); out.dict = cards();
      state.goal = "W6"; render(); out.teach = cards(); out.h1 = document.querySelector("#h1").textContent;
      /* 延伸造詞：找一個有 2 個以上語詞的字 */
      const c2 = Object.keys(WORDS).find(c => wrMoreWords(c, WORDS[c]).length);
      out.more = c2 ? {c: c2, w: WORDS[c2], more: wrMoreWords(c2, WORDS[c2])} : null;
      /* 抄寫（寫完再檢查） */
      __setup("free", {goal: "W6", qCount: 1}); showStep(4); out.chk6 = !!document.querySelector('[data-wchk].on'); out.sum6 = document.querySelector("#sum").textContent;
      await wrLoad(); startSession(); G.queue = G.queue.filter(it => Strokes.track(it.c)); document.querySelector("#introGo").click(); await __wait(200);
      const it = G.cur.it;
      out.stim = {b: (document.querySelector(".wrstimw b") || {}).textContent, c: it.c, pad: !!document.querySelector("#wpPad"), said: said.slice()};
      await __go();
      out.copy = {model: !!document.querySelector(".wrprompt .wrmodel"), pad: !!document.querySelector("#wpPad"), trace: !!document.querySelector("#wpTrace"), word: !!document.querySelector(".wrprompt .wrstimw")};
      __write(Strokes.track(it.c)); document.querySelector("#wpDone").click(); await __wait(50);
      out.review = {word: !!document.querySelector(".wrprompt .wrstimw"), said: said.length};
      await __next(); await __wait(300);
      out.r6 = records.filter(r => r.session === G.session).map(r => ({goal: r.goal, wMode: r.wMode, hints: r.hints, ok: r.wOk, start: r.wStartSec}));
      /* 遮擋書寫（CCC，看 2 秒）：看得到時寫不進去；遮住後「再看一次」；少寫一筆 → 打開比較（標出錯的筆）→ 蓋起來再寫 → 寫對 */
      __setup("free", {goal: "W7", qCount: 1}); state.wr.chk = {W7: true, dict: true}; render(); showStep(4);
      out.sum7 = document.querySelector("#sum").textContent; out.chk7 = !!document.querySelector("[data-wchk]"); out.mode7 = wrMode();
      startSession(); G.queue = G.queue.filter(it => Strokes.track(it.c)); document.querySelector("#introGo").click(); await __wait(200); await __go();
      const t7 = Strokes.track(G.cur.it.c), ink = () => document.querySelectorAll("#wpInk polyline").length;
      const count = () => { const n = document.querySelector(".wrcount .n"); return n ? n.textContent : ""; };
      out.cnt = [count()];
      out.bold = [...document.querySelectorAll(".wrcount text")].some(t => +getComputedStyle(t).fontWeight > 400);
      out.peek = {model: !!document.querySelector("#wpModel .wrmodel"), cover: !!document.querySelector(".wrcover"), word: !!document.querySelector(".wrprompt .wrstimw")};
      __write([t7[0]]); out.peek.n = G.cur.wr.strokes.length;
      await __wait(1050); out.cnt.push(count());
      await __wait(1150); out.covered = !!document.querySelector(".wrcover"); out.cnt.push(count());
      document.querySelector("#wpLook").click(); await __wait(50); out.again = !!document.querySelector("#wpModel .wrmodel"); out.cnt.push(count());
      await __wait(2200); out.cnt.push(count());
      __write(t7.slice(1)); document.querySelector("#wpDone").click(); await __wait(50);
      out.cmp = {v: document.querySelector(".wrverdict").textContent, btn: document.querySelector("#wpGo").textContent, open: !!document.querySelector("#wpModel .wrmodel"),
        marked: document.querySelectorAll(".wrcmp .bad, .wrcmp .miss, .wrcmp .extra, .wrlegend").length, word: !!document.querySelector(".wrprompt .wrstimw")};
      document.querySelector("#wpGo").click(); await __wait(50);
      out.again2 = {cover: !!document.querySelector(".wrcover"), n: ink(), st: document.querySelector("#wpStatus").textContent, word: !!document.querySelector(".wrprompt .wrstimw")};
      document.querySelector("#wpLook").click(); await __wait(2200);
      __write(t7); document.querySelector("#wpDone").click(); await __wait(50);
      out.cmp2 = {v: document.querySelector(".wrverdict").textContent, btn: document.querySelector("#wpGo").textContent};
      await __next(); await __wait(300);
      out.r7 = records.filter(r => r.session === G.session).map(r => ({goal: r.goal, wMode: r.wMode, hints: r.hints, first: r.firstCorrect, wrong: r.wrongCount, look: r.wLook, ok: r.wOk,
        xl: String(COLS.find(c => c[0] === "看範字次數")[1](r))}));
      /* 描寫：預設一筆一筆檢查、格子裡有淡淡的字；不勾時也有淡淡的字 */
      __setup("free", {goal: "W5", qCount: 1}); state.wr.chk = {W5: true}; render(); showStep(4);
      out.chk5 = !!document.querySelector('[data-wchk].on');
      document.querySelector('[data-wchk]').click(); out.mode5 = wrMode();
      startSession(); G.queue = G.queue.filter(it => Strokes.track(it.c)); document.querySelector("#introGo").click(); await __wait(200); await __go();
      out.ghost = document.querySelectorAll("#wpGhost path, #wpGhost text").length; out.word5 = !!document.querySelector(".wrprompt .wrstimw"); out.spk5 = !!document.querySelector(".wrprompt #wpSpk");
      __write(Strokes.track(G.cur.it.c)); document.querySelector("#wpDone").click(); await __wait(50); await __next(); await __wait(300);
      out.r5 = records.filter(r => r.session === G.session).map(r => ({goal: r.goal, wMode: r.wMode, tol: r.wTol}));
      out.xl = COLS.find(c => c[0] === "評量目標")[1]({goal: "W7"});
      window.speak = sp;
      return out;
    });
    {
      const x = s8;
      if (x.dict.join() !== '描寫,抄寫,遮擋書寫（CCC）,默寫,看注音寫國字,聽音寫字,看部件寫字,看遮擋寫國字' || x.teach.join() !== '描寫,抄寫,遮擋書寫（CCC）,默寫' || x.h1 !== '今天要用哪一種模式？')
        errs.push(`第 1 步應該先選模式（描寫、抄寫、遮擋書寫（CCC）、默寫），選默寫才有四種題目：${x.dict.join('、')}／${x.teach.join('、')}／${x.h1}`);
      if (!x.more || x.more.more.includes(x.more.w) || x.more.more.some(w => !w.includes(x.more.c))) errs.push(`延伸造詞應該是有這個字的其他語詞：${JSON.stringify(x.more)}`);
      if (x.chk6 || !/抄寫（教學模式/.test(x.sum6) || !/寫完再檢查/.test(x.sum6)) errs.push(`抄寫的第 4 步：預設不勾一筆一筆檢查、摘要寫教學模式：${x.sum6.slice(0, 80)}`);
      if (x.stim.b !== x.stim.c || x.stim.pad || !x.stim.said.length) errs.push(`教學模式一開始應該唸語詞、出現語詞（這個字標顏色），還沒有格子：${JSON.stringify(x.stim)}`);
      if (!x.copy.model || !x.copy.pad) errs.push('抄寫按「開始寫」以後，格子旁邊應該有範字');
      if (!x.review.word || x.review.said < 2) errs.push('教學模式寫完，語詞應該出現在畫面上、再唸一次');
      /* 教學模式寫的時候格子左邊不放語詞（2026-12-23 維護者決定：遮擋書寫遮住後語詞裡標顏色的字就是答案），只留喇叭；寫完才出現 */
      if (x.copy.word || x.peek.word || x.again2.word || x.word5 || !x.spk5) errs.push(`教學模式寫的時候格子左邊不應該有語詞（喇叭留著）：抄寫 ${x.copy.word}、遮擋看範字 ${x.peek.word}、蓋起來再寫 ${x.again2.word}、描寫 ${x.word5}／喇叭 ${x.spk5}`);
      if (!x.cmp.word) errs.push('遮擋書寫（CCC）寫好了打開比較時，語詞應該出現');
      if (x.copy.trace) errs.push('抄寫不應該有「描寫範字」（格子裡出現字就不是抄寫了）');
      const r6 = x.r6[0] || {};
      if (x.r6.length !== 1 || r6.goal !== 'W6' || r6.wMode !== 'free' || r6.ok !== true || r6.start === '') errs.push(`抄寫的紀錄不對：${JSON.stringify(x.r6)}`);
      if (!/範字看幾秒2 秒/.test(x.sum7) || !/打開比較，蓋起來再寫/.test(x.sum7) || /訂正/.test(x.sum7) || x.chk7 || x.mode7 !== 'free') errs.push(`遮擋書寫（CCC）的第 4 步：有看幾秒、寫錯了是打開比較、蓋起來再寫（沒有訂正），沒有一筆一筆檢查：${x.sum7.slice(0, 160)}／${x.chk7}／${x.mode7}`);
      if (!x.peek.model || x.peek.cover || x.peek.n !== 0 || !x.covered || !x.again) errs.push(`遮擋書寫（CCC）：範字看得到時不能寫，時間到遮住，按「再看一次」再出現：${JSON.stringify([x.peek, x.covered, x.again])}`);
      if (x.bold) errs.push('倒數的字不能用粗體（字型沒有粗體，iPad 會疊印成重影）');
      if (x.cnt.join() !== '2,1,,2,') errs.push(`遮擋書寫（CCC）看範字時格子上要倒數（看 2 秒是 2、1，遮住後消失，再看一次又從 2 開始）：${x.cnt.join()}`);
      if (!/比一比/.test(x.cmp.v) || x.cmp.btn !== '再寫一次' || !x.cmp.open || !x.cmp.marked) errs.push(`遮擋書寫（CCC）寫錯：打開比較（範字打開、標出錯的筆），按鈕「再寫一次」：${JSON.stringify(x.cmp)}`);
      if (!x.again2.cover || x.again2.n || !/再寫一次/.test(x.again2.st) || x.cmp2.v !== '寫對了！' || x.cmp2.btn !== '下一題') errs.push(`遮擋書寫（CCC）按「再寫一次」要蓋起來、格子清空，寫對就下一題：${JSON.stringify([x.again2, x.cmp2])}`);
      const r7 = x.r7[0] || {};
      if (x.r7.length !== 1 || r7.goal !== 'W7' || r7.wMode !== 'free' || r7.first !== false || r7.wrong !== 1 || r7.ok !== false || r7.look !== 2 || r7.xl !== '2' || !/再看一次/.test(r7.hints) || /一筆一筆檢查/.test(r7.hints))
        errs.push(`遮擋書寫（CCC）的紀錄不對（看範字次數 2、答錯 1 次）：${JSON.stringify(x.r7)}`);
      if (!x.chk5 || x.mode5 !== 'free' || !x.ghost) errs.push(`描寫：預設勾一筆一筆檢查，不勾時格子裡也有淡淡的字：${JSON.stringify([x.chk5, x.mode5, x.ghost])}`);
      const r5 = x.r5[0] || {};
      if (r5.goal !== 'W5' || r5.wMode !== 'free' || r5.tol !== 'strict') errs.push(`描寫（寫完再檢查）的紀錄要記 W5、寬鬆度嚴一級：${JSON.stringify(x.r5)}`);
      if (x.xl !== '寫字・遮擋書寫（CCC）') errs.push(`Excel「評量目標」應該是「寫字・遮擋書寫（CCC）」，現在「${x.xl}」`);
    }
    /* 10. 學生看到的成績：只換學生的螢幕，紀錄不變。同三個字、同樣的寫法（連成一筆、順序顛倒、少寫一筆），有選和沒選各寫一次 */
    const s10 = await page.evaluate(async () => {
      const out = {}, keys = ["wOk", "firstCorrect", "wrongCount", "passed", "wErr", "wTotal", "wStroke", "wOrder", "wStruct", "wInk"];
      for (const full of [true, false]) {
        __setup("free", {qCount: 3}); state.wr.retry = 0; showStep(4); render();
        const b = document.querySelector("[data-wfull]"); if (!b) return {err: '第 4 步沒有「看筆畫和筆順」'};
        if (state.wr.full !== full) b.click();
        const o = out[full] = {on: document.querySelector("[data-wfull]").getAttribute("aria-pressed"), sum: document.querySelector("#sum").textContent, q: []};
        await __start();
        const cs = Object.keys(BOOKS).flatMap(bk => Object.values(BOOKS[bk].lessons).flatMap(l => [...l.write])).filter((c, i, a) => a.indexOf(c) === i && (Strokes.track(c) || []).length === 5).slice(0, 3);
        G.queue.forEach((it, i) => { it.c = cs[i]; });
        newItem(G.queue[0]); await __wait(50);
        for (let q = 0; q < 3; q++) {
          const t = Strokes.track(G.cur.it.c);
          __write(q === 0 ? [[...t[0], ...t[1]], ...t.slice(2)] : q === 1 ? t.slice().reverse() : t.slice(0, -1));
          document.querySelector("#wpDone").click(); await __wait(50);
          o.q.push({v: document.querySelector(".wrverdict").textContent, h: document.querySelectorAll(".wrhearts .on").length, turn: !!document.querySelector(".wrturn"), miss: document.querySelectorAll(".wrcmp .std .miss").length});
          await __next();
        }
        await __wait(300);
        o.first = document.querySelector("#rList .big").textContent;
        o.recs = JSON.stringify(records.filter(r => r.session === G.session).map(r => keys.map(k => r[k])));
        o.wOk = records.filter(r => r.session === G.session).map(r => r.wOk);
      }
      /* 只看字形準不準（課本字每 40 個挑一個、筆跡加一點固定的抖動）：連兩筆、連三筆多半要算對，少一筆多半要抓到 */
      let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647 - .5;
      const cs = Object.keys(STROKE_TRACK).filter((c, i) => i % 40 === 4 && Strokes.track(c).length >= 4), n = {two: 0, three: 0, less: 0, all: cs.length};
      for (const c of cs) {
        const m = Strokes.track(c).map(s => { const dx = rnd() * 40, dy = rnd() * 40; return s.map(([x, y]) => [(x + dx) * .7 + 60, (y + dy) * .7 + 50]); }), h = Math.floor(m.length / 2) - 1;
        const good = w => Handwriting.cover(c, w).correct || Handwriting.unjoin(c, w).correct;
        if (good([...m.slice(0, h), [...m[h], ...m[h + 1]], ...m.slice(h + 2)])) n.two++;
        if (good([...m.slice(0, h), [...m[h], ...m[h + 1], ...m[h + 2]], ...m.slice(h + 3)])) n.three++;
        if (good(m.filter((_, i) => i !== h))) n.less++;
      }
      out.sim = n;
      __setup("order"); showStep(4); render(); out.chk = !!document.querySelector("[data-wfull]"); state.wr.full = false; out.chkFull = wrShowFull(); state.wr.full = true;
      return out;
    });
    if (s10.err) errs.push(s10.err);
    else {
      const f = s10.true, n = s10.false, ok = q => q.v === '寫對了！';
      if (f.on !== 'true' || n.on !== 'false' || !/看筆畫和筆順/.test(f.sum) || !/只看字形/.test(n.sum)) errs.push('「看筆畫和筆順」按了要切換，摘要跟著變');
      if (ok(f.q[0]) || !ok(f.q[1]) || f.q[1].h >= 5 || !f.q[1].turn || ok(f.q[2]) || f.first !== '1 題') errs.push(`有選「看筆畫和筆順」：連成一筆沒寫對、順序顛倒寫對但愛心變少並提醒、少一筆沒寫對，結果畫面 1 題：${JSON.stringify([f.q, f.first])}`);
      if (!ok(n.q[0]) || n.q[0].h !== 5 || !ok(n.q[1]) || n.q[1].h !== 5 || n.q[1].turn || ok(n.q[2]) || !n.q[2].miss || n.first !== '2 題') errs.push(`沒選「看筆畫和筆順」：連成一筆、順序顛倒都寫對 5 顆，少一筆沒寫對、標出來，結果畫面 2 題：${JSON.stringify([n.q, n.first])}`);
      if (f.recs !== n.recs || f.wOk.join() !== 'false,true,false') errs.push(`有沒有選「看筆畫和筆順」，作答紀錄要一樣（都看筆畫）：${f.wOk}／${n.wOk}`);
      const m = s10.sim;
      if (m.all < 20 || m.two < m.all * .85 || m.three < m.all * .8 || m.less > m.all * .15) errs.push(`只看字形（手有點抖）：試了 ${m.all} 個字，連兩筆算對 ${m.two}、連三筆算對 ${m.three}（要八成以上）、少一筆卻算對 ${m.less}（不能超過一成五）`);
      if (s10.chk || !s10.chkFull) errs.push('一筆一筆檢查一定看筆畫和筆順，第 4 步不能選');
    }
    /* 8b. 看遮擋寫國字的題目不能跑出題目欄（題目欄比遮擋字窄時要跟著縮小） */
    for (const vp of [{width: 1280, height: 800}, {width: 1180, height: 820}]) {
      await page.setViewportSize(vp);
      const w4 = await page.evaluate(async () => {
        __setup("free", {goal: "W4", qCount: 1}); await __start(); await __wait(100);
        const z = document.querySelector(".wrprompt .wmzy"), p = document.querySelector(".wrprompt");
        if (!z || !p) return {err: "沒有看遮擋寫國字的題目"};
        const a = z.getBoundingClientRect(), b = p.getBoundingClientRect();
        const out = {q: [Math.round(a.left), Math.round(a.right)], col: [Math.round(b.left), Math.round(b.right)], fit: a.left >= Math.max(0, b.left - 1) && a.right <= b.right + 1};
        __write(Strokes.track(G.cur.it.c)); document.querySelector("#wpDone").click(); await __wait(50); await __next(); await __wait(300);
        return out;
      });
      if (!w4.fit) errs.push(`看遮擋寫國字的題目跑出左邊的題目欄（${vp.width}×${vp.height}）：${JSON.stringify(w4)}`);
    }
    await page.setViewportSize({width: 1280, height: 800});
    /* 8c. 寫字時頁面固定（2026-12-24 維護者用平板抄寫，頁面跟著筆上下滑）：平板直拿、橫拿，寫字的畫面都放得進螢幕、觸控不能捲動；看標準字時可以捲動 */
    for (const vp of [{width: 800, height: 1150}, {width: 1180, height: 740}]) for (const goal of ["W1", "W4", "W5", "W6", "W7"]) {
      await page.setViewportSize(vp);
      const m = await page.evaluate(async goal => {
        __setup(goal === "W5" ? "trace" : "free", {goal, qCount: 1}); await __start(); await __wait(50);
        const d = document.documentElement, ta = () => getComputedStyle(document.querySelector("#play")).touchAction, out = {over: d.scrollHeight - innerHeight, lock: ta(), pad: document.querySelector("#wpPad").getBoundingClientRect().width, px: document.querySelector(".wrpadbox").style.width};
        const te = new Event("touchstart", {bubbles: true, cancelable: true}); document.querySelector("#wpPad").dispatchEvent(te); out.touch = te.defaultPrevented;
        if (goal === "W7") await __wait(2200);
        __write(Strokes.track(G.cur.it.c)); if (goal !== "W5") document.querySelector("#wpDone").click(); await __wait(50);
        out.after = ta(); await __next(); await __wait(200);
        return out;
      }, goal);
      if (m.over > 1 || m.lock !== 'none' || m.after === 'none' || m.pad < 300 || !/px$/.test(m.px) || !m.touch) errs.push(`${goal}（${vp.width}×${vp.height}）寫字時頁面要放得進螢幕、不能捲動，格子大小要寫死成 px（不然 iPad 每寫一筆版面會跳一下）：${JSON.stringify(m)}`);
    }
    await page.setViewportSize({width: 1280, height: 800});
    /* 6. 平板：QR code 帶書寫設定 → 平板寫 → 分包送出 → 老師電腦拆包 */
    const tab = await page.evaluate(() => {
      __setup("free", {answer: "qr", kids: new Set(["T1"]), qCount: 12, goal: "W2"});
      settings.tabletForm = {id: "TESTFORM", entry: "123"}; state.wr.retry = 0;
      const p = tabletPack();
      return {wo: p.st.wo, url: location.href.split("#")[0] + "#t=" + b64url(JSON.stringify(p))};
    });
    if (!tab.wo || !tab.wo.chk || tab.wo.chk.dict || !Array.isArray(tab.wo.hints)) errs.push('平板的 QR code 沒有帶書寫設定（tabletPack 的 st.wo）');
    const tp = await open(tab.url.slice(base.length), {width: 1024, height: 768});
    const posts = [];
    tp.on('request', q => { if (q.url().startsWith('https://docs.google.com/')) posts.push(q.postData() || ''); });
    await tp.waitForFunction(() => document.querySelector("#tpLoad").hidden, null, {timeout: 30000}).catch(() => errs.push('平板一直停在下載畫面'));
    await tp.evaluate(HELP);
    const t6 = await tp.evaluate(async () => {
      if (!state.wOnline) return {err: '平板沒有讀到「線上書寫」'};
      document.querySelector("#tpList button").click(); await __wait(150);
      document.querySelector("#tpConfirm .go").click(); await __wait(300);
      G.queue = G.queue.filter(it => Strokes.track(it.c));
      document.querySelector("#introGo").click(); await __wait(200);
      if (!document.querySelector("#wpPad")) return {err: '平板開始後沒有寫字的格子'};
      while (G && !G.over && document.querySelector("#wpPad")) { __write(Strokes.track(G.cur.it.c)); document.querySelector("#wpDone").click(); await __wait(30); await __next(); }
      await __wait(1500);
      return {n: G.queue.length, send: document.querySelector("#rSend").textContent};
    });
    await tp.waitForTimeout(500);
    if (t6.err) errs.push(t6.err);
    else {
      const packs = posts.map(x => [...new URLSearchParams(x).values()][0] || '');
      if (!/已經把/.test(t6.send) || packs.length < 2) errs.push(`平板寫 ${t6.n} 題，應該照字數分成好幾包送出：送了 ${packs.length} 包，畫面「${t6.send.trim().slice(0, 30)}」`);
      if (packs.some(s => s.length > 16000)) errs.push(`平板的一包超過 1.6 萬字（${packs.map(s => s.length).join("、")}），Google 表單可能收不到`);
      const back = await page.evaluate(packs => { const rs = []; for (const s of packs) { const d = JSON.parse(s); for (const row of d.records) rs.push(tabletUnpack(d.head, row)); } return rs.map(r => ({ink: !!r.wInk, mode: r.wMode, ans: r.answer, tol: r.wTol})); }, packs);
      if (back.length !== t6.n || back.some(r => !r.ink || r.mode !== 'free' || r.ans !== 'qr')) errs.push(`老師電腦拆包後的寫字紀錄不完整（${back.length}／${t6.n} 題）`);
    }
    await tp.close();
    /* 8d. 按鈕圖示（2026-12-31）：每個按鈕都有圖示、文字還在 */
    const ic = await page.evaluate(async () => {
      __setup("free", {goal: "W7"}); await wrLoad(); startSession(); document.querySelector("#introGo").click(); await __wait(200);
      const ok = (id, t) => { const b = document.querySelector(id); return b && b.querySelector("svg path") && b.textContent.trim() === t ? "" : t; };
      const bad = [ok("#wpStart", "開始寫")]; document.querySelector("#wpStart").click();
      for (let i = 0; i < 60 && !document.querySelector("#wpLook"); i++) await __wait(100);
      bad.push(ok("#wpLook", "再看一次"), ok("#wpDone", "寫好了"), ok("#wpUndo", "擦掉一筆"), ok("#wpClear", "全部擦掉"), ok("#wpNext", "提示下一筆"));
      G.over = true; showScreen("#setup"); return bad.filter(Boolean);
    });
    if (ic.length) errs.push(`寫字畫面的按鈕少了圖示或文字：${ic.join("、")}`);
    /* 9. 寫字的回家學習單（2026-12-31）：第 1 步的卡片 → 預設勾描寫、抄寫，每課抽 10 題 → 產生 QR code；書寫設定用預設值（不跟著老師在第 4 步改過的）；
       平板打開 → 寫 → 紀錄標成回家（place＝home）；老師專區「回家作業」看得到，程式不能判斷的字不算答錯 */
    const hs = await page.evaluate(async () => {
      __setup("free"); state.wr.tol = "loose"; settings.tabletForm = {id: "TESTFORM", entry: "123"};
      const before = JSON.stringify([state.goal, state.wr.tol, state.lessons]);
      showStep(1); const card = document.querySelector("#hwCard"); if (!card) return {err: '寫字評量第 1 步沒有「回家學習單」卡片'};
      card.click();
      const on = [...document.querySelectorAll("#hmOpts [data-g]")], out = {all: on.map(i => i.dataset.g).join(), on: on.filter(i => i.checked).map(i => i.dataset.g).join()};
      document.querySelector("#hmOpts [data-s]").click(); document.querySelector("#hwLessons [data-k]").click(); document.querySelector("#hwMake").click();
      for (let i = 0; i < 50 && !document.querySelector("#hmPages .hmqr svg"); i++) await __wait(100);
      Object.assign(out, {qr: document.querySelectorAll("#hmPages .hmqr svg").length, text: document.querySelector("#hmPages").textContent, urls: Object.fromEntries(HOME_GOALS.map(g => [g, homeUrl("T1", g, hw.lessons[0]).url]))});
      out.same = before === JSON.stringify([state.goal, state.wr.tol, state.lessons]);
      document.querySelector("#hmClose").click();
      return out;
    });
    if (hs.err) errs.push(hs.err);
    else {
      if (hs.all !== 'W5,W6,W7,W1,W2,W3,W4' || hs.on !== 'W5,W6') errs.push(`寫字的回家學習單應該有 7 種、預設勾描寫和抄寫：有 ${hs.all}，勾 ${hs.on}`);
      if (hs.qr !== 2 || !/描寫/.test(hs.text) || !/抄寫/.test(hs.text) || (hs.text.match(/10 題/g) || []).length !== 2) errs.push(`寫字的回家學習單應該有描寫、抄寫 2 個 QR code、各 10 題（畫出 ${hs.qr} 個）`);
      if (!hs.same) errs.push('產生回家學習單以後，老師原本的設定被改掉了');
      for (const [g, url] of Object.entries(hs.urls)) {
        const hp = await open(url.slice(base.length), {width: 820, height: 1180});
        await hp.waitForFunction(() => document.querySelector("#tpLoad").hidden, null, {timeout: 30000}).catch(() => errs.push(`回家學習單 ${g}：平板一直停在下載畫面`));
        await hp.evaluate(HELP);
        const r = await hp.evaluate(async () => {
          const out = {goal: state.goal, wo: state.wOnline, tol: state.wr.tol, n: state.qCount};
          document.querySelector("#tpList button").click(); await __wait(150);
          document.querySelector("#tpConfirm .go").click(); await __wait(400);
          if (document.querySelector("#introGo") && !document.querySelector("#wpPad")) { document.querySelector("#introGo").click(); await __wait(300); }
          await __go(); out.pad = !!document.querySelector("#wpPad"); out.home = !!(TABLET && TABLET.h); out.len = G ? G.queue.length : 0;
          return out;
        });
        if (r.goal !== g || !r.wo || !r.home || !r.pad || r.tol !== 'mid' || r.len !== 10) errs.push(`回家學習單 ${g}：平板打開後不對（${JSON.stringify(r)}）`);
        if (g === 'W6') {   /* 抄寫整份寫完，看紀錄 */
          const home = [];
          hp.on('request', q => { if (q.url().startsWith('https://docs.google.com/')) home.push([...new URLSearchParams(q.postData() || '').values()][0] || ''); });
          await hp.evaluate(async () => { for (let i = 0; i < 20 && G && !G.over && document.querySelector("#wpPad"); i++) {
            __write(Strokes.track(G.cur.it.c) || [[[100, 100], [300, 300]]]); document.querySelector("#wpDone").click(); await __wait(1500); await __next(); await __wait(1500); } await __wait(1500); });
          const tb = await page.evaluate(async packs => {
            const rs = packs.flatMap(s => { const d = JSON.parse(s); return d.records.map(row => tabletUnpack(d.head, row)); });
            const out = {n: rs.length, home: rs.every(r => isHome(r) && r.goal === "W6")};
            if (!rs.length) return out;
            rs.forEach(r => { r.wOk = r.firstCorrect = true; r.wTeacher = ""; }); rs[0].wOk = rs[0].firstCorrect = ""; rs[1].wOk = rs[1].firstCorrect = false; rs[1].wTeacher = true;   /* 一題程式不能判斷、一題老師改判成寫對 */
            const keep = records; records = rs;
            await loadTeacher();
            T.homeRange = "all"; renderHome(); out.text = document.querySelector("#tResult").textContent; records = keep;
            return out;
          }, home);
          if (tb.n !== 10 || !tb.home) errs.push(`回家學習單寫完送出的紀錄應該 10 題、都標成回家：${tb.n} 題、${tb.home}`);
          else if (!/抄寫/.test(tb.text) || !/100%/.test(tb.text) || !/1 題等老師看筆跡/.test(tb.text)) errs.push(`老師專區「回家作業」的寫字紀錄不對：${(tb.text || "").slice(-120)}`);
        }
        await hp.close();
      }
    }
    await page.close();
  } catch (e) { errs.push(`測試中斷：${e.message.split('\n')[0]}`); }
  return errs;
};
