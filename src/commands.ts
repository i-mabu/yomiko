// 🤖 ⌨️ コマンド処理（振り分け）
// 💡 実装は command-*.ts へ分割し、ここで従来の名前を再公開する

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
  getVoiceChannelId,
  replyEmbed,
  type CommandContext,
  type CommandTarget,
} from "./command-helpers.js";
import {
  doChannel,
  doClear,
  doHelp,
  doJoin,
  doLeave,
  doQueue,
  doSay,
  doSetPitch,
  doSetSpeaker,
  doSetSpeed,
  doSetVolume,
  doSkip,
  doStatus,
  doUser,
} from "./command-voice.js";
import {
  doDictAdd,
  doDictList,
  doDictRemove,
  doMyVoiceReset,
  doMyVoiceSet,
  doMyVoiceShow,
  doPause,
  doPing,
  doRemove,
  doResume,
  doSpeakers,
  doToggle,
  doVoicevox,
} from "./command-settings.js";
export {
  EMBED_COLOR_ERROR,
  EMBED_COLOR_INFO,
  EMBED_COLOR_SUCCESS,
  actionRow,
  getVoiceChannelId,
  normalizeResolvers,
  replyEmbed,
  sendPublicEmbed,
  type CommandContext,
  type CommandTarget,
} from "./command-helpers.js";
export {
  doChannel,
  doClear,
  doHelp,
  doJoin,
  doLeave,
  doQueue,
  doSay,
  doSetPitch,
  doSetSpeaker,
  doSetSpeed,
  doSetVolume,
  doSkip,
  doStatus,
  doUser,
} from "./command-voice.js";
export {
  doDictAdd,
  doDictList,
  doDictRemove,
  doMyVoiceReset,
  doMyVoiceSet,
  doMyVoiceShow,
  doPause,
  doPing,
  doRemove,
  doResume,
  doSpeakers,
  doToggle,
  doVoicevox,
} from "./command-settings.js";
export {
  yomikoCommands,
} from "./command-definitions.js";

function slashTarget(
  interaction: ChatInputCommandInteraction,
  guild: Guild,
): CommandTarget {
  return {
    guild,
    userId: interaction.user.id,
    voiceChannelId: getVoiceChannelId(interaction.member as GuildMember | null),
    notifyChannelId: interaction.channelId ?? "",
    isAdmin:
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ??
      false,
    respond: (title, description, color = EMBED_COLOR_INFO, components) =>
      replyEmbed(interaction, title, description, color, true, components),
  };
}

