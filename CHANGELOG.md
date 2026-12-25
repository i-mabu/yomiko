# 📜 更新履歴

更新履歴はこのファイルに記録します。

## [Unreleased]

- 文書: READMEを英日二本立て化（README.md=英語、README.ja.md=日本語、冒頭に言語切替リンク）。CONTRIBUTING.ja.mdとSECURITY英日版を追加し、ライセンス表記（MIT確定済み）と状態表記の陳腐化を是正
- CIをNode 24/26＋Windowsのマトリクス化し、mainへのpushはキャンセルしない（PRのみ）よう変更。版一致検証（package.json / package-lock.json）・秘密情報スキャン（検出値は表示せず場所と種別のみ）・テスト0件ガードを追加
- Releaseは型チェック・ビルド・テストとタグ／版一致・CHANGELOG節の検証を通ってから公開するよう変更（従来は無検証）。書き込み権限はReleaseジョブのみに限定
- engines（Node 24以上）を`.npmrc`のengine-strictとbuild.sh / build.batの前提チェックで実効化

## v1.0.0（2026-11-29）

- 本番反映: 未反映（本番稼働は確認していない。節目タグのみ）
- 実機確認: 未実施（このタグ付けに伴う実機確認は行っていない）

- 本番反映: 未反映（本番稼働は確認していない。節目タグのみ）
- 実機確認: 未実施（このタグ付けに伴う実機確認は行っていない）

- フリート再構築に伴い、yomiko を新規に作り直し（バージョンを 1.0.0 にリセット）。機能・コマンド・保存形式・環境変数は作り直し前と同一（パリティの詳細は [DESIGN.md](DESIGN.md)）
- スラッシュコマンド全23件の登録 JSON が従来と機械的に一致することをテストで固定（`src/test/commands.test.ts` を追加、テスト合計52件）
- CI（GitHub Actions、workflow_dispatch 付き）を最初から整備
- 一括ビルドスクリプト `build.sh` / `build.bat` を同梱
