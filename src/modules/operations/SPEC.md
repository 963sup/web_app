# Operations

狀態：最小領域模型及 Wallet 持久化基線；未確認的業務政策仍為草案。Wallet 提供交易內授權契約、唯一識別及防重放；已接入最小發行授權；其他 Wallet 操作授權及公開入口尚未接入。

Finance、Workforce、Information 為同一 Bounded Context 內的邏輯領域，不代表獨立模組或實體目錄。

## Finance

管理貢獻代幣及其資產流動。

### Contribution（貢獻代幣）

Contribution 是可持有的資產型數位代幣，也是薪資帶的計價單位。

- 只有平台方（Platform）可以發行 Contribution；企業、組織、團隊及個人不具有發行權。新發行的 Contribution 必須先進入 Platform Wallet。
- 代幣數量以非負整數表示。
- 一般轉移不得增加或減少總供應量。
- 持有餘額不得為負數。
- 發行權與分配權為不同的業務權責。
- Contribution 不直接代表法定貨幣或實際應付薪資。

相關邏輯概念：Issuance（發行）、Balance（餘額）、Transaction（交易）。目前使用 Firestore 中心化交易紀錄；進階帳本政策待確認。

### Issuance（發行）與資產來源

平台方獨占 Contribution 發行權，且所有新發行的 Contribution 必須先進入唯一指定的 Platform Wallet（平台發行入口）。不得直接發行至 Enterprise、Organization、Team、EnterpriseTeam、Account 或其他 Wallet。後續分配與轉移只能使用已發行的資產。

| 行為         | 語義                                         | 總供應量變化 |
| ------------ | -------------------------------------------- | ------------ |
| Issuance     | 平台創造 Contribution 並存入 Platform Wallet | 增加         |
| Distribution | 將既有 Contribution 分配給合法持有主體       | 不變         |
| Transfer     | 合法 Wallet 間轉移既有 Contribution          | 不變         |

Distribution 是具有分配用途的 Transfer，不必預先建立獨立模型。

#### 資產來源不變量

- 所有 Wallet 建立時的初始餘額為零，Platform Wallet 亦同。
- 每筆資產增加必須可追溯至合法發行或既有資產轉入；禁止直接設定餘額。
- 發行及轉移數量必須為正整數；餘額不得為負數。
- 發行紀錄與 Platform Wallet 入帳必須原子完成；一般轉移的轉出與轉入必須原子完成。
- 同一資產變動不得重複入帳。
- 一般轉移不得改變總供應量。
- 在未引入銷毀等供應量減少機制前，總供應量等於累計成功發行數量，亦等於所有 Wallet 餘額總和（包含 Platform Wallet）。
- 建立 Account、Enterprise、Organization、Team、EnterpriseTeam、Repository、Wallet、Document，設定 SalaryBand，出勤或完成 Issue／Project 等行為本身不得創造 Contribution；未來獎勵或薪酬分配必須使用既有資產。

發行總量上限、發行時機、銷毀及兌換政策待確認。

#### 發行授權（Issuance Authorization）

Platform 為發行權及初始資產的歸屬主體；Authorized Issuer（Treasury Operator）為代表 Platform 執行發行決策的既有 Account；Service Account 為實際執行伺服器端交易的機器身分。三者權責分離。

- MVP 由平台創辦人或指定管理者的既有 Account 擔任唯一初始 Authorized Issuer，以受保護的伺服器端設定指定 AccountId。
- Authorized Issuer 是授權能力，不是新的 Account 類型或 Aggregate；不新增 PlatformAdmin、Role、Permission 或 IAM 模型。
- 發行請求必須驗證既有 Account 的可信身分及有效狀態，並在執行交易時核對其 AccountId 是否為目前指定的 Issuer。不得信任客戶端傳入的操作者身分。
- 未設定 Issuer、身分無效或 AccountId 不符時，預設拒絕發行；企業、組織、團隊管理權限及 Wallet 所有權不自動授予發行權。
- Service Account 僅負責執行已授權的發行交易，不因具有伺服器端或資料庫存取能力而取得業務發行授權。
- 發行 Transaction 必須記錄 ActorAccountId（實際發行操作人員），與交易識別碼、發行數量及 Platform Wallet 入帳原子保存；重試不得重複入帳或覆寫原始操作者。
- 發行授權不等於 Wallet 轉移授權；兩者分別驗證。

