import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { yomikoCommands } from "../commands.js";

// ==========================================
// ⌨️ コマンド定義の同一性テスト
// ==========================================
// スラッシュコマンドの登録 JSON は Discord 側の表示・権限・選択肢を
// 決める契約そのもの。作り直し前（パリティ基準）の定義と
// 機械的に一致することを、期待値リテラルとの deepEqual で固定する。
// コマンドを意図的に変えるときは、この期待値も一緒に更新すること。

const EXPECTED_COMMANDS = [
  {
    "options": [],
    "name": "join",
    "description": "ボイスチャンネルに接続して読み上げを開始します。",
    "type": 1
  },
  {
    "options": [],
    "name": "leave",
    "description": "ボイスチャンネルから切断して読み上げを終了します。",
    "type": 1
  },
  {
    "options": [
      {
        "type": 3,
        "name": "text",
        "description": "読み上げるテキスト",
        "required": true,
        "max_length": 120
      }
    ],
    "name": "say",
    "description": "現在のボイスチャンネルで指定したテキストを読み上げます。",
    "type": 1
  },
  {
    "options": [
      {
        "min_value": 1,
        "type": 4,
        "name": "id",
        "description": "話者ID",
        "required": true
      }
    ],
    "name": "speaker",
    "description": "このサーバーで使うVOICEVOXの話者IDを変更します。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [],
    "name": "status",
    "description": "読み上げBOTの現在状態を表示します。",
    "type": 1
  },
  {
    "options": [],
    "name": "queue",
    "description": "現在の読み上げキューの件数を表示します。",
    "type": 1
  },
  {
    "options": [],
    "name": "clear",
    "description": "待機中の読み上げをすべて取り消します。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [],
    "name": "skip",
    "description": "現在の読み上げをスキップします。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "max_value": 2,
        "min_value": 0,
        "type": 10,
        "name": "value",
        "description": "音量（0.0〜2.0）",
        "required": true
      }
    ],
    "name": "volume",
    "description": "このサーバーの音量を変更します（0.0〜2.0）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "max_value": 2,
        "min_value": 0.5,
        "type": 10,
        "name": "value",
        "description": "速度（0.5〜2.0）",
        "required": true
      }
    ],
    "name": "speed",
    "description": "このサーバーの読み上げ速度を変更します（0.5〜2.0）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "max_value": 0.15,
        "min_value": -0.15,
        "type": 10,
        "name": "value",
        "description": "ピッチ（-0.15〜0.15）",
        "required": true
      }
    ],
    "name": "pitch",
    "description": "このサーバーのピッチを変更します（-0.15〜0.15）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "type": 3,
        "choices": [
          {
            "name": "allow（読み上げ対象に追加）",
            "value": "allow"
          },
          {
            "name": "block（読み上げ対象から除外）",
            "value": "block"
          },
          {
            "name": "remove（設定を解除）",
            "value": "remove"
          }
        ],
        "name": "action",
        "description": "操作",
        "required": true
      },
      {
        "channel_types": [
          0,
          5,
          11,
          12
        ],
        "name": "channel",
        "description": "対象チャンネル",
        "required": true,
        "type": 7
      }
    ],
    "name": "channel",
    "description": "読み上げ対象チャンネルを設定します（管理者専用）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "type": 3,
        "choices": [
          {
            "name": "block（読み上げを除外）",
            "value": "block"
          },
          {
            "name": "remove（除外を解除）",
            "value": "remove"
          }
        ],
        "name": "action",
        "description": "操作",
        "required": true
      },
      {
        "name": "user",
        "description": "対象ユーザー",
        "required": true,
        "type": 6
      }
    ],
    "name": "user",
    "description": "読み上げ対象ユーザーを設定します（管理者専用）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [],
    "name": "help",
    "description": "利用できるコマンドを表示します。",
    "type": 1
  },
  {
    "options": [],
    "name": "speakers",
    "description": "VOICEVOXの話者一覧を表示します。",
    "type": 1
  },
  {
    "options": [],
    "name": "pause",
    "description": "次の読み上げを一時停止します。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [],
    "name": "resume",
    "description": "読み上げを再開します。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "min_value": 1,
        "type": 4,
        "name": "index",
        "description": "キュー番号（1始まり）",
        "required": true
      }
    ],
    "name": "remove",
    "description": "待機キューから指定番号の文を削除します（管理者専用）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "type": 1,
        "name": "set",
        "description": "自分の声を設定します",
        "options": [
          {
            "min_value": 1,
            "type": 4,
            "name": "speaker",
            "description": "話者ID",
            "required": false
          },
          {
            "max_value": 2,
            "min_value": 0,
            "type": 10,
            "name": "volume",
            "description": "音量（0.0〜2.0）",
            "required": false
          },
          {
            "max_value": 2,
            "min_value": 0.5,
            "type": 10,
            "name": "speed",
            "description": "速度（0.5〜2.0）",
            "required": false
          },
          {
            "max_value": 0.15,
            "min_value": -0.15,
            "type": 10,
            "name": "pitch",
            "description": "ピッチ（-0.15〜0.15）",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "show",
        "description": "自分の声の設定を表示します",
        "options": []
      },
      {
        "type": 1,
        "name": "reset",
        "description": "自分の声の設定をリセットします",
        "options": []
      }
    ],
    "name": "myvoice",
    "description": "自分の声（話者・音量・速度・ピッチ）を設定します。",
    "type": 1
  },
  {
    "options": [
      {
        "type": 1,
        "name": "add",
        "description": "読み替え辞書に登録します",
        "options": [
          {
            "type": 3,
            "name": "word",
            "description": "単語",
            "required": true,
            "max_length": 50,
            "min_length": 1
          },
          {
            "type": 3,
            "name": "reading",
            "description": "読み",
            "required": true,
            "max_length": 100,
            "min_length": 1
          }
        ]
      },
      {
        "type": 1,
        "name": "remove",
        "description": "読み替え辞書から削除します",
        "options": [
          {
            "type": 3,
            "name": "word",
            "description": "単語",
            "required": true,
            "min_length": 1
          }
        ]
      },
      {
        "type": 1,
        "name": "list",
        "description": "読み替え辞書の一覧を表示します",
        "options": []
      }
    ],
    "name": "dict",
    "description": "読み替え辞書を設定します（管理者専用）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [
      {
        "type": 1,
        "name": "on",
        "description": "読み上げをONにします",
        "options": []
      },
      {
        "type": 1,
        "name": "off",
        "description": "読み上げをOFFにします",
        "options": []
      }
    ],
    "name": "toggle",
    "description": "読み上げのON/OFFを切り替えます（管理者専用）。",
    "default_member_permissions": "8",
    "type": 1
  },
  {
    "options": [],
    "name": "voicevox",
    "description": "VOICEVOX Engineへの接続を確認します。",
    "type": 1
  },
  {
    "options": [],
    "name": "ping",
    "description": "Botの応答状態を確認します。",
    "type": 1
  }
];

