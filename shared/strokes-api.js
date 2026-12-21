/* =========================================================
   教育部筆畫入口 window.Strokes（2026-11-21 從識字評量 data.js、play.js 和練習簿 index.html 合併出來，兩邊原本各寫一份）
   筆畫資料是 shared/stroke-parts.js 的 STROKE_DATA（make_ruler.py 產生；2026-12-07 起每一筆只存一次）：
   字 → s 每一筆的外形 SVG 路徑（座標 0～512，y 往下；每一筆以 M 開頭）、b 全部筆畫外框 [x0,y0,x1,y1]、
   r1、r2 部件表第一層、第二層每塊是第幾畫（"1-3;4-8"，不連續用逗號）、g 練習簿褪除的分組（同樣寫法）、o 包圍字的書寫順位、l g 和部件表第一層一塊對一塊。
   來源與授權見 docs/materials/stroke-data.md（教育部回信同意：筆畫原樣、只縮放不變形、要標出處、免費無廣告）。
   載入順序：放在用到它的程式之前；這個檔案的網址帶網頁的版本號（?v=）。
   筆畫檔有自己的版本號 DATA_V（2026-12-11 維護者決定，docs/decisions/2026-12-11-stroke-data-version.md）：是 stroke-parts.js 內容算出來的指紋，
     筆畫資料沒變，網址就不變，老師的瀏覽器用存著的那份，不用每次網站更新都重新下載約 1.8 MB；
     筆畫資料一變，指紋跟著變，就會下載新的。DATA_V 由 docs/scripts/bump.js 自動更新，check.js 檢查和筆畫檔對不對得上（對不上是錯誤）。

   Strokes.load(waitMs)：下載筆畫檔（只載一次；載不到不會壞，之後可以再試）；有 waitMs 時最多等這麼久就先往下走
   Strokes.ready()：筆畫檔已經載好了沒
   Strokes.tried：試過了沒（載好、載不到、或等超過 waitMs 都算）；還沒試過時，呼叫的程式可以先當作「載得到」
   Strokes.of(c)：這個字的部件筆畫（相容 2026-12-07 以前的格式）：{b, p 每塊的路徑（照 g）, l, o, q 第二層每塊的路徑（照 r2）}；沒有 g 的字回傳 null
   Strokes.part(c, 層, i)：第一層（1）或第二層（2）第 i 塊（0 起算）的筆畫路徑，沒有就 null；Strokes.parts(c, 層)：每塊的路徑陣列，沒有就 null
   Strokes.whole(c)：整個字的筆畫路徑，沒有就 null；Strokes.each(c)：每一筆各自的路徑陣列（線上書寫畫標準字、提示下一筆用），沒有就 null；
   Strokes.ranges(c, 層)：每塊是第幾筆（0 起算的陣列），沒有就 null
   Strokes.box(d)：一段 SVG 路徑的外框 [x0,y0,x1,y1]
   Strokes.fit(box, ratio, minSide)：把外框等比例縮放到長邊占 ratio、放在 0～1 的格子正中間的 transform（只縮放、不變形）；
     minSide：外框太小時至少當作這麼大（例如單一個點不要被放到滿格）
   Strokes.svg(d, {cls, tf, fill, style, label})：畫一段筆畫（viewBox 0～1）；tf 沒給就用這段筆畫自己的外框、長邊 86%、至少 160
   書寫軌跡（2026-12-18 加，寫字線上書寫計分用，shared/handwriting.js）：shared/stroke-track.js 的 STROKE_TRACK（make_track.py 產生，
     和 stroke-parts.js 一筆對一筆），版本號 TRACK_V 和 DATA_V 一樣是內容指紋（bump.js 自動改、check.js 檢查）。
   Strokes.loadTrack(waitMs)：下載軌跡檔（只載一次，和 load 一樣載不到不會壞）；Strokes.trackReady()：載好了沒
   Strokes.track(c)：這個字每一筆的軌跡 [[[x,y],[x,y]…]…]（座標 0～512），沒有就 null
   Strokes.SOURCE：出處文字（教育部《國字標準字體筆順學習網》），標在「關於我們」頁和練習簿；作答畫面不標（2026-12-09 維護者決定，docs/decisions/2026-12-09-no-stroke-credit-on-play.md）
   ========================================================= */
