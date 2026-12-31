// 🤖 ⌨️ スラッシュコマンド定義
// 💡 commands.ts から再公開される

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type GuildMember,
  type TextBasedChannel,
} from "discord.js";
import {
  normalizeText,
  runeLength,
  truncateRunes,
  type NormalizeContext,
} from "./normalize.js";
import type { YomikoConfig } from "./config.js";
import type { YomikoStore } from "./store.js";
import type { PlayerManager } from "./player.js";
import { VoicevoxError, type VoicevoxClient } from "./voicevox.js";


const ADMIN = PermissionFlagsBits.Administrator;

// 🤖 ⌨️ スラッシュコマンド定義。登録は sync-commands.ts が一括で行う
// （起動時の自動同期はしない）。
export const yomikoCommands: SlashCommandBuilder[] = [
  new SlashCommandBuilder()
    .setName("join")
    .setDescription("ボイスチャンネルに接続して読み上げを開始します。"),
  new SlashCommandBuilder()
    .setName("leave")
    .setDescription("ボイスチャンネルから切断して読み上げを終了します。"),
  new SlashCommandBuilder()
    .setName("say")
    .setDescription("現在のボイスチャンネルで指定したテキストを読み上げます。")
    .addStringOption((opt) =>
      opt
        .setName("text")
        .setDescription("読み上げるテキスト")
        .setRequired(true)
        .setMaxLength(120),
    ),
  new SlashCommandBuilder()
    .setName("speaker")
    .setDescription("このサーバーで使うVOICEVOXの話者IDを変更します。")
    .setDefaultMemberPermissions(ADMIN)
    .addIntegerOption((opt) =>
      opt
        .setName("id")
        .setDescription("話者ID")
        .setRequired(true)
        .setMinValue(1),
    ),
  new SlashCommandBuilder()
    .setName("status")
    .setDescription("読み上げBOTの現在状態を表示します。"),
  new SlashCommandBuilder()
    .setName("queue")
    .setDescription("現在の読み上げキューの件数を表示します。"),
  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("待機中の読み上げをすべて取り消します。")
    .setDefaultMemberPermissions(ADMIN),
  new SlashCommandBuilder()
    .setName("skip")
    .setDescription("現在の読み上げをスキップします。")
    .setDefaultMemberPermissions(ADMIN),
  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("このサーバーの音量を変更します（0.0〜2.0）。")
    .setDefaultMemberPermissions(ADMIN)
    .addNumberOption((opt) =>
      opt
        .setName("value")
        .setDescription("音量（0.0〜2.0）")
        .setRequired(true)
        .setMinValue(0)
        .setMaxValue(2),
    ),
  new SlashCommandBuilder()
    .setName("speed")
    .setDescription("このサーバーの読み上げ速度を変更します（0.5〜2.0）。")
    .setDefaultMemberPermissions(ADMIN)
    .addNumberOption((opt) =>
      opt
        .setName("value")
        .setDescription("速度（0.5〜2.0）")
        .setRequired(true)
        .setMinValue(0.5)
        .setMaxValue(2),
    ),
  new SlashCommandBuilder()
    .setName("pitch")
    .setDescription("このサーバーのピッチを変更します（-0.15〜0.15）。")
    .setDefaultMemberPermissions(ADMIN)
    .addNumberOption((opt) =>
      opt
        .setName("value")
        .setDescription("ピッチ（-0.15〜0.15）")
        .setRequired(true)
        .setMinValue(-0.15)
        .setMaxValue(0.15),
    ),
  new SlashCommandBuilder()
    .setName("channel")
    .setDescription("読み上げ対象チャンネルを設定します（管理者専用）。")
    .setDefaultMemberPermissions(ADMIN)
    .addStringOption((opt) =>
      opt
        .setName("action")
        .setDescription("操作")
        .setRequired(true)
        .addChoices(
          { name: "allow（読み上げ対象に追加）", value: "allow" },
          { name: "block（読み上げ対象から除外）", value: "block" },
          { name: "remove（設定を解除）", value: "remove" },
        ),
    )
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("対象チャンネル")
        .setRequired(true)
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement,
          ChannelType.GuildPublicThread,
          ChannelType.GuildPrivateThread,
        ),
    ),
  new SlashCommandBuilder()
    .setName("user")
    .setDescription("読み上げ対象ユーザーを設定します（管理者専用）。")
    .setDefaultMemberPermissions(ADMIN)
    .addStringOption((opt) =>
      opt
        .setName("action")
        .setDescription("操作")
        .setRequired(true)
        .addChoices(
          { name: "block（読み上げを除外）", value: "block" },
          { name: "remove（除外を解除）", value: "remove" },
        ),
    )
    .addUserOption((opt) =>
      opt.setName("user").setDescription("対象ユーザー").setRequired(true),
    ),
  new SlashCommandBuilder()
    .setName("help")
    .setDescription("利用できるコマンドを表示します。"),
  new SlashCommandBuilder()
    .setName("speakers")
    .setDescription("VOICEVOXの話者一覧を表示します。"),
  new SlashCommandBuilder()
    .setName("pause")
    .setDescription("次の読み上げを一時停止します。")
    .setDefaultMemberPermissions(ADMIN),
  new SlashCommandBuilder()
    .setName("resume")
    .setDescription("読み上げを再開します。")
    .setDefaultMemberPermissions(ADMIN),
  new SlashCommandBuilder()
    .setName("remove")
    .setDescription("待機キューから指定番号の文を削除します（管理者専用）。")
    .setDefaultMemberPermissions(ADMIN)
    .addIntegerOption((opt) =>
      opt
        .setName("index")
        .setDescription("キュー番号（1始まり）")
        .setRequired(true)
        .setMinValue(1),
    ),
  new SlashCommandBuilder()
    .setName("myvoice")
    .setDescription("自分の声（話者・音量・速度・ピッチ）を設定します。")
    .addSubcommand((sub) =>
      sub
        .setName("set")
        .setDescription("自分の声を設定します")
        .addIntegerOption((opt) =>
          opt.setName("speaker").setDescription("話者ID").setMinValue(1),
        )
        .addNumberOption((opt) =>
          opt
            .setName("volume")
            .setDescription("音量（0.0〜2.0）")
            .setMinValue(0)
            .setMaxValue(2),
        )
        .addNumberOption((opt) =>
          opt
            .setName("speed")
            .setDescription("速度（0.5〜2.0）")
            .setMinValue(0.5)
            .setMaxValue(2),
        )
        .addNumberOption((opt) =>
          opt
            .setName("pitch")
            .setDescription("ピッチ（-0.15〜0.15）")
            .setMinValue(-0.15)
            .setMaxValue(0.15),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("show").setDescription("自分の声の設定を表示します"),
    )
    .addSubcommand((sub) =>
      sub.setName("reset").setDescription("自分の声の設定をリセットします"),
    ),
  new SlashCommandBuilder()
    .setName("dict")
    .setDescription("読み替え辞書を設定します（管理者専用）。")
    .setDefaultMemberPermissions(ADMIN)
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("読み替え辞書に登録します")
        .addStringOption((opt) =>
          opt
            .setName("word")
            .setDescription("単語")
            .setRequired(true)
            .setMinLength(1)
            .setMaxLength(50),
        )
        .addStringOption((opt) =>
          opt
            .setName("reading")
            .setDescription("読み")
            .setRequired(true)
            .setMinLength(1)
            .setMaxLength(100),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("remove")
        .setDescription("読み替え辞書から削除します")
        .addStringOption((opt) =>
          opt
            .setName("word")
            .setDescription("単語")
            .setRequired(true)
            .setMinLength(1),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("list").setDescription("読み替え辞書の一覧を表示します"),
    ),
  new SlashCommandBuilder()
    .setName("toggle")
    .setDescription("読み上げのON/OFFを切り替えます（管理者専用）。")
    .setDefaultMemberPermissions(ADMIN)
    .addSubcommand((sub) =>
      sub.setName("on").setDescription("読み上げをONにします"),
    )
    .addSubcommand((sub) =>
      sub.setName("off").setDescription("読み上げをOFFにします"),
    ),
  new SlashCommandBuilder()
    .setName("voicevox")
    .setDescription("VOICEVOX Engineへの接続を確認します。"),
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Botの応答状態を確認します。"),
  // 🗄️ ⌨️ addXxxOption / addSubcommand を呼ぶと推論型が SlashCommandBuilder
  // ではなくなる（discord.js の仕様）ため、配列全体をキャストする。
] as unknown as SlashCommandBuilder[];

