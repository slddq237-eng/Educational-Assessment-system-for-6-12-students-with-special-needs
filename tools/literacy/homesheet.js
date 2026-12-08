/* 回家練習單（2026-12-08 新增）：老師選好學生、評量目標、課別後，一個按鈕做出「每位學生一張」的 A4，
   上面有學生名字和一個 QR code，用瀏覽器的列印存成 PDF 或直接印出來。
   維護者決定：①回家只是練習，結果不傳回老師（不用 Google 表單）；②只開放練習，正式評量留在教室；
   ③名字只印在紙上，QR code 裡不放名字（每人一個 QR code，裡面只有這位學生的代號）。
   QR code 內容和平板作答同一套（tablet.js 的 tabletPack，h:1 表示回家練習），所以學生掃了以後的流程一樣。 */
function homeSheet(){
  const codes = selKids(), msg = t => { const m = $("#homeMsg"); m.textContent = t; m.hidden = !t; };
  if(state.kind === "formal") return msg("回家練習單只能用在練習。請先把「練習／正式評量」改成練習。");
  if(!codes.length) return msg("請先選學生。");
  if(!state.lessons.length) return msg("請先選課次。");
  if(location.protocol === "file:") return msg("這個網頁是從電腦裡的檔案打開的，學生掃了打不開。請用網站網址打開識字評量，再產生。");
  msg("");
  loadQr().then(() => {
    const base = location.href.split("#")[0], g = GOALS.find(x => x.id === state.goal), q = quizPlan();
    const what = `${g.name}・${lessonsText()}・${state.mode === "flu" ? "流暢性" : `${q.count} 題`}`;
    const today = new Date().toLocaleDateString("zh-TW");
    const pages = codes.map(c => {
      const k = kidBy(c), qr = qrcode(0, "L");
      qr.addData(base + "#t=" + b64url(JSON.stringify(tabletPack([c], true)))); qr.make();
      return `<section class="hmpage">
        <h1>回家練習單</h1>
        <div class="hmwho">${Rewards.avatarHtml(c)}<span>${esc(kidShow(k))}</span></div>
        <p class="hmwhat">${esc(what)}</p>
        <div class="hmqr">${qr.createSvgTag({cellSize:4, margin:2, scalable:true, alt:"回家練習的 QR code"})}</div>
        <ol class="hmsteps"><li>用平板或手機的相機對準上面的 QR code，點出現的網址。</li><li>點自己的頭像，再按「是我，開始！」。</li><li>聽題目，點出答案，做完就完成了！</li></ol>
        <p class="hmnote">這是練習，不會打分數，也不會傳給老師。要有網路才打得開；做完可以再玩一次。</p>
        <p class="hmfoot">${esc(today)}</p></section>`;
    });
    $("#hmPages").innerHTML = pages.join("");
    $("#hmCount").textContent = `${codes.length} 張（每位學生一張）`;
    $("#hmPrint").hidden = false;
  }).catch(() => msg("QR code 元件載入失敗，請重新整理網頁再試。"));
}
$("#homeBtn").onclick = homeSheet;
$("#hmClose").onclick = () => { $("#hmPrint").hidden = true; document.body.classList.remove("hm-on"); };
$("#hmDo").onclick = () => { document.body.classList.add("hm-on"); print(); };
addEventListener("afterprint", () => document.body.classList.remove("hm-on"));