export async function handleChatInputCommand(
  interaction: ChatInputCommandInteraction,
  ctx: CommandContext,
): Promise<void> {
  const guild = interaction.guild;
  if (!interaction.guildId || !guild) {
    await replyEmbed(
      interaction,
      "⚠️ サーバー内で使用してください",
      "サーバー内で使用してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const target = slashTarget(interaction, guild);
  switch (interaction.commandName) {
    case "join":
      // 🌐 ⏳ VC 接続の Ready 待ちは Discord の応答期限（3秒）を超えうるため
      // 先に defer する。defer しないと接続できても応答だけ失敗する。
      await interaction.deferReply({ ephemeral: true });
      await doJoin(ctx, target);
      return;
    case "leave":
      await doLeave(ctx, target);
      return;
    case "say":
      await doSay(ctx, target, interaction.options.getString("text", true));
      return;
    case "speaker":
      await doSetSpeaker(
        ctx,
        target,
        interaction.options.getInteger("id", true),
      );
      return;
    case "status":
      await doStatus(ctx, target);
      return;
    case "queue":
      await doQueue(ctx, target);
      return;
    case "clear":
      await doClear(ctx, target);
      return;
    case "skip":
      await doSkip(ctx, target);
      return;
    case "volume":
      await doSetVolume(
        ctx,
        target,
        interaction.options.getNumber("value", true),
      );
      return;
    case "speed":
      await doSetSpeed(
        ctx,
        target,
        interaction.options.getNumber("value", true),
      );
      return;
    case "pitch":
      await doSetPitch(
        ctx,
        target,
        interaction.options.getNumber("value", true),
      );
      return;
    case "channel":
      await doChannel(
        ctx,
        target,
        interaction.options.getString("action", true),
        interaction.options.getChannel("channel", true).id,
      );
      return;
    case "user":
      await doUser(
        ctx,
        target,
        interaction.options.getString("action", true),
        interaction.options.getUser("user", true).id,
      );
      return;
    case "help":
      await doHelp(ctx, target);
      return;
    case "speakers":
      // 🔊 VOICEVOX の応答が遅いと応答期限を超えるため先に defer する。
      await interaction.deferReply({ ephemeral: true });
      await doSpeakers(ctx, target);
      return;
    case "pause":
      await doPause(ctx, target);
      return;
    case "resume":
      await doResume(ctx, target);
      return;
    case "remove":
      await doRemove(
        ctx,
        target,
        interaction.options.getInteger("index", true),
      );
      return;
    case "myvoice": {
      const sub = interaction.options.getSubcommand();
      if (sub === "set") {
        await doMyVoiceSet(ctx, target, {
          speaker: interaction.options.getInteger("speaker"),
          volume: interaction.options.getNumber("volume"),
          speed: interaction.options.getNumber("speed"),
          pitch: interaction.options.getNumber("pitch"),
        });
      } else if (sub === "show") {
        await doMyVoiceShow(ctx, target);
      } else if (sub === "reset") {
        await doMyVoiceReset(ctx, target);
      }
      return;
    }
    case "dict": {
      const sub = interaction.options.getSubcommand();
      if (sub === "add") {
        await doDictAdd(
          ctx,
          target,
          interaction.options.getString("word", true),
          interaction.options.getString("reading", true),
        );
      } else if (sub === "remove") {
        await doDictRemove(
          ctx,
          target,
          interaction.options.getString("word", true),
        );
      } else if (sub === "list") {
        await doDictList(ctx, target);
      }
      return;
    }
    case "toggle": {
      const sub = interaction.options.getSubcommand();
      if (sub === "on") await doToggle(ctx, target, true);
      else if (sub === "off") await doToggle(ctx, target, false);
      return;
    }
    case "voicevox":
      // 🔊 speakers と同じ理由で先に defer する。
      await interaction.deferReply({ ephemeral: true });
      await doVoicevox(ctx, target);
      return;
    case "ping":
      await doPing(ctx, target, interaction.client.ws.ping);
      return;
    default:
      await replyEmbed(
        interaction,
        "⚠️ 不明なコマンドです",
        "不明なコマンドです。",
        EMBED_COLOR_ERROR,
      );
      return;
  }
}

function buttonTarget(
  interaction: ButtonInteraction,
  guild: Guild,
): CommandTarget {
  return {
    guild,
    userId: interaction.user.id,
    voiceChannelId: getVoiceChannelId(interaction.member as GuildMember | null),
    notifyChannelId: interaction.channelId ?? "",
    isAdmin:
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ??
      false,
    respond: (title, description, color = EMBED_COLOR_INFO, components) =>
      replyEmbed(interaction, title, description, color, true, components),
  };
}

export async function handleButton(
  interaction: ButtonInteraction,
  ctx: CommandContext,
): Promise<void> {
  const guild = interaction.guild;
  if (!interaction.guildId || !guild) {
    await replyEmbed(
      interaction,
      "⚠️ サーバー内で使用してください",
      "サーバー内で使用してください。",
      EMBED_COLOR_ERROR,
    );
    return;
  }
  const target = buttonTarget(interaction, guild);
  switch (interaction.customId) {
    case "join_button":
      // 🤖 ⏳ スラッシュ版 join と同じ理由で先に defer する。
      await interaction.deferReply({ ephemeral: true });
      await doJoin(ctx, target);
      return;
    case "leave_button":
      await doLeave(ctx, target);
      return;
    case "status_button":
      await doStatus(ctx, target);
      return;
    case "queue_button":
      await doQueue(ctx, target);
      return;
    case "clear_button":
      // 🔐 元の Go 版では権限チェックが無かった不具合。doClear 側の
      // 管理者チェックがそのまま効く。
      await doClear(ctx, target);
      return;
    default:
      await replyEmbed(
        interaction,
        "⚠️ 不明なボタンです",
        "不明なボタンです。",
        EMBED_COLOR_ERROR,
      );
      return;
  }
}
