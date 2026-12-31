# 我的工作｜授權後的批次查詢

現行設計 · [程式入口](application/my-work-feed.queries.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

同一伺服器請求先取 AccessibleRepositories，將清單交給 IssueWorkQuery 或 DiscussionWorkQuery。來源端負責篩選、排序和分頁，避免逐庫取頁再拼接而錯失全域順序。

## 一致性與邊界

以請求內快取合併 Identity 顯示資料查詢，回傳頁面與篩選選項。跨請求不沿用舊授權，沒有專屬 Firestore 集合。

## 驗證重點

以兩個庫的交錯時間建立資料，跨頁核對結果順序。記錄批次呼叫次數，確認不隨庫數增加。

## 跨頁撤權 · 取捨與反例

跨頁清單可能因撤權或內容異動而縮短。寧可重新查詢也不以舊列表補滿，篩選切換時須丟棄舊回應。

[行為契約](SPEC.md)
