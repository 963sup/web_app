# Organization｜組織角色與角色分配規格 v1

Partial · 權限運算已有實作。各階段的畫面、稽核與切換要求逐項驗收，未列證據者為 Unverified。依據 [DESIGN.md](./DESIGN.md)。P1～P3 及 P4 的組織責任。

## 1. 責任與不變條件

Organization 決定成員資格、Team 關係、全庫角色與組織政策。[Collaboration](../collaboration/SPEC.md) 擁有角色能力表及單庫授權判定。

- 保留 Owner、Member 兩種成員身分。Owner 管理組織及所屬庫，至少保留一位有效 Owner。身分變更留在 People。
- 額外角色可並存。All-repository admin 不授予 Owner 身分、組織政策管理權或角色分配權。
- 首版由 Owner 管理組織角色分配與 Member privileges。Team maintainer 不因此取得組織治理權。外部協作者走單庫 Manage access。

## 2. P1｜Role management

Organization → Settings → Access → Organization roles → Role management 顯示唯讀清單。每列列出用途及「涵蓋本組織所有現有與未來儲存庫，包含 private」。

| 組織角色                | 引用 P0 角色 |
| ----------------------- | ------------ |
| All-repository read     | Read         |
| All-repository triage   | Triage       |
| All-repository moderate | Moderate     |
| All-repository write    | Write        |
| All-repository maintain | Maintain     |
| All-repository admin    | Admin        |

分配只保存組織、角色及對象的關係。新增庫或人員異動時依當前關係判定，不逐人逐庫複製。個人庫及其他組織的庫不適用。

## 3. P2｜Role assignments

同一選單下的 Role assignments 顯示對象、類型、角色與來源。空畫面提供 Assign role。選角色、搜尋本組織有效成員或 Team、檢視影響、確認儲存。取消不變更資料。

1. 以組織、角色、對象類型與穩定身分去重。重送不重複分配。變更角色須原子撤舊授新，失敗保留原分配。
2. 個人分配綁定 membershipRevision。成員身分升降保留同次會籍，離開後舊分配失效。重新加入只取得當下有效的新來源。
3. Team 分配綁定有效 Team 身分。子 Team 成員取得祖先 Team 授權，maintainer 權限不向上繼承。移動、刪除或離隊後重算，同名重建不復活舊授權。
4. 撤銷只移除指定來源。繼承項目顯示來源及仍保留的權限，須回來源操作。禁止自行提權、跨組織授予及移除最後一位 Owner。

## 4. P3｜Member privileges

**Base permissions** 適用於所有現有及新成員、新舊組織庫。新組織預設 None。保留 None、Read、Write，增加 Triage、Moderate。None 只移除基本授權。外部協作者不適用。

Enterprise 的 maxBasePermission 只限制基本授權來源。設定頁並列設定值、受限後的有效能力及限制原因。不得用角色排序推算新角色的上限。

**Modify Admin Role** 在此分別限制庫 Admin 刪除庫、移轉庫、變更可見性、邀請外部協作者及批准自動寫入。每項可選僅 Owner 或允許庫 Admin。新委派預設僅 Owner，Enterprise 禁止的操作不可開放。調整持有人走 Role assignments 或單庫 Manage access。

儲存前顯示影響範圍及能力增減，須再次確認。收緊政策後，下次授權判定即生效，包含已排隊工作的寫入。

## 5. P4｜公開契約與稽核

沿用 organization/access.ports 提供當前會籍、Team 來源、全庫角色、基本權限及限制。查詢失敗須與無分配分開。組織不持久化每人的最終庫權限。

伺服器在交易內重驗操作者、目標、預期版本及 Owner 不變條件。版本衝突提示重新載入。成功變更與稽核原子提交，記錄請求、時間、操作者、對象、範圍、來源及前後差異。拒絕另記安全原因，不保存憑證。

## 6. 最小介面與切換

沿用 Settings、People、Teams 與共用選人器。手機使用清單及單頁表單，桌面沿用設定側欄。區分載入、空白、無權及錯誤。未授權者不可取得人員清單。專項角色、自訂角色及獨立權限中心不在本版範圍。

沿用既有會籍、Team 及基本設定。切換前依 P4 核對能力差異，不從職稱或既有單庫授權推導全庫角色。切換後只保留一份組織授權來源。

## 7. 驗收

| 編號  | 預期結果                                                                               |
| ----- | -------------------------------------------------------------------------------------- |
| P1-01 | 六個角色逐一對應 P0。品管部取得全庫 Moderate 後可管理新舊案場里程碑，不能編輯 Workflow |
| P2-01 | 個人與 Team 分配並存，重送不重複，撤銷一項仍保留另一來源                               |
| P2-02 | 離隊、移動父層、重新入會、同名重建均按現況判定。外部人員及其他組織 Team 不可分配       |
| P2-03 | 非 Owner 直接呼叫遭拒。兩位 Owner 並行降級不可清空 Owner。過期編輯不覆蓋               |
| P3-01 | 調整基本權限可預覽和取消。驗證企業上限、外部協作者排除及 None 保留其他授權             |
| P3-02 | 五項限制可獨立收緊。庫 Admin 不能自行解除，撤銷後待寫入作業受阻                        |
| P4-O  | 手機與桌面結果一致，授權來源、實際操作及稽核可核對，查詢失敗不顯示為空清單             |

## Workforce · 組織主職邊界

成員資格、團隊與角色仍由 Organization 管理。職位與匯報關係不自動改變權限。 [Workforce SPEC](../workforce/SPEC.md)

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

組織管理成員及團隊，團隊階層提供庫授權事實。團隊可以服務多個庫，組織仍擁有庫。未來職位配置或成本視圖不會把薪酬與錢包移交團隊。

## 邀請與權限來源 · 驗收界線

邀請 pending 可轉 accepted、declined 或 revoked。只有接受可進入入組流程。成員離開後舊團隊資格不可沿用。

[設計取捨](DESIGN.md)

## 操作介面

成員表可排序並分批載入。管理者開啟邀請面板才讀取已送出邀請，撤銷須確認。角色說明同頁對照，分配及成員權限變更皆先預覽。

組織稽核面板僅在有管理權限時讀取目前組織的紀錄。一般成員只看到權限說明。
