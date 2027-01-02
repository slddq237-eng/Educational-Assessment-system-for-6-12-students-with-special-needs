# 學習評量平台

給 6～12 歲特殊需求學生使用的線上教學與評量小工具平台。

網站：https://slddq237-eng.github.io/Educational-Assessment-system-for-6-12-students-with-special-needs/

## 給老師的 5 分鐘導覽

- **這是什麼**：給 6～12 歲特殊需求學生用的線上識字評量和備課分析，部署在 GitHub Pages，不用安裝、沒有後端。
- **現在做到哪**：試用階段。識字評量已可用（聽音選字、部件重組等，大螢幕輪流作答，或平板掃 QR code 作答），老師專區看作答紀錄並匯出 Excel；備課分析可依課次統計部件和字頻。進度表在 [`docs/plans/roadmap.md`](docs/plans/roadmap.md)。
- **怎麼試用**：打開上面的網站，從「識字評量」進去，跟著「快速開始」走。**請只用假代號，不要輸入學生真實姓名。** 資料只存在你自己的瀏覽器，換電腦前先備份。
- **練習 vs 正式評量**：練習可以玩遊戲、調設定；正式評量條件固定、不提示，結果才用於分析。
- **看不懂代號（A3、A8、R3…）**：查 [`docs/glossary.md`](docs/glossary.md) 詞彙表。
- **想知道某件事為什麼這樣決定**：看 [`docs/decisions/README.md`](docs/decisions/README.md) 決策紀錄的索引（2026-11-02 起；更早的在 `docs/history/`）。
- **有新想法**：告訴維護者或 AI，會先評估可行性和急迫性，記進 [`docs/plans/roadmap.md`](docs/plans/roadmap.md)「新想法怎麼排」適合的階段，再決定現在做還是之後做。
- **誰負責什麼**：兩位維護者各管一個工具（識字評量、備課分析），共用檔案要先告知對方，repo 擁有者同意才合併；對照表在 [`docs/INDEX.md`](docs/INDEX.md)「專案在做什麼、工具與負責人」。

## 目前的工具

| 工具 | 資料夾 | 狀態 |
|---|---|---|
| 識字評量 | `tools/literacy/` | 試用階段：識字 R3 聽音選字、R4 部件重組（練習、正式評量），R5 聽音補部件、R6 聽音選部件、R8 部件拼圖（只開放練習）；寫字 W1～W4（首頁另一個入口，螢幕出題或印考卷，紙筆作答、不留成績）；大螢幕輪流作答，或平板、手機掃 QR code 作答；回家練習單；作答紀錄、老師專區、Excel 匯出（目標代號見 [`docs/glossary.md`](docs/glossary.md)） |
| 生字練習簿 | `tools/practice/` | 雛形（2026-11-14 起首頁有入口）：從課次選字，印直式練習紙：看、教育部筆順圖、描、部件褪除、摺線、獨立練習；格子大小可選 |
| 備課分析 | `tools/prep/` | 試用階段：依課次／段考範圍統計常見部件、列出學過的舊字、字頻排序（教育部字頻總表）、匯出 Excel |

## 文件在哪裡

- **每個檔案做什麼、檔案之間的關係**：[`docs/code/architecture.md`](docs/code/architecture.md)（程式地圖）
- **交接文件索引**：[`docs/INDEX.md`](docs/INDEX.md)；**合作規則、改完要更新哪些檔案**：[`docs/rules.md`](docs/rules.md)
- **某件事每次改了什麼、想法怎麼變**：[`docs/changelog/changelog.md`](docs/changelog/changelog.md)（變更紀錄）
- 資料與隱私說明：[`privacy.html`](privacy.html)；資料來源與出處：[`about.html`](about.html)
- 給新手的 GitHub 與 Claude Code 使用說明：claude.ai 文件「GitHub 與 Claude code 新手使用說明」（需擁有者分享）

## 資料夾地圖

