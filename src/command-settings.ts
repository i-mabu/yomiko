// 🤖 ⌨️ 設定・辞書コマンド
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
  adminError,
  type CommandContext,
  type CommandTarget,
} from "./command-helpers.js";

export async function doSpeakers(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  let speakers;
  try {
    speakers = await ctx.voicevox.listSpeakers();
  } catch (error) {
    const message =
      error instanceof VoicevoxError
        ? error.message
        : "話者一覧の取得に失敗しました。";
    await target.respond(
      "⚠️ 話者一覧を取得できませんでした",
      message,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (speakers.length === 0) {
    await target.respond(
      "🗣️ 話者一覧",
      "利用可能な話者がありません。",
      EMBED_COLOR_INFO,
    );
    return;
  }
  const lines = ["利用可能な話者:"];
  for (const speaker of speakers) {
    for (const style of speaker.styles) {
      lines.push(`${style.id}: ${speaker.name}（${style.name}）`);
    }
  }
  await target.respond(
    "🗣️ 話者一覧",
    truncateRunes(lines.join("\n"), 1900),
    EMBED_COLOR_INFO,
  );
}

export async function doPause(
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
  player.pause();
  await target.respond(
    "⏸️ 一時停止しました",
    "次の読み上げを一時停止しました。再開するには `/resume` を実行してください。",
    EMBED_COLOR_SUCCESS,
  );
}

export async function doResume(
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
  player.resume();
  await target.respond(
    "▶️ 再開しました",
    "読み上げを再開しました。",
    EMBED_COLOR_SUCCESS,
  );
}

export async function doRemove(
  ctx: CommandContext,
  target: CommandTarget,
  index: number,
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
  const count = player.queueList().length;
  if (!Number.isInteger(index) || index < 1 || index > count) {
    await target.respond(
      "⚠️ キュー番号が正しくありません",
      `キュー番号は 1〜${count} で指定してください。`,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const removed = player.removeFromQueue(index - 1);
  if (!removed) {
    await target.respond(
      "⚠️ キュー番号が正しくありません",
      `キュー番号は 1〜${count} で指定してください。`,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  await target.respond(
    "🗑️ キューを削除しました",
    `キュー ${index} 番を削除しました: ${removed.text}`,
    EMBED_COLOR_SUCCESS,
  );
}

interface VoiceSettingsLike {
  speaker: number;
  volume: number;
  speed: number;
  pitch: number;
}

interface UserVoiceLike {
  speaker: number | null;
  volume: number | null;
  speed: number | null;
  pitch: number | null;
}

// 🎤 自分の声の表示行。未設定の項目は「サーバー既定」とし、
// サーバー設定と合成した実効値も併記する。
function formatUserVoiceLines(
  settings: VoiceSettingsLike,
  userVoice: UserVoiceLike,
): string[] {
  const speaker = userVoice.speaker ?? settings.speaker;
  const volume = userVoice.volume ?? settings.volume;
  const speed = userVoice.speed ?? settings.speed;
  const pitch = userVoice.pitch ?? settings.pitch;
  return [
    `**話者ID**　${userVoice.speaker ?? "サーバー既定"}（実効: ${speaker}）`,
    `**音量**　${userVoice.volume === null ? "サーバー既定" : userVoice.volume.toFixed(2)}（実効: ${volume.toFixed(2)}）`,
    `**速度**　${userVoice.speed === null ? "サーバー既定" : userVoice.speed.toFixed(2)}（実効: ${speed.toFixed(2)}）`,
    `**ピッチ**　${userVoice.pitch === null ? "サーバー既定" : userVoice.pitch.toFixed(2)}（実効: ${pitch.toFixed(2)}）`,
  ];
}

export async function doMyVoiceSet(
  ctx: CommandContext,
  target: CommandTarget,
  opts: {
    speaker?: number | null;
    volume?: number | null;
    speed?: number | null;
    pitch?: number | null;
  },
): Promise<void> {
  const { speaker, volume, speed, pitch } = opts;
  if (speaker == null && volume == null && speed == null && pitch == null) {
    await target.respond(
      "⚠️ 項目を指定してください",
      "設定する項目を指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (speaker != null && (!Number.isInteger(speaker) || speaker < 1)) {
    await target.respond(
      "⚠️ 話者IDが正しくありません",
      "話者IDは1以上で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (
    volume != null &&
    (!Number.isFinite(volume) || volume < 0 || volume > 2)
  ) {
    await target.respond(
      "⚠️ 音量が正しくありません",
      "音量は 0.0〜2.0 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (speed != null && (!Number.isFinite(speed) || speed < 0.5 || speed > 2)) {
    await target.respond(
      "⚠️ 速度が正しくありません",
      "速度は 0.5〜2.0 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  if (
    pitch != null &&
    (!Number.isFinite(pitch) || pitch < -0.15 || pitch > 0.15)
  ) {
    await target.respond(
      "⚠️ ピッチが正しくありません",
      "ピッチは -0.15〜0.15 の範囲で指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const patch: {
    speaker?: number | null;
    volume?: number | null;
    speed?: number | null;
    pitch?: number | null;
  } = {};
  if (speaker != null) patch.speaker = speaker;
  if (volume != null) patch.volume = volume;
  if (speed != null) patch.speed = speed;
  if (pitch != null) patch.pitch = pitch;
  ctx.store.setUserVoice(target.guild.id, target.userId, patch);
  const settings = ctx.store.getGuildSettings(target.guild.id);
  const userVoice = ctx.store.getUserVoice(target.guild.id, target.userId);
  await target.respond(
    "🎤 自分の声を設定しました",
    `自分の声を設定しました。\n${formatUserVoiceLines(settings, userVoice).join("\n")}`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doMyVoiceShow(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  const settings = ctx.store.getGuildSettings(target.guild.id);
  const userVoice = ctx.store.getUserVoice(target.guild.id, target.userId);
  await target.respond(
    "🎤 自分の声",
    formatUserVoiceLines(settings, userVoice).join("\n"),
    EMBED_COLOR_INFO,
  );
}

export async function doMyVoiceReset(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  ctx.store.resetUserVoice(target.guild.id, target.userId);
  await target.respond(
    "🎤 自分の声をリセットしました",
    "自分の声の設定をリセットしました。サーバー既定の声を使います。",
    EMBED_COLOR_SUCCESS,
  );
}

export async function doDictAdd(
  ctx: CommandContext,
  target: CommandTarget,
  word: string,
  reading: string,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  if (!word || !reading) {
    await target.respond(
      "⚠️ 単語と読みを指定してください",
      "単語と読みを指定してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const existed = ctx.store
    .listDict(target.guild.id)
    .some((entry) => entry.word === word);
  ctx.store.addDict(target.guild.id, word, reading);
  await target.respond(
    "📖 辞書",
    existed
      ? `辞書を更新しました: ${word} → ${reading}`
      : `辞書に登録しました: ${word} → ${reading}`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doDictRemove(
  ctx: CommandContext,
  target: CommandTarget,
  word: string,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  const removed = ctx.store.removeDict(target.guild.id, word);
  if (!removed) {
    await target.respond(
      "📖 辞書",
      `辞書に ${word} は登録されていません。`,
      EMBED_COLOR_ERROR,
    );
    return;
  }
  await target.respond(
    "📖 辞書",
    `辞書から削除しました: ${word}`,
    EMBED_COLOR_SUCCESS,
  );
}

export async function doDictList(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  const entries = ctx.store.listDict(target.guild.id);
  if (entries.length === 0) {
    await target.respond("📖 辞書", "辞書は空です。", EMBED_COLOR_INFO);
    return;
  }
  const lines = entries.map((entry) => `${entry.word} → ${entry.reading}`);
  await target.respond(
    "📖 辞書",
    truncateRunes(lines.join("\n"), 1900),
    EMBED_COLOR_INFO,
  );
}

export async function doToggle(
  ctx: CommandContext,
  target: CommandTarget,
  enabled: boolean,
): Promise<void> {
  if (!target.isAdmin) {
    await adminError(target);
    return;
  }
  ctx.store.setGuildSettings(target.guild.id, { enabled });
  await target.respond(
    enabled ? "🔊 読み上げをONにしました" : "🔇 読み上げをOFFにしました",
    enabled ? "読み上げをONにしました。" : "読み上げをOFFにしました。",
    EMBED_COLOR_SUCCESS,
  );
}

export async function doVoicevox(
  ctx: CommandContext,
  target: CommandTarget,
): Promise<void> {
  try {
    const version = await ctx.voicevox.getVersion();
    const speakers = await ctx.voicevox.listSpeakers();
    await target.respond(
      "✅ VOICEVOXに接続できました",
      `VOICEVOXに接続できました。\nバージョン: ${version}\n話者数: ${speakers.length}件\nURL: ${ctx.voicevox.url}`,
      EMBED_COLOR_SUCCESS,
    );
  } catch (error) {
    const message =
      error instanceof VoicevoxError
        ? error.message
        : "VOICEVOXへの接続に失敗しました。";
    await target.respond(
      "⚠️ VOICEVOXに接続できませんでした",
      message,
      EMBED_COLOR_ERROR,
    );
  }
}

export async function doPing(
  _ctx: CommandContext,
  target: CommandTarget,
  pingMs: number,
): Promise<void> {
  await target.respond(
    "🏓 Pong!",
    `応答速度: ${pingMs}ms`,
    EMBED_COLOR_SUCCESS,
  );
}

