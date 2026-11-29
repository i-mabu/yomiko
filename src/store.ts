import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

// ==========================================
// 💾 設定の永続化
// ==========================================
// yomiko の設定ストア。Node 標準 SQLite（node:sqlite）を使う。
// テーブル構成と値の意味は従来版と互換（data/yomiko.db をそのまま開ける）。
export interface GuildSettings {
  guildId: string;
  speaker: number;
  volume: number;
  speed: number;
  pitch: number;
  enabled: boolean;
}

export interface UserVoice {
  guildId: string;
  userId: string;
  speaker: number | null;
  volume: number | null;
  speed: number | null;
  pitch: number | null;
}

export interface DictEntry {
  guildId: string;
  word: string;
  reading: string;
}

export type ChannelMode = "allow" | "block";

export const DEFAULT_VOLUME = 1.0;
export const DEFAULT_SPEED = 1.0;
export const DEFAULT_PITCH = 0;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id TEXT PRIMARY KEY,
    speaker INTEGER NOT NULL,
    volume REAL NOT NULL,
    speed REAL NOT NULL,
    pitch REAL NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS guild_channels (
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, channel_id)
  );
  CREATE TABLE IF NOT EXISTS guild_users (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    blocked INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS user_voices (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    speaker INTEGER,
    volume REAL,
    speed REAL,
    pitch REAL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS dict (
    guild_id TEXT NOT NULL,
    word TEXT NOT NULL,
    reading TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, word)
  );
`;

export class YomikoStore {
  private readonly db: DatabaseSync;
  private readonly defaultSpeaker: number;
  private closed = false;
  // 💾 prepare 済みステートメントのキャッシュ。メッセージごとの除外判定で
  // 同じ SQL を繰り返しパースしないためのもの。
  private readonly statementCache = new Map<string, StatementSync>();

  constructor(dataDir: string, defaultSpeaker: number) {
    mkdirSync(dataDir, { recursive: true });
    this.defaultSpeaker = defaultSpeaker;
    this.db = new DatabaseSync(join(dataDir, "yomiko.db"));
    this.db.exec(SCHEMA);
  }

  private stmt(sql: string): StatementSync {
    let statement = this.statementCache.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      this.statementCache.set(sql, statement);
    }
    return statement;
  }

  private now(): string {
    return new Date().toISOString();
  }

  // ------------------------------------------
  // ⚙️ サーバー別設定
  // ------------------------------------------
  getGuildSettings(guildId: string): GuildSettings {
    const row = this.stmt(
      "SELECT speaker, volume, speed, pitch, enabled FROM guild_settings WHERE guild_id = ?",
    ).get(guildId) as
      | {
          speaker: number;
          volume: number;
          speed: number;
          pitch: number;
          enabled: number;
        }
      | undefined;
    if (!row) {
      return {
        guildId,
        speaker: this.defaultSpeaker,
        volume: DEFAULT_VOLUME,
        speed: DEFAULT_SPEED,
        pitch: DEFAULT_PITCH,
        enabled: true,
      };
    }
    return {
      guildId,
      speaker: row.speaker,
      volume: row.volume,
      speed: row.speed,
      pitch: row.pitch,
      enabled: row.enabled !== 0,
    };
  }

  setGuildSettings(
    guildId: string,
    patch: Partial<Omit<GuildSettings, "guildId">>,
  ): GuildSettings {
    const next: GuildSettings = {
      ...this.getGuildSettings(guildId),
      ...patch,
      guildId,
    };
    this.stmt(
      `INSERT INTO guild_settings (guild_id, speaker, volume, speed, pitch, enabled, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(guild_id) DO UPDATE SET
           speaker = excluded.speaker, volume = excluded.volume,
           speed = excluded.speed, pitch = excluded.pitch,
           enabled = excluded.enabled, updated_at = excluded.updated_at`,
    ).run(
      guildId,
      next.speaker,
      next.volume,
      next.speed,
      next.pitch,
      next.enabled ? 1 : 0,
      this.now(),
    );
    return next;
  }

  // ------------------------------------------
  // 📢 チャンネルの読み上げ対象設定
  // ------------------------------------------
  getChannelMode(guildId: string, channelId: string): ChannelMode | null {
    const row = this.stmt(
      "SELECT mode FROM guild_channels WHERE guild_id = ? AND channel_id = ?",
    ).get(guildId, channelId) as { mode: ChannelMode } | undefined;
    return row?.mode ?? null;
  }

  setChannelMode(guildId: string, channelId: string, mode: ChannelMode): void {
    this.stmt(
      `INSERT INTO guild_channels (guild_id, channel_id, mode, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(guild_id, channel_id) DO UPDATE SET mode = excluded.mode, updated_at = excluded.updated_at`,
    ).run(guildId, channelId, mode, this.now());
  }

  removeChannel(guildId: string, channelId: string): void {
    this.stmt(
      "DELETE FROM guild_channels WHERE guild_id = ? AND channel_id = ?",
    ).run(guildId, channelId);
  }

  listChannels(
    guildId: string,
  ): Array<{ channelId: string; mode: ChannelMode }> {
    const rows = this.stmt(
      "SELECT channel_id AS channelId, mode FROM guild_channels WHERE guild_id = ? ORDER BY mode, channel_id",
    ).all(guildId) as Array<{ channelId: string; mode: ChannelMode }>;
    // 📌 node:sqlite の行オブジェクトはプロトタイプが特殊なため、
    // プレーンなオブジェクトへ詰め替えて返す。
    return rows.map((row) => ({ channelId: row.channelId, mode: row.mode }));
  }

  // ------------------------------------------
  // 🚫 ユーザーの除外設定
  // ------------------------------------------
  isUserBlocked(guildId: string, userId: string): boolean {
    const row = this.stmt(
      "SELECT blocked FROM guild_users WHERE guild_id = ? AND user_id = ?",
    ).get(guildId, userId) as { blocked: number } | undefined;
    return row?.blocked === 1;
  }

  setUserBlocked(guildId: string, userId: string, blocked: boolean): void {
    if (!blocked) {
      this.stmt(
        "DELETE FROM guild_users WHERE guild_id = ? AND user_id = ?",
      ).run(guildId, userId);
      return;
    }
    this.stmt(
      `INSERT INTO guild_users (guild_id, user_id, blocked, updated_at) VALUES (?, ?, 1, ?)
         ON CONFLICT(guild_id, user_id) DO UPDATE SET blocked = 1, updated_at = excluded.updated_at`,
    ).run(guildId, userId, this.now());
  }

  // 🚫 除外判定の優先順: ①禁止ユーザー → ②禁止チャンネル →
  // ③許可チャンネルが1件以上あり、当該チャンネルが未登録なら除外。
  // 当該チャンネルが allow 登録されていれば③より先に許可される。
  isExcluded(guildId: string, channelId: string, userId: string): boolean {
    if (this.isUserBlocked(guildId, userId)) return true;
    const mode = this.getChannelMode(guildId, channelId);
    if (mode === "block") return true;
    if (mode === "allow") return false;
    const anyAllow = this.stmt(
      "SELECT 1 FROM guild_channels WHERE guild_id = ? AND mode = 'allow' LIMIT 1",
    ).all(guildId);
    return anyAllow.length > 0;
  }

  // ------------------------------------------
  // 🎤 ユーザー別の声設定
  // ------------------------------------------
  getUserVoice(guildId: string, userId: string): UserVoice {
    const row = this.stmt(
      "SELECT speaker, volume, speed, pitch FROM user_voices WHERE guild_id = ? AND user_id = ?",
    ).get(guildId, userId) as
      | {
          speaker: number | null;
          volume: number | null;
          speed: number | null;
          pitch: number | null;
        }
      | undefined;
    return {
      guildId,
      userId,
      speaker: row?.speaker ?? null,
      volume: row?.volume ?? null,
      speed: row?.speed ?? null,
      pitch: row?.pitch ?? null,
    };
  }

  setUserVoice(
    guildId: string,
    userId: string,
    patch: Partial<Omit<UserVoice, "guildId" | "userId">>,
  ): UserVoice {
    const next: UserVoice = {
      ...this.getUserVoice(guildId, userId),
      ...patch,
      guildId,
      userId,
    };
    this.stmt(
      `INSERT INTO user_voices (guild_id, user_id, speaker, volume, speed, pitch, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(guild_id, user_id) DO UPDATE SET
           speaker = excluded.speaker, volume = excluded.volume,
           speed = excluded.speed, pitch = excluded.pitch, updated_at = excluded.updated_at`,
    ).run(
      guildId,
      userId,
      next.speaker,
      next.volume,
      next.speed,
      next.pitch,
      this.now(),
    );
    return next;
  }

  resetUserVoice(guildId: string, userId: string): void {
    this.stmt("DELETE FROM user_voices WHERE guild_id = ? AND user_id = ?").run(
      guildId,
      userId,
    );
  }

  // ------------------------------------------
  // 📖 読み替え辞書
  // ------------------------------------------
  addDict(guildId: string, word: string, reading: string): void {
    this.stmt(
      `INSERT INTO dict (guild_id, word, reading, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(guild_id, word) DO UPDATE SET reading = excluded.reading, updated_at = excluded.updated_at`,
    ).run(guildId, word, reading, this.now());
  }

  removeDict(guildId: string, word: string): boolean {
    const result = this.stmt(
      "DELETE FROM dict WHERE guild_id = ? AND word = ?",
    ).run(guildId, word);
    return result.changes > 0;
  }

  listDict(guildId: string): DictEntry[] {
    const rows = this.stmt(
      "SELECT guild_id AS guildId, word, reading FROM dict WHERE guild_id = ? ORDER BY word",
    ).all(guildId) as unknown as DictEntry[];
    // 📌 listChannels と同じ理由でプレーンなオブジェクトへ詰め替える。
    return rows.map((row) => ({
      guildId: row.guildId,
      word: row.word,
      reading: row.reading,
    }));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.statementCache.clear();
    this.db.close();
  }
}
