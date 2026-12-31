# 組織文件｜不可變版本與目前指標

現行設計 · [程式入口](application/documents-document.commands.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

入口取得 Identity 與 Organization 的有效資格。Owner 建立文件時同筆交易建立 documents 主檔與 documentRevisions 第一版。更新先比較 expectedVersion，再以 create 追加並推進 currentVersion。

## 一致性與邊界

保留穩定文件識別，歷史內容不覆寫。查閱舊版仍檢查目前組織權限，不能只憑版本識別讀取。衝突時保留草稿，重新載入後由作者決定如何合併。

## 驗證重點

兩位作者同時提交第 3 版的修改，只能產生一份第 4 版。撤權後不可藉歷史連結讀取。

## 版本並行 · 取捨與反例

選擇拒絕衝突以避免覆寫，代價是作者需人工合併。重新載入與再次提交都要重新授權。

[行為契約](SPEC.md)
