/* =========================================================
   線上書寫試寫頁的「計分怎麼算」window.Explain（2026-12-21；給老師對照程式怎麼算分，規則見 docs/plans/writing-v3.md 第 1、3、6 節）
   只把 Handwriting.score、cover 已經算好的結果換成文字和表格，自己不重算、不改判斷；門檻數字直接讀 Handwriting.TOL，
   改了 shared/handwriting.js 的門檻這裡會跟著變，但改了「怎麼算」要一起改這裡的說明文字。
   Explain.free(score 的結果, cover 的結果)：自己寫（寫完再判斷）；Explain.practice(cur)：描寫練習、筆順練習。都回傳 HTML。
   ========================================================= */
window.Explain = (() => {
  const T = () => Handwriting.TOL, NAME = () => Handwriting.TOL_NAME;
  const pc = x => Math.round(x * 100) + "%";
  const yes = b => b ? "✔" : "✘";
  /* 某一項門檻三級的數字：「18%（寬 25%、嚴 12%）」，現在選的那一級放前面 */
  const lim = (tol, key, fmt) => `${fmt(T()[tol][key])}（${["loose", "mid", "strict"].filter(t => t !== tol).map(t => `${NAME()[t]} ${fmt(T()[t][key])}`).join("、")}）`;
  const deg = x => x + "°";

  /* 每個字都一樣的規則 */
  function rules(tol){
    return `<p class="note" style="margin:8px 0 2px"><b>判斷的規則</b>（每個字都一樣；數字是寬鬆度「${NAME()[tol]}」的界線，以字的大小為準）</p><ol class="how">
<li><b>對齊</b>：先把寫的字縮放、移動到和標準字一樣大（長寬比最多拉 0.7～1.4 倍），再用配得好的筆重新對齊一次。少寫了最外圍的一筆或一整塊部件時外框會變小，所以也試「假設少了某一筆、某一塊部件」，挑寫對最多筆的那一種對齊。</li>
<li><b>配對</b>：寫的每一筆配一筆最像的標準筆畫（位置和形狀越接近越先配，兩筆差不多時照寫的順序配）。配不到的標準筆畫＝<b>少寫</b>，配不到的筆＝<b>多寫</b>。</li>
<li><b>每一對比三樣</b>：
  <ul><li>位置：起筆和收筆離標準多遠，平均不超過字大小的 ${lim(tol, "pos", pc)}。倒著寫的也算位置對。</li>
  <li>筆形：把這一筆移到標準的位置，形狀差不超過 ${lim(tol, "shape", pc)}，每一小段的走向差不超過 ${lim(tol, "bend", deg)}，而且方向沒有偏。</li>
  <li>方向：起筆到收筆的方向差在 ${lim(tol, "dir", deg)}以內算對；差超過 135° 算<b>倒著寫</b>（算筆順錯）；中間算<b>偏了</b>（算筆形錯）。</li>
  <li>點和很短的筆（不到字大小的 12%）不看方向和走向。</li>
  <li>結尾往左上收的一段：標準字上被別的筆蓋住的是<b>收筆</b>（日、目、白的橫折），有沒有寫都算對；露在外面的是<b>鉤</b>（月、刀、小、可），寫到最下面要往回勾，至少有標準鉤的 ${(Handwriting.HOOK[tol] ? Math.round(Handwriting.HOOK[tol].len * 100) : "—")}% 長（寬 ${Math.round(Handwriting.HOOK.loose.len * 100)}%、中 ${Math.round(Handwriting.HOOK.mid.len * 100)}%、嚴 ${Math.round(Handwriting.HOOK.strict.len * 100)}%）、方向接近，沒勾算筆形不對。</li></ul></li>
<li><b>筆順</b>：照寫的順序，找出「配到的標準筆畫編號一路變大」最長的一串，這一串裡沒有倒著寫的筆算筆順對。所以少寫一筆，後面的筆不會全部變成順序錯。</li>
<li><b>四個百分比</b>的分母：標準筆數和寫的筆數，哪個多用哪個（多寫的筆也會拉低分數）。</li>
<li><b>字形吻合（試驗）</b>：不管寫幾筆、先寫哪一筆，對齊後每一筆標準筆畫要被筆跡蓋到八成以上（筆跡的走向要接近，橫的蓋不到豎的），而且多出來的筆跡不超過一成。只給老師比較，不影響愛心和寫對。</li>
</ol>`;
  }

  /* 自己寫：這個字的每一筆和算式 */
  function free(r, cv){
    const D = Math.max(r.n, r.m), used = r.per.filter(p => p.j >= 0);
    const cnt = f => used.filter(f).length;
    const dirText = p => p.dir === "reverse" ? "✘ 倒著寫" : p.dir === "turn" ? "✘ 偏了" : "✔";
    const rows = r.per.map((p, i) => p.j < 0
      ? `<tr><td>第 ${i + 1} 筆</td><td>沒配到（多寫）</td><td>—</td><td>—</td><td>—</td><td>—</td><td>✘</td></tr>`
      : `<tr><td>第 ${i + 1} 筆</td><td>第 ${p.j + 1} 筆</td><td>${yes(p.pos)}</td><td>${yes(p.shape)}${p.hook === false ? "（少了鉤）" : ""}</td><td>${dirText(p)}</td><td>${yes(p.order)}</td><td>${yes(p.ok)}</td></tr>`)
      .concat(r.missing.map(j => `<tr><td>—</td><td>第 ${j + 1} 筆（少寫）</td><td>—</td><td>—</td><td>—</td><td>—</td><td>✘</td></tr>`)).join("");
    const f = (name, what, k, v) => `<li><b>${name}</b>＝${what} ${k} 筆 ÷ ${D} ＝ <b>${v}%</b></li>`;
    const why = [r.m !== r.n ? `筆數不一樣（標準 ${r.n} 畫、寫了 ${r.m} 筆）` : "", r.missing.length ? `少寫第 ${r.missing.map(j => j + 1).join("、")} 筆` : "",
      used.some(p => !p.ok) ? `第 ${r.per.map((p, i) => p.j >= 0 && !p.ok ? i + 1 : 0).filter(Boolean).join("、")} 筆的位置或筆形不對` : ""].filter(Boolean);
    const low = cv ? cv.per.map((x, j) => x < .8 ? `第 ${j + 1} 筆只蓋到 ${pc(x)}` : "").filter(Boolean) : [];
    const covLine = cv ? `<li><b>字形吻合（試驗）</b>：${low.length ? `沒蓋到八成的有 ${low.join("、")}` : "每一筆標準筆畫都蓋到八成以上"}；多出來的筆跡 ${pc(cv.extra)}${cv.extra > .1 ? "（超過一成）" : "（不超過一成）"} → ${cv.correct ? "✔" : "✘"}</li>` : "";
    return `<p class="note" style="margin:6px 0 2px"><b>這個字怎麼算</b>（「${r.c}」，寬鬆度「${NAME()[r.tol]}」）：標準 ${r.n} 畫、寫了 ${r.m} 筆，分母用比較多的 ${D}。</p>
<table class="how"><tr><th>寫的</th><th>配到標準</th><th>位置</th><th>筆形</th><th>方向</th><th>筆順</th><th>這一筆對</th></tr>${rows}</table>
<ul class="how">${f("筆畫", "筆形 ✔ 的", cnt(p => p.shape), r.pct.stroke)}${f("筆順", "筆順 ✔ 的", cnt(p => p.order), r.pct.order)}${f("結構", "位置 ✔ 的", cnt(p => p.pos), r.pct.struct)}${f("綜合", "位置和筆形都 ✔ 的", cnt(p => p.ok), r.pct.total)}
<li><b>愛心</b>＝綜合 ${r.pct.total}% 每 20% 一顆（不滿 20% 也算一顆，有寫就至少一顆）＝ <b>${r.hearts} 顆</b></li>
<li><b>寫對</b>＝筆數一樣、沒有少寫、每一筆位置和筆形都對（筆順、方向不算）→ ${r.correct ? "✔ 寫對" : `✘ 沒寫對：${why.join("；")}`}</li>${covLine}</ul>` + rules(r.tol);
  }

  /* 描寫練習、筆順練習 */
  function practice(cur){
    const r = cur.res, t = cur.tolUsed, n = r.n;
    const rows = cur.errs.map((e, k) => `<tr><td>第 ${k + 1} 筆</td><td>${yes(!e.length)}</td><td>${e.length}</td><td>${e.map(x => x.error + (x.wrote >= 0 ? `（寫成第 ${x.wrote + 1} 筆）` : "")).join("、") || "—"}</td></tr>`).join("");
    const al = cur.alarms.length ? `<li>老師按「其實是對的」的 ${cur.alarms.length} 次算一次就寫對，不算錯。</li>` : "";
    return `<p class="note" style="margin:6px 0 2px"><b>這個字怎麼算</b>（「${cur.c}」，${cur.mode === "trace" ? "描寫練習" : "筆順練習"}，寬鬆度「${NAME()[t]}」）</p>
<table class="how"><tr><th>標準</th><th>一次就寫對</th><th>寫錯幾次</th><th>錯在哪裡</th></tr>${rows}</table>
<ul class="how"><li><b>愛心</b>＝一次就寫對的 ${r.first} 筆 ÷ ${n} 筆 ＝ ${r.pct}%，每 20% 一顆（有寫就至少一顆）＝ <b>${r.hearts} 顆</b></li>${al}</ul>
<p class="note" style="margin:8px 0 2px"><b>判斷的規則</b></p><ol class="how">
<li>每寫完一筆就檢查是不是「下一筆」：位置、筆形、方向都要對，界線和「自己寫」一樣（寬鬆度「${NAME()[t]}」：位置 ${pc(T()[t].pos)}、筆形 ${pc(T()[t].shape)}、走向 ${T()[t].bend}°、方向 ${T()[t].dir}°）。寫錯的那一筆不算，要重寫。</li>
<li>${cur.mode === "trace"
    ? "描寫練習：字就畫在格子裡，不移動對齊，要描在字上；寬鬆度自動嚴一級（中→嚴、寬→中、嚴→嚴）。"
    : "筆順練習：照前面寫對的筆把寫的字對齊到標準字（寫對 1～2 筆只縮放、移動，3 筆以上也調長寬比）。第一筆還不知道字寫多大，用格子本身判斷位置、位置的界線放寬到「寬」；筆形和方向對、又沒有明顯比較像別的筆，位置差一點也收下。"}</li>
<li>錯在哪裡怎麼分：位置和形狀對但倒著寫＝<b>方向相反</b>；明顯比較像還沒寫的另一筆＝<b>順序不對</b>（寫成第幾筆）；形狀不像＝<b>筆形不對</b>；其他＝<b>位置偏移</b>。</li>
</ol>`;
  }
  return {free, practice};
})();