整個平台只有三種東西：**網頁和程式**（`tools/`、`shared/`、首頁）、**教材資料**（`shared/lessons.js` 等）、**說明文件**（`docs/`）。這裡只列到資料夾和主要檔案；每個檔案做什麼、誰用誰，見 [`docs/code/architecture.md`](docs/code/architecture.md)。

```
根目錄
├─ index.html        平台首頁（工具清單、最後更新）
├─ about.html        關於我們（資料來源與出處）
├─ privacy.html      資料與隱私說明
├─ README.md         專案簡介（本頁，GitHub 首頁會顯示）
├─ CLAUDE.md         給 Claude 的合作規則（每則訊息都會讀，所以很短）
├─ .github/          自動檢查（workflows/check.yml）、CODEOWNERS（誰要審核）
├─ shared/           所有工具共用的教材與程式
│   ├─ lessons.js    課本、生字、語詞、例句、干擾字、人工整理的部件
│   ├─ lessons-代號.js  其他各本課本（例如 lessons-k5.js）
│   ├─ parts.js      部件（自動產生；要改部件請改 lessons.js，見下方）
│   ├─ parts-LICENSE.txt  部件拆解資料的授權全文（GPLv2）
│   ├─ parts-layers.js、parts-api.js  部件三層（自動產生）和讀部件的入口 window.Parts
│   ├─ stroke-parts.js、strokes-api.js  教育部筆畫外形（約 5 MB，用到才下載）和入口 window.Strokes
│   ├─ stroke-track.js、handwriting.js  教育部書寫軌跡（約 580 KB，用到才下載）和線上書寫計分 window.Handwriting
│   ├─ ruler.js、ruler-cell.js  字形尺（寫字考卷、練習簿、部件拼圖）
│   ├─ bpmf.js       注音讀音表、唸題目的替換字（自動產生）
│   ├─ freq.js       字頻排名
│   ├─ common.js、themes.js、themes.css、sticker-art.js、rewards.js  共用小工具、主題貼紙、學生收藏
│   ├─ fonts/        楷書、注音字型（切成小檔，用到才下載）
│   ├─ stroke/       教育部筆順圖（每個字一張 png，練習簿用）
│   └─ vendor/       外部元件：Excel、QR code（按了才下載）
├─ tools/
│   ├─ literacy/     識字評量（設定 → 作答 → 存紀錄 → 老師專區；平板作答在 tablet.js）
│   ├─ practice/     生字練習簿（直式練習紙，雛形）
│   └─ prep/         備課分析（部件排行、生字一覽、字頻）
└─ docs/             所有決定、規則、設計（唯一正確的版本）
    ├─ INDEX.md      索引（開工先讀）
    ├─ rules.md      合作規則、改完要更新哪些檔案（發 PR 前讀）
    ├─ code/         程式地圖 architecture.md（共用檔案在 architecture-shared.md、識字評量在 architecture-literacy.md）、整理程式的規則 refactor.md
    ├─ design/       各功能的設計：識字評量、遊戲獎勵、分析、作答紀錄 records.md、研究方法
    ├─ materials/    教材、干擾字、讀音、資料來源，和給老師校對的 .xlsx 表格
    ├─ plans/        開發路線圖 roadmap.md、還沒決定的事 pending.md
    ├─ decisions/    決策紀錄：每個決定一則，為什麼這樣決定、以前怎麼想（索引在 README.md）
    ├─ history/      舊的說法、已完成的細節（存檔；精簡文件時不刪，搬到這裡）
    ├─ changelog/    變更紀錄：每個 PR 改了什麼（changes/ 是 10/24～11/02 每個 PR 一個的小檔，之後不再加，由 PR 標題產生）
    └─ scripts/      自動檢查 check.js、產生部件／注音／字型的程式
```

新增、刪除、改名資料夾時，記得更新這張地圖（見 `docs/rules.md`「改完要更新哪些檔案」）。

