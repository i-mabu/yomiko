// 🤖 ⌨️ コマンド共通部品（応答・Embed・対象の抽象化）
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


export interface CommandContext {
  store: YomikoStore;
  players: PlayerManager;
  voicevox: VoicevoxClient;
  config: YomikoConfig;
}

export const EMBED_COLOR_INFO = 0x5865f2;
export const EMBED_COLOR_SUCCESS = 0x57f287;
export const EMBED_COLOR_ERROR = 0xed4245;

const EMBED_FOOTER = "🔊 よみこ";
const ADMIN_ONLY_MESSAGE = "この操作はサーバー管理者のみ実行できます。";
export const NOT_CONNECTED_MESSAGE = "現在、このサーバーでは読み上げをしていません。";

// 💡 ⏳ 応答済み・defer 済みの interaction に reply() すると
// InteractionAlreadyReplied で失敗するため、状態に応じて振り分ける。
// 時間のかかるコマンド（join / speakers / voicevox）は呼び出し側で
// deferReply してから処理し、ここで editReply で確定させる。
export async function replyEmbed(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
  title: string,
  description: string,
  color: number = EMBED_COLOR_INFO,
  ephemeral = true,
  components?: ActionRowBuilder<ButtonBuilder>[],
): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(color)
    .setFooter({ text: EMBED_FOOTER })
    .setTimestamp(new Date());
  const rows = components ?? [];
  if (interaction.deferred) {
    await interaction.editReply({ embeds: [embed], components: rows });
  } else if (interaction.replied) {
    await interaction.followUp({
      embeds: [embed],
      ephemeral,
      components: rows,
    });
  } else {
    await interaction.reply({ embeds: [embed], ephemeral, components: rows });
  }
}

export async function sendPublicEmbed(
  channel: TextBasedChannel,
  title: string,
  description: string,
  color: number = EMBED_COLOR_INFO,
  components?: ActionRowBuilder<ButtonBuilder>[],
): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(color)
    .setFooter({ text: EMBED_FOOTER })
    .setTimestamp(new Date());
  // 💬 TextBasedChannel には send を持たないチャンネル
  // （PartialGroupDMChannel）が含まれるため、送れる場合のみ送る。
  if ("send" in channel) {
    await channel.send({ embeds: [embed], components: components ?? [] });
  }
}

export function actionRow(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("join_button")
      .setLabel("接続")
      .setEmoji("🎙️")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("leave_button")
      .setLabel("終了")
      .setEmoji("🛑")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("status_button")
      .setLabel("状態")
      .setEmoji("📊")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("queue_button")
      .setLabel("キュー")
      .setEmoji("📚")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("clear_button")
      .setLabel("全消去")
      .setEmoji("🧹")
      .setStyle(ButtonStyle.Danger),
  );
}

// 💾 メンション解決はキャッシュのみで行う。表示名が取れなければ
// normalize 側が「メンション」/「チャンネル」に読み替える。
export function normalizeResolvers(guild: Guild | null): NormalizeContext {
  return {
    resolveUser: (id) => guild?.members.cache.get(id)?.displayName ?? null,
    resolveChannel: (id) => guild?.channels.cache.get(id)?.name ?? null,
    resolveRole: (id) => guild?.roles.cache.get(id)?.name ?? null,
  };
}

export function getVoiceChannelId(
  member: GuildMember | null | undefined,
): string | null {
  return member?.voice.channelId ?? null;
}

// 🤖 ⌨️ スラッシュ・ボタン・`!` コマンドで共通の応答口。
// respond が呼び出し側の返信方法（ephemeral / 公開 Embed）の違いを隠す。
export interface CommandTarget {
  guild: Guild;
  userId: string;
  voiceChannelId: string | null;
  notifyChannelId: string;
  isAdmin: boolean;
  respond: (
    title: string,
    description: string,
    color?: number,
    components?: ActionRowBuilder<ButtonBuilder>[],
  ) => Promise<void>;
}

export function adminError(target: CommandTarget): Promise<void> {
  return target.respond(
    "🛡️ 権限がありません",
    ADMIN_ONLY_MESSAGE,
    EMBED_COLOR_ERROR,
  );
}

