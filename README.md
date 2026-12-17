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
    },
    {
      "id": "runner",
      "title": "スクリプト実行",
      "script": "static/features/runner.js",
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
  },
  "runner": {
    "timeoutSeconds": 30,
    "maxOutputChars": 20000,
    "maxArgsChars": 4000,
    "scripts": [
      {
        "id": "sample-python",
        "name": "サンプルPython",
        "type": "python",
        "path": "scripts/sample.py",
        "description": "引き数をそのまま表示する動作確認用スクリプト",
        "defaultArgs": "--test 1"
      }
    ]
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
- `runner.scripts`: Webから実行できるPython/BAT。ここに書いたものだけ実行できる
- `runner.scripts[].type`: `python` または `bat`
- `runner.scripts[].path`: 実行ファイル。相対パスは配置フォルダ基準
- `runner.scripts[].defaultArgs`: 画面に最初に入れる引き数
- `runner.timeoutSeconds`: 実行の最大秒数。上限300秒
- `runner.maxOutputChars`: 標準出力/エラー出力それぞれの表示上限

引き数はスペース区切りで、空白を含む値はダブルクォートで囲みます。BATでは cmd.exe 経由で実行するため、引き数に `& | < > ^ " % !` は使えません。スクリプトはIISのCGI実行ユーザー権限で動きます。

## 機能追加の構造

機能は `setting.json` の `features` に追加します。

- 画面側: `static/features/<id>.js` を作り、`DevDashboard.register(...)` で登録
- APIが必要な場合: `features/<id>_api.py` を作り、`handle(action, query, config, base_dir)` を実装
- `features` 側の `api` を `true` にすると `api.py?feature=<id>&action=<action>` から呼べます

`logs/sample.log`、`scripts/sample.py`、`scripts/sample.bat` は動作確認用なので削除して構いません。