初始 Issuer 的實際 AccountId 尚待指定，不在規格中保存帳戶值。多位 Issuer、授權委派、額度、審批及職責分離延後；最小發行授權及 ActorAccountId 持久化已實作。伺服器設定鍵為 WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID；未設定時拒絕發行。尚未開放公開入口。首次有效發行時若 Platform Wallet 不存在，在同一交易以零餘額起始並建立發行後餘額與交易紀錄；無獨立初始化授權。

### Wallet（錢包）

Wallet 是 Contribution 的資產持有模型，由 Operations 的 Finance 邏輯領域擁有。Wallet 表達資產歸屬及餘額，不建立新的使用者身分，也不具有代幣發行權。

| 屬性     | 說明                                                                                         |
| -------- | -------------------------------------------------------------------------------------------- |
| WalletId | 錢包識別碼                                                                                   |
| Owner    | 資產持有主體；Platform、Enterprise、Organization、Account 為合法持有主體，引用既有權威識別碼 |
| Balance  | 持有的 Contribution 數量；目前由 Firestore Wallet 文件保存，與交易紀錄原子更新               |

#### 基本規則

- 每個 Wallet 必須具有明確的資產持有主體。
- Enterprise 可持有 Wallet，其企業身分由既有 Enterprise 模組擁有，資產及餘額由 Operations 擁有。
- Enterprise 與其關聯 Organization 的資產歸屬相互獨立；企業關聯不會自動合併餘額、轉移資產或授予錢包操作權限。
- Team、EnterpriseTeam、Repository 為預算配置單位，不持有獨立 Wallet；資產仍屬於提供預算的 Organization 或 Enterprise。
- 預算配置不發行、轉移或扣減 Wallet 餘額，也不授予資產所有權。預算使用授權與 Wallet 支付授權分離。
- Balance 以非負整數表示，不得透支。
- 建立 Wallet 本身不得發行 Contribution，初始餘額必須為零。
- Wallet 的資產變動必須來自合法的發行或交易等資產變動行為，不得任意修改餘額。
- 一般 Wallet 間轉移不得改變代幣總供應量；只有平台方具有發行權。
- SalaryBand 與 Attendance 不直接改變 Wallet 餘額。
- 每個合法主體僅有一個 Wallet，以主體類型及完整識別碼推導唯一 WalletId；建立操作可重試且不重設餘額。建立時機、具體轉移授權及生命週期待確認。

### Budget Allocation（預算配置）

已確認方向：Team、EnterpriseTeam、Repository 不再作為資產持有主體。以下為 MVP 預算政策。Wallet 聚合內已實作保留、解除及支付，尚未開放公開預算入口。

- Organization 配置其 Team 與 Organization-owned Repository 的預算；Enterprise 配置其 EnterpriseTeam 的預算。個人 Repository 不納入組織預算。
- Budget 參照資金來源 Wallet 與配置對象的不可重用身分或生命週期版本；不得僅用可重建 slug 恢復舊預算。
- MVP 採資金保留型預算：所有有效預算未使用額度之和不得超過來源 Wallet 餘額；未配置可用餘額 = Wallet 餘額 − 有效預算剩餘額度總和。配置及解除保留不改變總供應量。
- 預算支付須同時驗證預算剩餘額度、來源 Wallet 餘額、操作者授權及配置對象有效性；扣減額度、資產轉移與支付紀錄必須在同一交易，並具備防重放。
- 一般 Wallet 轉移不得動用已保留資金。刪除、封存或解除配置時釋放未使用額度；保留歷史支出與交易紀錄。不得因團隊重建、企業歸屬變更或人員退出而自動轉移資產。
- 同一筆支出只能消耗一個預算，避免 Team 與 Repository 重複扣款；跨組織成本分攤、巢狀預算及週期結轉延後。
- 舊 Team、EnterpriseTeam、Repository Wallet 若存在，必須先盤點並經授權以可追溯交易處置餘額，保留歷史紀錄；禁止直接刪除或改寫餘額。採不相容的新模型，舊 Wallet 類型及缺少 budgets 的快照不再接受；不提供相容讀取。部署前須確認目標環境資料可重建或已另行處置。

## Workforce

管理人力出勤、職級與薪酬政策。

### 人員身分與組織關係

