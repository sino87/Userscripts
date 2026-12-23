# StreetView-Fix-LowResolution

[English](./README.md)

Google ストリートビューの画像が粗く見えるときに、より鮮明に表示するためのユーザースクリプトです。

## なぜ作ったのか

ハードウェアアクセラレーションをオンにしているとストリートビューの画像が粗くなる問題は、2025年9月にはすでに報告されていました。アクセラレーションをオフにすれば画質は改善しますが、これだと動作が重すぎてまともに操作できません。[Reddit のスレッド](https://www.reddit.com/r/GoogleMaps/comments/1npge0s/why_is_street_view_so_fuzzy_now/)

以前は、ブラウザの flags にある **Choose ANGLE graphics backend** で `D3D9` を選ぶ方法もありましたが、その後 Chromium の変更でこの選択肢が削除されてしまいました。[Chromium の変更履歴](https://chromium.googlesource.com/chromium/src/gpu/%2B/d3ee82df65f54f32d7e7749bde6abd5c19f81b67)

Edge で同じ場所を同じ画角で比較したところ、WebGL 2 では低解像度の画像タイル（`zoom=2`）、WebGL 1 では高解像度の画像タイル（`zoom=4`）が読み込まれました。どちらもハードウェアアクセラレーションをオンにした状態での結果ですが、なぜ読み込まれるタイルが変わるのかは、まだ分かっていません。

このスクリプトでは、ストリートビューで WebGL 2 を無効にし、WebGL 1 に切り替えています。これで、ハードウェアアクセラレーションをオンにしたまま、より鮮明な画像でストリートビューを使えます。

## 画質の比較

![ストリートビューの画質が適用前と適用後で交互に切り替わるGIF](./comparison.gif)

![左が適用前の粗い画像、右が適用後の鮮明な画像](./comparison.png)

## ライセンス

MIT
