# 自動產生資料、檢查的程式（docs/scripts/）

2026-10-24 從 `docs/code/architecture.md` 第 9 節原文搬來（那份快到字數上限），新增 `bump.js`、`changelog.js` 兩列。都在 repo 最上層執行，例如 `node docs/scripts/check.js`、`python3 docs/scripts/make_kai.py`。

| 程式 | 產生什麼 | 什麼時候跑 |
|---|---|---|
| `check.js` | 不產生檔案；檢查語法、教材、版本號、學生資料、文件長度、這份地圖與存資料的入口、文件裡的指向（檔案和「某一節」找不找得到）、大檔案清單、楷書字型缺字、網頁下載量、對外連線（2026-10-24 加，都只提醒）；評量目標相容表 `docs/design/goal-compat.md` 和程式一致（第 15 項，不一致是錯誤，2026-11-06 加）；已知、先不處理的提醒寫在檔案裡的 `KNOWN_WARN`（要寫原因），只顯示總數（2026-11-06 加）；會一直變的數字（KB、字數）設上限 `max`，不超過就不用改，超過才再提醒（2026-11-06 改） | 每次推之前；GitHub 每個 PR 自動跑 |
| `records-columns.txt` | 作答紀錄匯出 Excel 的已定案欄位清單（一行一欄，順序就是 Excel 的欄位順序）；`check.js` 第 14 項拿它對照 `tools/literacy/records.js` 的 `COLS`：刪欄位、改名、換順序是錯誤，最後面新增欄位只提醒（2026-11-02 加） | 新增匯出欄位時，把名稱加到最後面；其他改動要先討論（`docs/design/records.md`） |
| `smoke.js` | 不產生檔案；網頁打得開測試：開一個小網站，用瀏覽器打開每一頁和平板作答網址，有程式錯誤或檔案載入失敗就不通過；也檢查部件入口 `Parts`（不用瀏覽器）（外部網站一律擋掉）；會呼叫 `combo.js` 組合測試，把每種能選的組合真的答一題，正式評量另外檢查 A3 已定案的條件（不提示、不回饋對錯、沒有對錯音效、不報讀、不玩遊戲等，2026-11-06 加）。要先裝 Playwright（檔案開頭有寫怎麼裝）（2026-10-24 加） | GitHub 每個 PR 自動跑（和 `check.js` 同一個檢查）；加了新網頁要加進檔案裡的 `PAGES`（漏加時 `check.js` 會報錯） |
| `make_fake_records.js`（需要 Playwright，用法同 `smoke.js`） | 假資料備份檔（指定輸出檔）：9 位「假學生」、約 3,800 筆作答紀錄（聽音選字、部件重組、聽音補部件、聽音選部件，含正式前後測、練習、計時挑戰、舊代號 3），用平台自己的出題函式組選項，亂數固定種子；檔頭寫著每位學生的「標準答案」。用「匯入檔案」載入，**請用私人（無痕）視窗**（2026-11-11 加） | 想測老師專區、真實紀錄不夠時；改了老師專區的分析後重測 |
| `make_fake_home_records.js`（不用 Playwright） | 回家作業假資料備份檔（指定輸出檔）：一天 5 位假學生玩不同玩法、多次練習，另有前一天一筆，用來看老師專區「回家作業」分頁；載入請用私人視窗 |
| `make_lessons.js` | 更新 `shared/lessons.js` 最後的 `BOOK_FILES`（要載入哪些課本檔）和 `ALL_LESSON_CHARS`（所有課本的字）（2026-10-24 加） | 新增課本（加了 `shared/lessons-代號.js`）、改了生字後；自動檢查會提醒 |
| `lessons-src.js` | 不單獨執行；給其他程式用，把 `lessons.js` 和各本課本檔接起來讀（2026-10-24 加） | — |
| `make_parts.py` | `shared/parts.js`、`docs/materials/parts-table.xlsx` | 新增課本後 |
| `make_parts_columns.py` | `docs/materials/parts-table.xlsx` 的電腦欄位（結構、第一～三層、正式評量遮第幾塊、需要檢查，整欄重算，老師填的綠色欄位不動）、`shared/parts-layers.js`（部件三層資料，平台之後讀）；需要 cjkvi-ids 的 `ids.txt` 和 pinyin-data 的 `pinyin.txt`（2026-10-28 加，2026-10-31 改成三層） | `make_parts.py` 之後；改了部件表之後 |
| `make_mask_fix.js` | `tools/literacy/mask-fix.js`（聽音補部件的遮擋位置調整資料） | 維護者用調整工具調好、下載的 json 放到 `docs/materials/mask-fix.json` 之後 |
| `make_mask_from_strokes.py` | 用教育部筆畫算遮擋位置（輸出 json，要合併進 `docs/materials/mask-fix.json` 再跑 `make_mask_fix.js`） | 第一層改了、遮擋提醒「第一層部件已經和調整當時不同」時（2026-11-17 新增，14 個字用過） |
| `make_mask_tool.js`（範本 `mask-tool-template.txt`；下載的 json 有 `ps` 和「基於版本」，工具在 repo 結果更新時提醒並能三方合併） | 單機的「遮擋位置調整工具」HTML（約 6MB，不放進 repo；要有 Playwright） | 要調整遮擋位置時；部件表（第一層拆法）改了之後要重新產生 |
| `make_bpmf.py` | `shared/bpmf.js`、`shared/fonts/bpmf-kai*` | 新增課本、改讀音後 |
| `make_bpmf_only.py` | `shared/fonts/bpmf-only.woff2`（寫字 W1 看注音寫國字：「字嗨注音而已」字型只取課本生字；字型要先下載，見檔案開頭） | 新增課本後（和 `make_bpmf.py` 一起） |
| `make_bpmf_read.js` | `shared/bpmf-read.js`（課本生字裡的破音字讀音，寫字考卷「調整題目」用；讀音表要先下載，見檔案開頭） | 新增課本後 |
| `make_ruler.py 筆畫資料夾 [對照圖資料夾]` | `shared/ruler.js`（寫字考卷、練習簿「字型尺」的分線位置；用教育部筆畫資料（g0v zh-stroke-data，需要的檔案會自動下載到筆畫資料夾，要能連網、有 curl）算每個部件的範圍，算不出來的字**不收**（網頁畫十字格），並印出不確定的字清單、可以產生對照圖（候選分線：最細部件分組的綠線排前面、字型量的橘線）；量錯的字加進 `RULER_FIX`、看過確認對的加進 `RULER_OK`；揪錯方法見 `materials/ruler-review.md`） | 新增課本後（在 `make_kai.py` 之後）；部件表改了也要重跑 |
| `make_stroke_numbers.py 筆畫資料夾 輸出資料夾 字串或@檔案 [--cols 4 --rows 3 --cell 360]`（2026-11-20 加） | 不改 repo 檔案；產生「每一畫有編號」的對照圖（`輸出資料夾/stroke-numbers-01.png`…，每張預設 12 字；顏色由藍〔第 1 畫〕到紅〔最後一畫〕、每畫中心標編號、格子下寫字和畫數）。維護者看圖用「字：外層第幾畫、裡面第幾畫（可以不連續）」回覆，Claude 再填進 `make_ruler.py` 的 `PART_RANGES`／`PART_STROKES`。筆畫資料夾和 `make_ruler.py` 共用（缺的筆畫檔自動從 g0v 下載；資料夾不要放進 repo）；標籤字型用文泉驛正黑 | 要請維護者指定哪幾畫是哪個部件時（包圍字、交疊字、部件分不開的字） |
| `make_charinfo.py dict-revised.json` | `shared/char-info.js`（課本寫字生字的筆劃數、部首，練習簿「看」下面的欄位用；來源教育部《重編國語辭典修訂本》，用 g0v/moedict-data 的 dict-revised.json，下載方式見檔案開頭） | 新增課本後 |
| `make_stroke.py` | `shared/stroke/`（練習簿「筆順示範」的教育部筆順圖，zip 裡的全部原樣複製；要先有維護者下載的 zip，見檔案開頭） | 教育部更新圖、換新的 zip 時 |
| `make_kai.py` | `shared/fonts/tw-kai*` | 新增課本、部件，或改了頁面文字後 |
| `make_conf_candidates.py` | `docs/materials/material-review.xlsx` 的「干擾字候選」頁 | 要請老師挑干擾字時 |
| `bump.js` | 改所有網頁的版本號 `?v=`（今天的日期，同一天第二次起加 b、c…）（2026-10-24 加） | 改了網頁會載入的 js、css 後 |
| `changelog.js` | 不產生檔案；把舊的變更紀錄表、`docs/changelog/changes/` 的小檔案（2026-11-02 起不再新增）和沒有小檔案的 PR（從 git 合併紀錄產生）合成一張表印出來，從 git 找 PR 編號；可以加關鍵字只印相關的列（2026-10-24 加） | 要追某件事的變化時 |
