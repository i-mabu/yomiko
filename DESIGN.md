# 🧭 DESIGN — yomiko 設計とパリティ記録

本書は、フリート再構築（2026-11-29）で yomiko を作り直すにあたっての設計判断と、作り直し前（パリティ基準: 旧 `i-mabu/yomiko`、TypeScript版 v0.1.0 系）との同一性（パリティ）の記録である。

## 1. パリティインベントリ

### 1.1 そのまま維持したもの（preserved）

| 領域 | 内容 |
|---|---|
| スタック | TypeScript（ESM / strict / NodeNext）、Node.js 24+、discord.js 14.28.1（固定）、@discordjs/voice ^0.19.0、opusscript ^0.0.8 |
| スラッシュコマンド | 全23件。登録 JSON（名前・説明・オプション・選択肢・`default_member_permissions`）はパリティ基準と機械的に完全一致（`src/test/commands.test.ts` で固定） |
| メッセージコマンド | `!` プレフィックス17件（スラッシュ版から myvoice / dict / toggle / voicevox / ping / pitch を除いた体系）。引数エラーの文言・使い方メッセージを含む |
| ボタン | 5件（join / leave / status / queue / clear）。clear ボタンは doClear 経由で管理者チェックが効く（Go版の不具合の修正を継承） |
| 応答文言 | Embed のタイトル・本文・色（INFO 0x5865f2 / SUCCESS 0x57f287 / ERROR 0xed4245）・フッター「🔊 よみこ」・ヘルプ全文 |
| VOICEVOX連携 | `audio_query` → 値上書き（volumeScale / speedScale / pitchScale）→ `synthesis` のストリーミング保存。タイムアウト 30s / 10s / 120s（ボディ受信完了まで）。エラー文言（タイムアウト / 接続不可 / 上限 / 保存失敗） |
| TTSキャッシュ | キー = SHA-256（`"v1\0" + text + speaker + volume + speed + pitch`、ピッチを含む）。TTL・mtimeベースLRU・容量GC・合成の直列化（mutex + 二重チェック）・一時ファイル `.tts-<uuid>.wav.tmp` |
| 保存形式 | SQLite `data/yomiko.db`（node:sqlite）。テーブル5件（guild_settings / guild_channels / guild_users / user_voices / dict）のスキーマと値の意味はバイト互換で、本番データがそのまま使える |
| 除外判定 | 禁止ユーザー → 禁止チャンネルの順に優先し、許可チャンネルが1件でもあればホワイトリスト化 |
| 再生 | キュー容量30、世代カウンタによる再生ループ、一時停止ポーリング200ms / 空ポーリング100ms、失敗時 500ms 間隔で最大2回試行、再生タイムアウト45秒、接続 Ready 待ち15秒、切断時の再接続レース5秒 |
| 自動退出 | VCにBotだけになったら `YOMIKO_AUTO_LEAVE_DELAY_MS`（既定60秒）後に退出し、通知チャンネルへ公開Embedを送る。Bot自身の切断・移動（syncChannelId）も追従 |
| Presence | ready 時に `setActivity("メッセージの読み上げ", { type: Listening })`。静的な Watching ではない（パリティの実装どおり） |
| 環境変数 | 名称・既定値・解釈（空白のみの数値 env は未設定扱い、期間サフィックス s/m/h/d、`VOICEVOX_URL` の末尾スラッシュ除去と http/https 検証）はすべて同一 |
| コマンド登録 | 起動時同期なし。`sync-commands` の PUT 上書き同期（ギルド指定 or グローバル、同期前後の取得と比較検証付き）と `clear-commands` の全削除（グローバル＋指定ギルド、削除後検証付き）が唯一の登録経路 |
| pm2 | `ecosystem.config.cjs`（name "yomiko"、fork、instances 1、max_memory_restart 300M、kill_timeout 5000、.env 自前パーサ、Node 24未満のみ `--experimental-sqlite`） |
| 終了処理 | SIGINT / SIGTERM で全プレイヤー破棄 → client 破棄 → store close → exit 0 |

### 1.2 意図的に変えたもの（intentionally different）

| 変更 | 理由 |
|---|---|
| バージョンを 1.0.0 にリセット | フリート再構築の標準（全リポジトリ共通） |
| テストに `commands.test.ts` を追加 | コマンド登録 JSON の機械的同一性を回帰として固定するため（新規3件、合計52件） |
| README のメタ表に「稼働先: 不明」を明記 | リポジトリ内にデプロイ先・稼働サーバーの記録が存在しないため、推測で書かない |

### 1.3 落としたもの（dropped）

| 対象 | 理由 |
|---|---|
| `.githooks` | フリートの方法制約により含めない（ワークフローは Issue → ブランチ → PR → CI → Rebase and merge を GitHub 側で運用） |
| Go版 yomiage 由来の運用物（systemd / Windows運用 / R2バックアップ / 時間帯起動タイマー / Dockerfile） | パリティ基準（TypeScript版）の時点で既に含まれていない。pm2運用が前提 |

## 2. 判断記録

1. **コマンド JSON は「機械的に同一」を正とする。** スラッシュコマンドの定義は Discord 側の表示・権限・既存ユーザーの使い方に直結するため、文言の微調整も含めて一切変更しない。ゴールデン（パリティ基準の `toJSON()` 出力）と JSON 往復後の形で deepEqual するテストで固定した。
2. **保存形式はバイト互換を維持する。** SQLite のスキーマと値の意味を変えると本番の `yomiko.db` が引き継げなくなるため、テーブル定義・既定値・除外判定の優先順はそのままにした。
3. **Presence はパリティどおり Listening とする。** 旧来の静的 Watching ではなく、ready 時に「メッセージの読み上げ」を Listening で設定する現行実装をそのまま維持した。新方式は発明しない。
4. **キャッシュキーにピッチを含める現行仕様を維持する。** Go版パッチ由来のキャッシュ仕様とは異なる点だが、TypeScript版で確定した仕様であり、変えると既存キャッシュが全て無効化されるため触らない。
5. **稼働先は「不明」と記録する。** リポジトリ内（README、CI、ecosystem、コミット履歴）にデプロイ先の証跡がない。実際の運用先はリポジトリ外の情報であり、推測で記載しない。
6. **ライセンスは未定のままにする。** 元の `inumabu/yomiage` がカスタムライセンスであるため、方針決定までは `LICENSE` を置かない（README に明記）。

## 3. 持ち越し（carry-over）記録

| ファイル | 内容 |
|---|---|
| `docs/analysis.md` | 元の Go 版 `inumabu/yomiage`（v5.3.6）の機能分析ドキュメント。歴史資料として内容をそのまま持ち越した唯一のファイル。コードの持ち越しは一切ない（全ソースファイルは新規に書き起こした） |

## 4. 検証結果（2026-11-29）

- `./build.sh`（npm ci → 型チェック → ビルド → テスト）: 全ステップ成功
- テスト: 52件すべて成功（パリティ再現49件＋コマンド同一性3件）
- コマンド JSON: パリティ基準のゴールデンと完全一致（23/23件、文字列比較でも一致）
- 全コミット SSH 署名（G）を確認

## 5. 未検証事項

- 実 Discord サーバーでの接続・読み上げ・ボタン操作、実 VOICEVOX Engine との連携はこの環境では検証していない（モックサーバーでの連携テストまで）。
- 本番 `yomiko.db` の実データでの起動確認は行っていない（スキーマ互換はテストで担保）。