- 直接使用 Identity 所擁有的 Account（AccountId）識別使用者，不建立獨立 Worker 或 User 身分模型。
- 使用 Organization 所擁有的 Membership 表達帳戶與組織的關係；Operations 不複製成員資格，透過既有跨模組契約取得權威事實。
- 出勤與未來個人薪酬均以 AccountId 及 OrganizationId 關聯人員與組織；組織成員資格本身不等於出勤或薪酬資格。出勤及個人薪酬綁定權威 MembershipRevision；結算只採用同一資格版本的薪酬，歷史出勤不因退出而失效。
- 若未來需要獨立聘僱生命週期，再評估 Employment 模型，目前不納入。

### SalaryBand（薪資帶）

以 Contribution 為計價單位，表示組織內不同職級的薪酬參考區間。

| 屬性           | 說明             |
| -------------- | ---------------- |
| OrganizationId | 所屬組織         |
| JobGradeId     | 穩定職級識別碼   |
| Minimum        | 最低參考代幣數量 |
| Midpoint       | 中位參考代幣數量 |
| Maximum        | 最高參考代幣數量 |

#### 基本規則

- MVP 以 (OrganizationId, JobGradeId) 唯一識別現行薪資帶，VersionId 指向核准版本。所有區間及個人 rate 均為每小時 Contribution；結算以整數向下取整。薪資帶核准即生效，提案須比對 BaseVersionId，拒絕過期提案。個人薪酬核准須仍符合提案時的現行版本；已核准薪酬不受後續薪資帶變更影響。
- 僅有效帳號且為當前 Organization Owner 可設定、查詢及列出薪資帶；授權與持久化在同一交易。
- GetSalaryBand、ListSalaryBands 透過 salaryBand action 查詢 operationsSalaryBands；直接設定已禁止。workforce action 提供薪資帶申請與獨立 Owner 審核，核准時原子更新 operationsSalaryBandVersions 與現行薪資帶。已有最小操作 UI。
- Minimum、Midpoint、Maximum 為非負整數，Minimum <= Midpoint <= Maximum。
- 每個組織可獨立設定不同職級的薪資帶；不同職級的區間可以重疊。
- 薪資帶是薪酬參考區間，不代表實際應付薪資或已持有的代幣餘額。
- 建立、調整或刪除薪資帶不得直接發行、支付或轉移代幣，亦不得改變代幣總供應量。

### Attendance（出勤）

已建立 Firestore 持久化及可信組裝入口：operationsAttendances 保存紀錄，operationsActiveAttendances 以 AccountId 唯一鎖定進行中出勤；打卡、切換、結束與指標更新原子完成。workforce action 已提供出勤入口；開始及切換須具備成員資格及 Repository 寫入權限，結束出勤仍須有效帳號。

Repository 是打卡及工作的發生場域，Organization 是人力管理與出勤治理的歸屬。Operations 擁有唯一的權威出勤紀錄；個人、Organization 與 Repository 的查詢及統計均由該紀錄推導。

Attendance 為 Aggregate Root，代表完整出勤週期；AttendanceSegment 為其內部出勤區段，代表在特定 Repository 的工作時間。切換 Repository 不等於結束整體出勤。

| Attendance 屬性 | 說明                               |
| --------------- | ---------------------------------- |
| AttendanceId    | 出勤紀錄識別碼                     |
| OrganizationId  | 組織歸屬                           |
| AccountId       | 出勤人員的既有 Identity 帳戶識別碼 |
| ClockInAt       | 上班時間                           |
| ClockOutAt      | 下班時間；進行中尚未設定           |

| AttendanceSegment 屬性 | 說明                         |
| ---------------------- | ---------------------------- |
| SegmentId              | 區段識別碼                   |
| RepositoryId           | 工作場域                     |
| StartedAt              | 區段開始時間                 |
| EndedAt                | 區段結束時間；進行中尚未設定 |

#### 領域行為

| 行為     | 規則                                                            |
| -------- | --------------------------------------------------------------- |
| ClockIn  | 建立 Attendance 及第一個 AttendanceSegment                      |
| Transfer | 原子性結束目前區段並開啟目標 Repository 區段，不結束 Attendance |
| ClockOut | 同時結束目前區段及 Attendance                                   |

#### 基本規則

