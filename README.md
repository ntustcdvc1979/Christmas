# 聖誕節交換禮物

台科崇德志工社期末聚餐的交換禮物網站。

| 畫面 | 網址 | 裝置 |
| --- | --- | --- |
| 使用者 | https://ntustcdvc1979.github.io/Christmas/ | 手機（直式） |
| 投影幕 | https://ntustcdvc1979.github.io/Christmas/screen.html | 電腦接投影機（橫式） |
| 主持人 | https://ntustcdvc1979.github.io/Christmas/host.html | 手機或電腦，需 Google 登入 |

## 活動當天

1. 電腦開投影幕頁，**點一下畫面**讓音樂出聲，再按「全螢幕」。
2. 主持人在自己的裝置登入主持人頁。
3. 大家掃 QR Code，拍照登記禮物，也可以掛上祝福。
4. 主持人按「開始交換」，再一個一個公布。

投影幕的鏡頭會慢慢繞著聖誕樹走，也可以左右拖曳自己轉；點樹上的卡片或樹下的禮物會放大查看。

全部公布完後，主持人頁和投影幕右下角都可以在交換圓圈和聖誕樹之間切換。

主持人頁可以開關背景音樂，以及投影幕右上角的 QR Code。

使用者頁有中文和英文，預設依手機的語言，右上角可以切換。文字都在 `js/i18n.js`。

祝福卡片的三個問題和顏色寫在 `js/questions.js`。

彩排後，在主持人頁按「全部清空」就能重新開始。

## 配對規則

`js/draw.js` 把所有禮物隨機洗牌後首尾相接，每份禮物送給下一位，所以全部人只會形成一個圈，也不會抽到自己。完整結果存在 `private/draw`，公布前只有主持人帳號讀得到。

## 更換或新增主持人

在 [Firestore 主控台](https://console.firebase.google.com/project/cdvc-christmas-2026/firestore) 編輯 `config/hosts` 的 `emails` 陣列，存檔後立即生效。

## 技術

純靜態網頁，不需要建置。3D 用 three.js，資料與登入用 Firebase（Firestore、Authentication），照片壓縮後直接存在 Firestore。音樂是公有領域的聖誕歌，由 Web Audio 即時演奏。

```sh
npm test                           # 配對與歌曲測試
firebase deploy --only firestore   # 修改 firestore.rules 後部署
```
