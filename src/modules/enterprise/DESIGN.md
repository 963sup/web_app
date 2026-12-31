# 企業治理｜連續資格與版本

現行設計 · [程式入口](application/enterprise-enterprise.commands.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

以組織 slug 定位 affiliations，交易內核對申請版本、組織與企業兩端資格。企業團隊席位記錄來源組織的 affiliationRevision 與 membershipRevision。

## 一致性與邊界

任一版本失效就停止採信舊席位。舊資料缺版本時保留原標記，不能補成新任期。Collaboration 另判庫存取，未來 Workforce 也需要獨立任職資格。

## 驗證重點

保留舊席位快照，先單獨變更隸屬版本，再單獨變更成員版本。任一變更都應使該快照失去效力。

## 席位失效 · 取捨與反例

版本同時防止離組與撤回後重新加入造成的誤認。讀取時判定失效，不要求刪掉歷史席位。企業授權不能取代庫授權。

[行為契約](SPEC.md)