## 怎麼修改或新增部件

部件拆法分**三層**（2026-10-31 起，設計見 `docs/design/parts-layers.md`）：第一層按結構拆成 2～3 塊、第二層可教學角度拆到部首、第三層開源資料一路拆到最底層。各功能從不同層開始讀（部件提示、部件重組從第二層；備課分析可以選），每層都是**先看老師填的人工手動拆法，沒有才用電腦自動拆的**。

**老師要改拆法，不用動程式，填部件表 Excel**：`docs/materials/parts-table.xlsx`「生字部件」頁：

1. 找到那個字，在「第一層（人工手動）」或「第二層（人工手動）」填你要的拆法（綠色欄位）：每塊一個字，可以用空格、頓號隔開，也可以直接連寫，例如「氵青」；想讓某個字**不要拆**（當成獨體字），就寫它自己。
2. 「第一層狀態」「第二層狀態」點小箭頭選：已確認、待確認、待討論（不確定就選待討論，電腦不會用）。
3. 把檔案交給 Claude，Claude 會重新產生資料（`shared/parts-layers.js`）並發 Pull Request。`shared/` 是共用檔案，記得先告訴夥伴。
4. 合併後打開「備課分析」確認部件排行有更新。

欄位的詳細說明在 Excel 的「填寫說明」頁。電腦欄位（白底、黃底）不要改，重新產生時會被蓋掉。

**新增課本後**：請 Claude 重新產生 `shared/parts.js` 和部件表（`make_parts.py`、`make_parts_columns.py`），老師填的人工手動拆法不會受影響。

## 合作規則

詳細規則只寫在一個地方：[`docs/rules.md`](docs/rules.md) 第 2 節（避免多份說法不一致）。最重要的三條：

1. 新功能開分支、發 Pull Request，不直接改 main；開工就先發「草稿 PR」，開工前先看有沒有人在改同一批檔案。
2. **不要把學生的真實姓名、照片或成績放進任何檔案**。這個 repo 是公開的。
3. `shared/`、`docs/`、首頁 `index.html`、`privacy.html`、`README.md`、`CLAUDE.md` 是共用檔案，修改前先告訴夥伴，PR 說明要特別標出。

## 授權說明

**© 2026–2027 齊佑廷（特教老師）與學習評量平台維護者，保留所有權利（All rights reserved）。** 這個 repo 沒有開源授權。歡迎老師免費使用網站、列印學習單用在教學；要修改程式後再發布、架設另一個版本或用於商業用途，請先用[問題回報表單](https://docs.google.com/forms/d/e/1FAIpQLScnFyeAG8XBN8MkyNuwnHVfjQb1KY29TkAzrU3-nEsCIoZWwA/viewform)和我們聯絡。

以上只包含我們自己寫的程式、文件、例句和圖案。**外部資料不屬於我們，各依原本的授權**，完整清單見 [`docs/materials/data-sources.md`](docs/materials/data-sources.md) 和網站的「關於我們」，例如：

教育部筆順圖、筆畫外形、書寫軌跡（`shared/stroke/`、`shared/stroke-parts.js`、`shared/stroke-track.js`）依創用 CC 姓名標示－非商業性－禁止改作 3.0 臺灣版和教育部回信的條件使用，不可以商用。

識字評量的注音字型改自 But Ko「ㄅ字嗨注音標楷」（[bpmfvs](https://github.com/ButTaiwan/bpmfvs)），漢字部分 CC BY 4.0，其餘 SIL OFL 1.1。

`shared/parts.js`、`shared/parts-layers.js` 的電腦部件拆解改自 [cjkvi-ids](https://github.com/cjkvi/cjkvi-ids)（衍生自 CHISE 專案），依 GPLv2 或更新版授權（依 CHISE 專案條款；Copyright (c) 2014-2017 CJKVI Database），授權全文見 [`shared/parts-LICENSE.txt`](shared/parts-LICENSE.txt)。
