# dev_dashboard

仕事環境（Windows Server 2019 + IIS + Python CGI）向けの開発用ダッシュボードです。外部ライブラリやCDNは使っていません。

## 使い方

1. Python CGI (`.py`) が動くIISのフォルダに配置する
2. `setting.json` の `logs.root` を見たいログフォルダに変更する
3. `index.html` にアクセスする

Windowsパスは例として `C:/logs/app` のように `/` 区切りで書くのが簡単です。

初期設定ではIIS側の認証済みユーザーだけがAPIを使えます。匿名アクセスだけのサイトに置く場合は、`requireAuthenticatedUser` を `false` にする前にアクセス範囲を確認してください。

## setting.json

```json
{
  "title": "開発ダッシュボード",
  "requireAuthenticatedUser": true,
  "features": [
    {
      "id": "logs",
      "title": "ログ閲覧",
      "script": "static/features/logs.js",
      "api": true,
      "enabled": true
    }
  ],
  "logs": {
    "root": "./logs",
    "extensions": [".log", ".txt"],
    "recursive": true,
    "maxFiles": 1000,
    "previewBytes": 65536,
    "tailPreview": true
  }
}
```

- `requireAuthenticatedUser`: `true`ならIISの認証済みユーザーだけAPIを使える
- `root`: ログフォルダ。相対パスは配置フォルダ基準
- `extensions`: 一覧に出す拡張子
- `recursive`: サブフォルダも見るか
- `maxFiles`: 一覧に返す最大件数。更新日が新しいものが優先される
- `previewBytes`: 簡易表示する最大バイト数
- `tailPreview`: 大きいファイルで末尾を表示する。`false`なら先頭を表示

## 機能追加の構造

機能は `setting.json` の `features` に追加します。

- 画面側: `static/features/<id>.js` を作り、`DevDashboard.register(...)` で登録
- APIが必要な場合: `features/<id>_api.py` を作り、`handle(action, query, config, base_dir)` を実装
- `features` 側の `api` を `true` にすると `api.py?feature=<id>&action=<action>` から呼べます

`logs/sample.log` は動作確認用なので削除して構いません。
