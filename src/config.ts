import { join } from "node:path";

// ==========================================
// ⚙️ 環境変数の読み込み
// ==========================================
// yomiko が使う環境変数を読み取り、検証と正規化を済ませた形で返す。
// 秘密情報（DISCORD_TOKEN の実値など）はここに書かない。
export interface YomikoConfig {
  token: string;
  applicationId: string | null;
  voicevoxUrl: string;
  defaultSpeaker: number;
  dataDir: string;
  cacheDir: string;
  cacheTtlMs: number;
  cacheMaxBytes: number;
  maxAudioBytes: number;
  guildId: string | null;
  autoLeaveDelayMs: number;
}

export const DEFAULT_VOICEVOX_URL = "http://localhost:50021";
export const DEFAULT_SPEAKER = 3;
export const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 168h
export const DEFAULT_CACHE_MAX_BYTES = 268435456; // 256MiB
export const DEFAULT_MAX_AUDIO_BYTES = 33554432; // 32MiB
export const DEFAULT_AUTO_LEAVE_DELAY_MS = 60_000;

const DURATION_UNITS: Record<string, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

// 🔢 期間文字列をミリ秒へ変換する。
// 受け付ける形式: "168h" / "30m" / "7d" / "90s" / "1000"（数値のみはミリ秒）。
// 解釈できない値と負の値は fallbackMs を返す。
export function parseDurationMs(
  value: string | undefined,
  fallbackMs: number,
): number {
  if (!value) return fallbackMs;
  const text = value.trim();
  if (/^\d+$/.test(text)) {
    const ms = Number(text);
    return Number.isFinite(ms) && ms >= 0 ? ms : fallbackMs;
  }
  const matched = /^(\d+(?:\.\d+)?)\s*([smhd])$/.exec(text);
  if (!matched) return fallbackMs;
  const ms = Number(matched[1]) * (DURATION_UNITS[matched[2] as string] ?? 0);
  return Number.isFinite(ms) && ms >= 0 ? ms : fallbackMs;
}

// 🔢 バイト数などの非負整数を読む。不正な値は fallback を返す。
// 空白のみの文字列は Number("") === 0 になってしまうため、未設定として扱う
// （0 になると音声上限が全件失敗・キャッシュ上限が無制限に化ける）。
function parseNonNegativeInt(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) return fallback;
  const text = value.trim();
  if (!text) return fallback;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

export function loadConfig(): YomikoConfig {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "DISCORD_TOKEN is required. Copy .env.example to .env and set it.",
    );
  }

  let defaultSpeaker = DEFAULT_SPEAKER;
  const speakerText = process.env.VOICEVOX_SPEAKER?.trim();
  if (speakerText) {
    const parsed = Number(speakerText);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new Error(
        `VOICEVOX_SPEAKER is invalid: ${speakerText} (must be an integer >= 1)`,
      );
    }
    defaultSpeaker = parsed;
  }

  const dataDir = process.env.DATA_DIR?.trim() || "./data";

  const voicevoxUrl = (
    process.env.VOICEVOX_URL?.trim() || DEFAULT_VOICEVOX_URL
  ).replace(/\/+$/, "");
  // ⚙️ スキーム漏れのような設定ミスは、再生のたびに「接続できません」に
  // なるより、起動時に分かりやすく落とす方が直しやすい。
  let url: URL;
  try {
    url = new URL(voicevoxUrl);
  } catch {
    throw new Error(
      `VOICEVOX_URL is invalid: ${voicevoxUrl} (must be a URL like http://localhost:50021)`,
    );
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(
      `VOICEVOX_URL is invalid: ${voicevoxUrl} (must start with http:// or https://)`,
    );
  }

  return {
    token,
    applicationId: process.env.DISCORD_APPLICATION_ID?.trim() || null,
    voicevoxUrl,
    defaultSpeaker,
    dataDir,
    cacheDir:
      process.env.YOMIKO_CACHE_DIR?.trim() || join(dataDir, "cache", "tts"),
    cacheTtlMs: parseDurationMs(
      process.env.YOMIKO_CACHE_TTL,
      DEFAULT_CACHE_TTL_MS,
    ),
    cacheMaxBytes: parseNonNegativeInt(
      process.env.YOMIKO_CACHE_MAX_BYTES,
      DEFAULT_CACHE_MAX_BYTES,
    ),
    maxAudioBytes: parseNonNegativeInt(
      process.env.YOMIKO_MAX_AUDIO_BYTES,
      DEFAULT_MAX_AUDIO_BYTES,
    ),
    guildId: process.env.DISCORD_GUILD_ID?.trim() || null,
    autoLeaveDelayMs: parseNonNegativeInt(
      process.env.YOMIKO_AUTO_LEAVE_DELAY_MS,
      DEFAULT_AUTO_LEAVE_DELAY_MS,
    ),
  };
}
