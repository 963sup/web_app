# 追蹤關係｜有向關係與計數一致性

現行設計 · [程式入口](application/social-follow.commands.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

從 Identity 目錄核對個人目標。socialFollows 以追蹤者和被追蹤者的有序組合定位。交易先讀取關係與兩端 socialCounters，再依實際狀態差異更新。

## 一致性與邊界

只有關係新增或移除才同步變更兩端計數。organizationFollows 獨立保存組織關係與時間。Repository Star 仍交 Collaboration 處理。

## 驗證重點

並行提交相同方向的追蹤，核對一筆關係與兩端計數。另新增組織追蹤，確認兩個個人計數均不變。

## 追蹤與反向關係 · 取捨與反例

物化計數降低讀取成本但增加競爭。並行變更須驗證兩端一致，不得把組織追蹤算入個人數量。

[行為契約](SPEC.md)