window.Strokes = (() => {
  const me = document.currentScript;
  const DATA_V = "8f18d865";   /* stroke-parts.js 的內容指紋（bump.js 自動改，不要手動改） */
  const TRACK_V = "9d54e562";   /* stroke-track.js 的內容指紋（bump.js 自動改，不要手動改） */
  const BASE = me && me.src ? me.src : new URL("../../shared/", location.href);
  const SRC = new URL("stroke-parts.js?v=" + DATA_V, BASE).href;
  const TRACK_SRC = new URL("stroke-track.js?v=" + TRACK_V, BASE).href;
  const SOURCE = "教育部《國字標準字體筆順學習網》";
  let loading = null, tried = false;
  const ready = () => typeof STROKE_DATA !== "undefined";   /* 資料檔用 const 宣告，不能從 window 讀，要直接用名稱 */

  function load(waitMs){
    if(ready()) return Promise.resolve();
    loading = loading || new Promise(res => {
      const s = document.createElement("script");
      s.src = SRC;
      s.onload = () => { tried = true; res(); };
      s.onerror = () => { tried = true; loading = null; s.remove(); res(); };   /* 載不到：清掉，下次可以再試 */
      document.head.appendChild(s);
    });
    return waitMs ? Promise.race([loading, new Promise(res => setTimeout(() => { tried = true; res(); }, waitMs))]) : loading;
  }
  /* 書寫軌跡檔：下載方法和 load 一樣 */
  let trackLoading = null;
  const trackReady = () => typeof STROKE_TRACK !== "undefined";
  function loadTrack(waitMs){
    if(trackReady()) return Promise.resolve();
    trackLoading = trackLoading || new Promise(res => {
      const s = document.createElement("script");
      s.src = TRACK_SRC;
      s.onload = () => res();
      s.onerror = () => { trackLoading = null; s.remove(); res(); };
      document.head.appendChild(s);
    });
    return waitMs ? Promise.race([trackLoading, new Promise(res => setTimeout(res, waitMs))]) : trackLoading;
  }
  const tracks = {};
  function track(c){
    if(c in tracks) return tracks[c];
    if(!trackReady()) return null;
    const t = STROKE_TRACK[c];
    return tracks[c] = t ? t.split(";").map(s => { const n = s.split(" ").map(Number), pts = []; for(let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); return pts; }) : null;
  }
  const raw = c => ready() && STROKE_DATA[c] || null;
  const idx = rg => rg.split(";").map(g => g.split(",").flatMap(x => { const [a, b = a] = x.split("-").map(Number); return Array.from({length: b - a + 1}, (_, k) => a - 1 + k); }));
  const join = (s, rg) => idx(rg).map(g => g.map(i => s[i]).join(""));
  const cache = {};
  function of(c){
    if(c in cache) return cache[c];
    const e = raw(c);
    if(!e || !e.g) return ready() ? (cache[c] = null) : null;
    const d = {b: e.b, p: join(e.s, e.g)};
    if(e.l) d.l = e.l;
    if(e.o) d.o = e.o;
    if(e.r2 && e.r2.includes(";")) d.q = join(e.s, e.r2);
    return cache[c] = d;
  }
  function parts(c, layer){ const e = raw(c), rg = e && e["r" + layer]; return rg ? join(e.s, rg) : null; }
  const part = (c, layer, i) => (parts(c, layer) || [])[i] || null;
  const whole = c => { const e = raw(c); return e ? e.s.join("") : null; };
  const each = c => { const e = raw(c); return e ? e.s.slice() : null; };
  const ranges = (c, layer) => { const e = raw(c), rg = e && e["r" + layer]; return rg ? idx(rg) : null; };

  /* 外框：M 是絕對座標，l、q 是相對座標（q 的控制點也算進去，比實際曲線略大一點，夠用） */
  function box(d){
    let x = 0, y = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (a, b) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); };
    for(const m of d.matchAll(/([MlqLQz])([^MlqLQz]*)/g)){
      const n = (m[2].match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      if(m[1] === "M"){ x = n[0]; y = n[1]; add(x, y); }
      else if(m[1] === "l"){ x += n[0]; y += n[1]; add(x, y); }
      else if(m[1] === "q"){ add(x + n[0], y + n[1]); x += n[2]; y += n[3]; add(x, y); }
    }
    return [x0, y0, x1, y1];
  }
  function fit([x0, y0, x1, y1], ratio = .88, minSide = 0){
    const k = ratio / Math.max(x1 - x0, y1 - y0, minSide);
    return `matrix(${k} 0 0 ${k} ${.5 - (x0 + x1) / 2 * k} ${.5 - (y0 + y1) / 2 * k})`;
  }
  const attr = s => String(s).replace(/[&<>"]/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[ch]);
  function svg(d, {cls = "", tf = fit(box(d), .86, 160), fill = "", style = "", label = ""} = {}){
    return `<svg class="${cls}" viewBox="0 0 1 1"${style ? ` style="${attr(style)}"` : ""}${label ? ` role="img" aria-label="${attr(label)}"` : ""}><path d="${d}" transform="${tf}"${fill ? ` fill="${fill}"` : ""}/></svg>`;
  }

  return {load, ready, get tried(){ return tried; }, of, part, parts, whole, each, ranges, box, fit, svg, loadTrack, trackReady, track, SOURCE};
})();
