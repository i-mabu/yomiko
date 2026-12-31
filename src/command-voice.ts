// 🤖 ⌨️ 読み上げ操作コマンド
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

import {
  EMBED_COLOR_ERROR,
  EMBED_COLOR_INFO,
  EMBED_COLOR_SUCCESS,
  NOT_CONNECTED_MESSAGE,
  actionRow,
  adminError,
  normalizeResolvers,
  type CommandContext,
  type CommandTarget,
} from "./command-helpers.js";

export async function doJoin(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  if (!target.voiceChannelId) {
    await target.respond(
      "🎙️ ボイスチャンネルに参加してください",
      "先にボイスチャンネルへ参加してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const player = ctx.players.getOrCreate(target.guild.id);
  if (player.status.connected) {
    await target.respond(
      "🎙️ 接続済みです",
      "すでにボイスチャンネルに接続しています。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const joined = await player.join(
    target.voiceChannelId,
    target.guild.voiceAdapterCreator,
    target.notifyChannelId,
  );
  if (!joined) {
    await target.respond(
      "❌ 接続できませんでした",
      "ボイスチャンネルに接続できませんでした。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  await target.respond(
    "🎙️ 読み上げを開始しました",
    "読み上げを開始しました。",
    EMBED_COLOR_SUCCESS,
    [actionRow()],
  );
}

export async function doLeave(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  const player = ctx.players.get(target.guild.id);
  if (!player || !player.status.connected) {
    await target.respond(
      "🎙️ 読み上げをしていません",
      "現在このサーバーでは読み上げをしていません。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  player.leave();
  await target.respond(
    "👋 読み上げを終了しました",
    "読み上げを終了しました。",
    EMBED_COLOR_SUCCESS,
    [actionRow()],
  );
}

export async function doSay(
  ctx: CommandContext,
  target: CommandTarget,
  rawText: string,
): Promise<void> {
  const text = rawText.trim();
  if (!text) {
    await target.respond(
      "⚠️ 文章を指定してください",
      "読み上げる文章を指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (runeLength(text) > 120) {
    await target.respond(
      "⚠️ 文章が長すぎます",
      "120 文字以内で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const player = ctx.players.get(target.guild.id);
  if (!player || !player.status.connected) {
    await target.respond(
      "🎙️ 読み上げをしていません",
      NOT_CONNECTED_MESSAGE,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const settings = ctx.store.getGuildSettings(target.guild.id);
  if (!settings.enabled) {
    await target.respond(
      "⏸️ 読み上げはOFFです",
      "現在、読み上げはOFFになっています。`/toggle on` で有効にしてください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const normalized = normalizeText(
    text,
    ctx.store.listDict(target.guild.id),
    normalizeResolvers(target.guild),
  );
  if (!normalized) {
    await target.respond(
      "⚠️ 文章を指定してください",
      "読み上げる文章を指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  // 📝 辞書置換で読みが原文より長くなることがあるため、正規化後にも
  // 上限を確認する（自動読み上げ側は正規化後の長さで判定している）。
  if (runeLength(normalized) > 120) {
    await target.respond(
      "⚠️ 文章が長すぎます",
      "120 文字以内で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const result = player.enqueue(normalized, target.userId);
  if (result === "not-connected") {
    await target.respond(
      "🎙️ 読み上げをしていません",
      NOT_CONNECTED_MESSAGE,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (result === "full") {
    await target.respond(
      "📚 キューがいっぱいです",
      "読み上げキューがいっぱいです。少し待ってから再度お試しください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  await target.respond(
    "📣 キューに追加しました",
    "キューに追加しました。",
    EMBED_COLOR_SUCCESS,
    [actionRow()],
  );
}

export async function doSetSpeaker(
  ctx: CommandContext,
  target: CommandTarget,
  id: number,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (!Number.isInteger(id) || id < 1) {
    await target.respond(
      "⚠️ 話者IDが正しくありません",
      "話者IDは1以上で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  ctx.store.setGuildSettings(target.guild.id, { speaker: id });
  await target.respond(
    "🗣️ 話者を変更しました",
    `話者IDを ${id} に設定しました。`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doStatus(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  const player = ctx.players.get(target.guild.id);
  const settings = ctx.store.getGuildSettings(target.guild.id);
  const connected = player?.status.connected ?? false;
  const lines = [
    `**接続状態**　${connected && player?.channelId ? `<#${player.channelId}>` : "未接続"}`,
    `**読み上げ**　${settings.enabled ? "ON" : "OFF"}`,
    `**話者ID**　${settings.speaker}`,
    `**音量**　${settings.volume.toFixed(2)}`,
    `**速度**　${settings.speed.toFixed(2)}`,
    `**ピッチ**　${settings.pitch.toFixed(2)}`,
    `**待機**　${player?.status.queueLength ?? 0}件`,
  ];
  const current = player?.currentText;
  if (current) {
    lines.push(`**現在の文**　${truncateRunes(current, 40)}`);
  }
  await target.respond(
    "📊 読み上げBOTの状態",
    lines.join("\n"),
    EMBED_COLOR_INFO,
    [actionRow()],
  );
}

export async function doQueue(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  const player = ctx.players.get(target.guild.id);
  if (!player || !player.status.connected) {
    await target.respond(
      "🎙️ 読み上げをしていません",
      NOT_CONNECTED_MESSAGE,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const items = player.queueList();
  if (items.length === 0) {
    await target.respond(
      "📚 読み上げキュー",
      "📚 読み上げキューには 0 件の待機があります。",
      EMBED_COLOR_INFO,
      [actionRow()],
    );
    return;
  }
  const list = items.map((item, i) => `${i + 1}. ${item.text}`).join("\n");
  await target.respond(
    "📚 読み上げキュー",
    truncateRunes(
      `📚 読み上げキューには ${items.length} 件の待機があります。\n${list}`,
      1900,
    ),
    EMBED_COLOR_INFO,
    [actionRow()],
  );
}

export async function doClear(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  const player = ctx.players.get(target.guild.id);
  if (!player || !player.status.connected) {
    await target.respond(
      "🎙️ 読み上げをしていません",
      NOT_CONNECTED_MESSAGE,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const count = player.clearQueue();
  await target.respond(
    "🧹 キューを消去しました",
    `待機中の読み上げを ${count} 件取り消しました。`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doSkip(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  const player = ctx.players.get(target.guild.id);
  if (!player || !player.status.connected) {
    await target.respond(
      "🎙️ 読み上げをしていません",
      NOT_CONNECTED_MESSAGE,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (!player.currentText) {
    await target.respond(
      "⏭️ 読み上げ中ではありません",
      "現在読み上げ中の文章はありません。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  player.skip();
  await target.respond(
    "⏭️ スキップしました",
    "現在の読み上げをスキップしました。",
    EMBED_COLOR_SUCCESS,
  );
}

export async function doSetVolume(
  ctx: CommandContext,
  target: CommandTarget,
  value: number,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (!Number.isFinite(value) || value < 0 || value > 2) {
    await target.respond(
      "⚠️ 音量が正しくありません",
      "音量は 0.0〜2.0 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  ctx.store.setGuildSettings(target.guild.id, { volume: value });
  await target.respond(
    "🔊 音量を変更しました",
    `音量を ${value.toFixed(2)} に設定しました。`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doSetSpeed(
  ctx: CommandContext,
  target: CommandTarget,
  value: number,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (!Number.isFinite(value) || value < 0.5 || value > 2) {
    await target.respond(
      "⚠️ 速度が正しくありません",
      "速度は 0.5〜2.0 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  ctx.store.setGuildSettings(target.guild.id, { speed: value });
  await target.respond(
    "⏩ 速度を変更しました",
    `読み上げ速度を ${value.toFixed(2)} に設定しました。`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doSetPitch(
  ctx: CommandContext,
  target: CommandTarget,
  value: number,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (!Number.isFinite(value) || value < -0.15 || value > 0.15) {
    await target.respond(
      "⚠️ ピッチが正しくありません",
      "ピッチは -0.15〜0.15 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  ctx.store.setGuildSettings(target.guild.id, { pitch: value });
  await target.respond(
    "🎵 ピッチを変更しました",
    `ピッチを ${value.toFixed(2)} に設定しました。`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doChannel(
  ctx: CommandContext,
  target: CommandTarget,
  action: string,
  channelId: string,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (action === "allow") {
    ctx.store.setChannelMode(target.guild.id, channelId, "allow");
    await target.respond(
      "📢 チャンネルを設定しました",
      `チャンネル <#${channelId}> を読み上げ対象に追加しました。`,
      EMBED_COLOR_SUCCESS,
    );
  } else if (action === "block") {
    ctx.store.setChannelMode(target.guild.id, channelId, "block");
    await target.respond(
      "📢 チャンネルを設定しました",
      `チャンネル <#${channelId}> を読み上げ対象から除外しました。`,
      EMBED_COLOR_SUCCESS,
    );
  } else if (action === "remove") {
    ctx.store.removeChannel(target.guild.id, channelId);
    await target.respond(
      "📢 チャンネルを設定しました",
      `チャンネル <#${channelId}> の設定を解除しました。`,
      EMBED_COLOR_SUCCESS,
    );
  } else {
    await target.respond(
      "⚠️ 使い方が正しくありません",
      "使い方: !channel allow|block|remove チャンネルID",
      EMBED_COLOR_ERROR,
    );
  }
}

export async function doUser(
  ctx: CommandContext,
  target: CommandTarget,
  action: string,
  userId: string,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (action === "block") {
    ctx.store.setUserBlocked(target.guild.id, userId, true);
    await target.respond(
      "🚫 ユーザーを設定しました",
      `ユーザー <@${userId}> の読み上げを除外しました。`,
      EMBED_COLOR_SUCCESS,
    );
  } else if (action === "remove") {
    ctx.store.setUserBlocked(target.guild.id, userId, false);
    await target.respond(
      "🚫 ユーザーを設定しました",
      `ユーザー <@${userId}> の除外を解除しました。`,
      EMBED_COLOR_SUCCESS,
    );
  } else {
    await target.respond(
      "⚠️ 使い方が正しくありません",
      "ユーザー操作は block / remove のいずれかで指定してください。",
      EMBED_COLOR_ERROR,
    );
  }
}

export async function doHelp(
  _ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  const description = [
    "**基本**",
    "`/join` ボイスチャンネルに接続して読み上げを開始します。",
    "`/leave` ボイスチャンネルから切断して読み上げを終了します。",
    "`/say <文章>` 指定したテキストを読み上げます。",
    "`/status` 読み上げBOTの現在状態を表示します。",
    "",
    "**キュー**",
    "`/queue` 待機中の読み上げ件数を表示します。",
    "`/remove <番号>` 待機キューから指定番号の文を削除します（管理者）。",
    "`/clear` 待機中の読み上げをすべて取り消します（管理者）。",
    "`/skip` 現在の読み上げをスキップします（管理者）。",
    "`/pause` 次の読み上げを一時停止します（管理者）。",
    "`/resume` 読み上げを再開します（管理者）。",
    "",
    "**設定（管理者）**",
    "`/speaker <ID>` 話者IDを変更します。",
    "`/volume <0.0-2.0>` 音量を変更します。",
    "`/speed <0.5-2.0>` 読み上げ速度を変更します。",
    "`/pitch <-0.15-0.15>` ピッチを変更します。",
    "`/toggle on|off` 読み上げのON/OFFを切り替えます。",
    "",
    "**除外（管理者）**",
    "`/channel allow|block|remove <#チャンネル>` 読み上げ対象チャンネルを設定します。",
    "`/user block|remove <@ユーザー>` 読み上げ対象ユーザーを設定します。",
    "",
    "**自分の声**",
    "`/myvoice set|show|reset` 自分の声（話者・音量・速度・ピッチ）を設定します。",
    "",
    "**辞書（管理者）**",
    "`/dict add|remove|list` 読み替え辞書を設定します。",
    "",
    "**その他**",
    "`/speakers` VOICEVOXの話者一覧を表示します。",
    "`/voicevox` VOICEVOX Engineへの接続を確認します。",
    "`/ping` Botの応答状態を確認します。",
    "",
    "`!` から始まるメッセージコマンド（`!join` / `!say 文章` など）も使えます。",
  ].join("\n");
  await target.respond("📖 ヘルプ", description, EMBED_COLOR_INFO);
}