- 同一 AccountId 在全平台最多只能有一筆進行中的 Attendance，不得同時在多個 Repository 出勤。
- 每筆進行中的 Attendance 必須恰有一個進行中的 AttendanceSegment；已完成的 Attendance 不得有未結束區段。
- 出勤至少包含一個區段；區段依時間排序，不得重疊，結束時間不得早於開始時間。
- 第一個區段開始時間等於 ClockInAt；Transfer 使用同一時間結束舊區段及開始新區段；最後區段結束時間等於 ClockOutAt。
- 未出勤不得 Transfer 或 ClockOut；已完成的出勤不得再次 Transfer 或 ClockOut。
- Transfer 不得改變 Attendance 的開始時間或既有區段的歷史歸屬。
- ClockIn 驗證有效組織成員資格及 Repository 出勤資格；Transfer 驗證目標 Repository 出勤資格。Organization 與 Collaboration 提供權威事實，Operations 決定出勤是否允許。
- 歷史出勤不得因後續成員或權限異動而改寫；已完成紀錄的更正機制待確認。
- 支援跨日出勤，不以午夜強制結束。
- 未引入休息機制前，完整出勤時長等於各區段時長總和；時長由時間推導，不另作權威事實。
- 出勤僅記錄投入時間，不直接發行、分配或支付 Contribution。

#### MVP 範圍

上班打卡、Repository 轉移、下班打卡、個人／組織／Repository 出勤查詢及時長統計。排班、請假、加班、定位、補卡及自動薪酬計算暫不納入。

## Information

管理營運文件及其內容歷史。

### Document（文件）

Document 是具有獨立識別及生命週期的營運資訊載體，由 Operations 的 Information 邏輯領域擁有。文件可承載制度、流程、規範及其他營運資訊，但不取代其他領域的權威業務事實。

以下為沿用既有 Document／Revision 概念的最小模型草案；文件歸屬及內容形式仍待確認。

| Document 屬性   | 說明                                        |
| --------------- | ------------------------------------------- |
| DocumentId      | 文件識別碼                                  |
| Title           | 文件名稱                                    |
| Scope           | 文件歸屬，候選為 Organization 或 Repository |
| CurrentRevision | 目前內容版本                                |
| Archived        | 是否封存                                    |

| DocumentRevision 屬性 | 說明                       |
| --------------------- | -------------------------- |
| DocumentId            | 所屬文件                   |
| Version               | 文件內的版本識別           |
| Content               | 該版本的文件內容           |
| AuthorAccountId       | 建立該版本的既有帳戶識別碼 |
| CreatedAt             | 版本建立時間               |

#### 基本規則

- Document 的識別與內容版本分離，修改內容不建立新的 Document 身分。
- 已建立的內容版本不得直接覆寫；更新內容建立新版本。
- 同一文件的版本識別不得重複，目前版本必須指向該文件的有效版本。
- 更新須驗證目前版本，避免並行修改造成內容遺失。
- 文件操作須依其歸屬及既有身分驗證權限，不建立平行身分或成員資格模型。
- 文件不得取代 Contribution、Wallet、SalaryBand 或 Attendance 的權威資料。

已建立最小 Firestore 持久化：operationsDocuments 保存目前版本指標，operationsDocumentRevisions 保存不可覆寫版本；建立及更新在同一交易完成，提供可信組裝入口及必須注入的授權契約，未開放公開 API。沿用現有字串內容與候選 Scope，不代表已確認產品格式或歸屬政策。

文件格式、歸屬範圍、封存與刪除規則、附件、審核、發布及簽署流程待確認；不預先建立這些衍生模型。

## 待確認決策

- Transfer 是否允許跨 Organization；建議 MVP 僅允許同一組織內轉移，跨組織須先 ClockOut 再 ClockIn。
- 出勤休息區段、更正流程、資格細則及權限異動後的結束出勤規則。

- Wallet 持有主體及唯一性已確認：Platform、Enterprise、Organization、Account 各一個 Wallet。建立時機及生命週期待確認。
- 分配路徑：所有新發行資產必須先進入 Platform Wallet（已確認）；後續資產分配至企業、組織或個人；團隊與 Repository 僅配置預算。公開分配授權仍待確認。
- 發行總量上限、發行時機、初始 Issuer 的實際 AccountId、代幣銷毀、兌換、轉移授權及帳本與餘額實作規則；MVP 發行授權設計已確認。
- 薪資帶採每小時 Contribution、核准即生效；每組織每職級一筆現行版本。獨立 Owner 審核維持不變，單一 Owner 組織須先增加第二位 Owner 才能完成審核。舊薪資帶、薪酬及出勤快照不相容；部署前須盤點並經授權處置既有資料，不得直接刪除歷史紀錄。
- 個人薪酬的定義、分配與支付規則。

目前採 Firestore 中心化帳本基線；不以區塊鏈或智能合約為必要條件。
