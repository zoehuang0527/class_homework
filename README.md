# 作業繳交系統

## 本機預覽

在專案根目錄啟動靜態網站後，開啟 [本機預覽](http://127.0.0.1:43272/)。

```sh
python3 -m http.server 43272 --bind 127.0.0.1 --directory public
```

預覽使用範例聯絡簿事項。手動新增的事項和繳交狀態會保存在目前瀏覽器。每筆事項有 1～30 號共 30 位學生，預設為未交。已交為綠色、待補為黃色、未交為灰色、遲交為紅色。繳交進度包含已交及遲交，「一鍵繳交」會把 30 位學生全部設為已交。

## 封存與學生繳交歷史

在事項中按「封存事項」，會把事項及當時的繳交狀態保存到「封存紀錄」。從聯絡簿同步的事項即使後來變更或刪除，封存中的資料也會保留。「學生繳交歷史」可依座號查看進行中和已封存事項的未交、待補紀錄。

在「封存紀錄」按「還原事項」會將事項移回「進行中」，保留原有繳交狀態。聯絡簿原始事項仍符合同步條件時，會繼續使用聯絡簿的最新資料。若原始事項已刪除、取消行事曆日期或改為其他類別，則以封存內容還原為獨立事項。

## Firebase 同步

網站與 `class_contact` 共用 Firebase 專案 `class-contact-zoe-20261206`。有教師權限的帳號可以登入。

- Firestore `entries` 裡的「攜帶與繳交」和「作業」只要有行事曆日期，就會直接顯示為繳交事項。日期、標題和備註跟隨聯絡簿更新，取消日期或刪除來源會將事項從清單移除。
- 聯絡簿事項的繳交狀態以同一個文件 ID 儲存在 `homeworkContactProgress`。變更日期或重新填入日期時會保留狀態。
- 手動新增的事項及其繳交狀態存放在 `homeworkManualItems`。
- `homeworkArchives` 保存封存當時的事項、繳交日期及學生狀態。

### 部署

`.firebaserc` 已將 `homework` 部署目標綁定到 [作業繳交系統正式網站](https://class-homework-zoe-20261206.web.app/)。兩個網站共用一套 Firestore 規則，請從此專案部署共用規則。若只更新聯絡簿網站，請在 `class_contact` 使用 `firebase deploy --only hosting`，避免用舊規則覆蓋作業集合的權限。

```sh
firebase deploy --only firestore:rules,hosting:homework
```

### 模擬器

啟動 Auth 與 Firestore 模擬器後，在預覽網址加上 `?firebase=emulator`。在 Auth 模擬器建立測試帳號，並在 Firestore 模擬器以同一 UID 建立 `members/{uid}`，將 `role` 設為 `teacher`。

```sh
firebase emulators:start --only auth,firestore --project demo-class-homework
```
