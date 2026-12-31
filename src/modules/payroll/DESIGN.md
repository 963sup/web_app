# 結算付款｜結算與扣款分工

現行設計 · [程式入口](application/payroll-settlement.services.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

經 Attendance 取已完成工時，按同一 membershipRevision 向 Compensation 查整段費率。無唯一費率時停止提案。保存工時與整數計薪快照，另一位 Owner 獨立核准。

## 一致性與邊界

付款使用 settlement-${attendanceId} 請求 Finance Transfer Port。入口注入同一 Firestore 交易，扣款、入帳、交易紀錄與 operationsSettlements 付款結果共同提交，失敗一起回滾。

## 驗證重點

模擬轉帳後提交前失敗，查核兩端餘額與付款狀態均未改變。並行付款只發生一次資產移轉。

## 核准與付款分離 · 取捨與反例

確認回滾才可依原識別重試。結果未知先核對 payment 與交易引用，有交易但無對應付款時拒絕衝突，不換 ID。駁回更正及已付補差額列待決策。

[行為契約](SPEC.md)

## 核准狀態與付款事實

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> approved
    pending --> rejected
    approved --> approved : 付款成功後另存 payment
```

付款不新增 paid 核准狀態。payment 已存在時不能再次付款。[核准型別](domain/payroll-approval.value-objects.ts) 與[結算聚合](domain/payroll-settlement.aggregates.ts) 分別維護兩項限制。

## 操作介面

依出勤及結算投影的 canDecide 和 canPay 顯示操作。確認面板綁定該列的 attendanceId，完成後重新讀取投影。
