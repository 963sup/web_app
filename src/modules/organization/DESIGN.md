# Organization｜組織角色與角色分配

設計稿 · P1、P2、P3 與 P4 的組織責任。Partial。角色來源合併已有[整合案例](../../../tests/integration/roles.test.ts)。以下分期是設計範圍，不能據此推定每個設定頁與通道都已交付。

## 1. 邊界

組織決定誰是成員、屬於哪些 Team，以及哪些授權涵蓋全組織。單庫操作由 [Collaboration](../collaboration/DESIGN.md) 判定。指派 Issue 只分配工作，不授予存取權。

保留 Owner、Member 兩種成員身分。Owner 直接管理組織及其儲存庫，至少保留一位有效 Owner。Member 可取得多個角色。授予 All-repository admin 不會取得 Owner 身分。

## 2. P1｜Role management

Organization → Settings → Access → Organization roles → Role management 顯示內建角色、範圍及用途。全庫角色引用 P0 的同名能力，涵蓋本組織現在與未來的所有儲存庫，包括 private。授予前須明示影響範圍。

| 組織角色                | 每庫套用 | 例子                           |
| ----------------------- | -------- | ------------------------------ |
| All-repository read     | Read     | 稽核部查閱所有案場             |
| All-repository triage   | Triage   | 工務組分類及指派問題           |
| All-repository moderate | Moderate | 品管部管理驗收里程碑           |
| All-repository write    | Write    | 工程部跨案場作業               |
| All-repository maintain | Maintain | 維護各案場設定                 |
| All-repository admin    | Admin    | 管理各庫存取，仍受組織政策限制 |

專項角色另按職責授權。Apps manager 對應應用整合，CI/CD Admin 對應 Actions 政策管理，Security manager 對應安全管理，Open-source license manager 可延伸為合規管理。這些是後續映射，未定義可執行操作前不開放分配。管理 Actions 政策不自動取得單庫寫入權。

## 3. P2｜Role assignments

同一選單下的 Role assignments 顯示人員或 Team、角色及來源。空畫面提供 Assign role。選擇角色、搜尋成員或 Team、確認影響後儲存。允許移除單筆分配。角色變更以一次操作完成撤舊授新。

- 首版由 Owner 分配。只接受本組織有效成員或 Team。外部協作者走單庫 Manage access。Owner 身分變更留在 People。
- 同一組織、角色與對象只保留一筆有效分配。分配給 Team 時只保存 Team 關係，不複製到每位成員或每個庫。
- 子 Team 成員沿現有階層取得祖先 Team 的授權。Team maintainer 身分不向上繼承，也不附加庫管理權。
- 撤銷只移除該來源。離隊、調整父子關係或移除成員後立即重算。直接分配綁定 membershipRevision，Team 綁定有效身分。同名重建或重新加入不恢復舊分配。

## 4. P3｜Member privileges

Base permissions 是全體成員的共同起點，套用至現有及新成員、新舊儲存庫。外部協作者不適用。新組織預設 None。保留既有 None、Read、Write，目標增加 Triage、Moderate。None 不撤銷其他有效來源。

Modify Admin Role 導向此處的敏感操作限制。Owner 分別決定是否允許庫 Admin 刪除、移轉、變更可見性、邀請外部協作者及批准自動寫入。維持 Enterprise 上限。未明確開放的新委派預設僅 Owner 可操作。變更 Admin 持有人走單庫 Manage access 或全庫 Role assignments。

基本權限或限制變更前顯示受影響範圍與新增、失去的能力。須再次確認。收緊限制後，已排隊的操作也須在寫入時重新驗證。

## 5. P4｜組織事實與稽核

沿用 organization/access.ports 提供當前成員資格、有效 Team、基本權限、全庫角色來源和適用限制。由 Collaboration 合併單庫授權。組織不保存每人的最終庫權限副本。

授權變更時在交易內重驗操作者、對象、版本及最後一位 Owner。過期提交拒絕覆蓋。記錄操作者、對象、範圍、來源、前後差異、時間及結果。拒絕時保留安全原因，不記錄憑證。

## 6. 最小介面與驗收

沿用 Settings、People、Teams。手機使用清單與單頁表單，桌面沿用設定側欄。角色清單唯讀，分配共用一個選人器。暫不提供自訂角色編輯器或獨立權限中心。

- P1：品管部取得 All-repository moderate 後可管理新舊案場的里程碑，不能編輯 Workflow，其他組織不受影響。
- P2：同時有個人與 Team 分配，移除其一仍保留另一來源。驗證離隊、重新加入、同名重建及最後一位 Owner 保護。
- P3：調高基本權限前可預覽影響。外部協作者不受益。Admin 不能繞過已關閉的敏感操作。
- P4：角色撤銷與寫入競爭時按交易提交順序生效。授權來源與稽核結果可互相核對。

參考 [Organization roles](https://docs.github.com/en/organizations/managing-peoples-access-to-your-organization-with-roles/using-organization-roles) · [Base permissions](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/setting-base-permissions-for-an-organization)

## 邀請與權限來源 · 取捨與反例

組織提供角色、直接及繼承成員事實。移除一條路徑後重新求有效來源，不能假設權限全失。驗收要分別移除直接與父團隊授予。

[行為契約](SPEC.md)

## 邀請的合法終點

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> accepted
    pending --> declined
    pending --> revoked
```

接受後的成員變更由 Membership 處理，不能靠重播邀請恢復舊資格。

## 操作介面

成員與邀請分別管理游標。角色編輯以權限修訂版隔離，確認時送出原修訂版。