describe("yomikoCommands", () => {
  it("コマンド数は 23 件で、名前と順序が一致する", () => {
    assert.equal(yomikoCommands.length, 23);
    assert.deepEqual(
      yomikoCommands.map((c) => c.name),
      EXPECTED_COMMANDS.map((c) => c.name),
    );
  });

  it("全コマンドの toJSON がパリティ基準と完全一致する", () => {
    // 📌 toJSON() は undefined のキーを含むため、Discord API へ実際に
    // 送られる形（JSON 往復後）で比較する。
    const actual = JSON.parse(
      JSON.stringify(yomikoCommands.map((c) => c.toJSON())),
    ) as unknown;
    assert.deepEqual(actual, EXPECTED_COMMANDS);
  });

  it("管理者コマンドには default_member_permissions=8 が付く", () => {
    const adminCommands = [
      "speaker",
      "clear",
      "skip",
      "volume",
      "speed",
      "pitch",
      "channel",
      "user",
      "pause",
      "resume",
      "remove",
      "dict",
      "toggle",
    ];
    for (const json of yomikoCommands.map((c) => c.toJSON())) {
      if (adminCommands.includes(json.name)) {
        assert.equal(
          json.default_member_permissions,
          "8",
          `${json.name} は管理者権限が必須`,
        );
      } else {
        assert.equal(
          json.default_member_permissions,
          undefined,
          `${json.name} に権限制限は付かない`,
        );
      }
    }
  });
});
