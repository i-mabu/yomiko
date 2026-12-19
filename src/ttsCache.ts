import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  renameSync,
  readdirSync,
  statSync,
  unlinkSync,
  utimesSync,
} from "node:fs";
import { join } from "node:path";

// ==========================================
// 💾 TTS キャッシュ
// ==========================================
// 合成済み WAV のディスクキャッシュ。元の yomiage（パッチ0001）の仕様:
// キー = SHA-256("v1" + 本文 + 話者 + 音量 + 速度 + ピッチ)、
// ファイルは <cacheDir>/<sha256hex>.wav、LRU の基準は mtime。
export function formatVoiceFloat(value: number, fallback: number): string {
  if (!Number.isFinite(value)) return String(fallback);
  return String(value);
}

export function ttsCacheKey(
  text: string,
  speaker: number,
  volume: number,
  speed: number,
  pitch: number,
): string {
  const hash = createHash("sha256");
  hash.update("v1\0");
  hash.update(text);
  hash.update("\0");
  hash.update(String(speaker));
  hash.update("\0");
  hash.update(formatVoiceFloat(volume, 1));
  hash.update("\0");
  hash.update(formatVoiceFloat(speed, 1));
  hash.update("\0");
  hash.update(formatVoiceFloat(pitch, 0));
  return hash.digest("hex");
}

export interface TtsCacheOptions {
  ttlMs: number;
  maxBytes: number;
}

interface CacheFileInfo {
  path: string;
  mtimeMs: number;
  size: number;
}

export class TtsCache {
  private readonly cacheDir: string;
  private readonly ttlMs: number;
  private readonly maxBytes: number;
  // 🔊 合成の直列化キュー（低メモリ環境でのピーク抑制。元の synthMu 相当）。
  private mutex: Promise<void> = Promise.resolve();

  constructor(cacheDir: string, opts: TtsCacheOptions) {
    mkdirSync(cacheDir, { recursive: true });
    this.cacheDir = cacheDir;
    this.ttlMs = opts.ttlMs;
    this.maxBytes = opts.maxBytes;
  }

  getPath(key: string): string {
    return join(this.cacheDir, `${key}.wav`);
  }

  private isExpired(mtimeMs: number, nowMs: number): boolean {
    return this.ttlMs > 0 && nowMs - mtimeMs >= this.ttlMs;
  }

  // 📌 ヒットしたら mtime を現在時刻へ更新（LRU）してパスを返す。
  // 存在しない・空・期限切れなら null。
  get(key: string): string | null {
    const path = this.getPath(key);
    let stat;
    try {
      stat = statSync(path);
    } catch {
      return null;
    }
    if (stat.size <= 0) return null;
    const now = new Date();
    if (this.isExpired(stat.mtimeMs, now.getTime())) return null;
    try {
      utimesSync(path, now, now);
    } catch {
      // ⚠️ mtime を更新できなくてもヒット扱いのままにする
    }
    return path;
  }

  // 🧹 一時ファイルを正式ファイル名へ原子的に移し、GC する。
  put(key: string, tmpPath: string): void {
    const dest = this.getPath(key);
    renameSync(tmpPath, dest);
    this.gc(dest);
  }

  // 🧹 期限切れを削除し、容量超過なら mtime の古いものから削除する。
  // excludePath（保存直後のファイル）は容量計算に含めるが削除しない。
  gc(excludePath?: string): void {
    let names: string[];
    try {
      names = readdirSync(this.cacheDir).filter((name) =>
        name.endsWith(".wav"),
      );
    } catch {
      return;
    }
    const nowMs = Date.now();
    const survivors: CacheFileInfo[] = [];
    let total = 0;
    for (const name of names) {
      const path = join(this.cacheDir, name);
      let stat;
      try {
        stat = statSync(path);
      } catch {
        continue;
      }
      if (excludePath && path === excludePath) {
        total += stat.size;
        continue;
      }
      if (this.isExpired(stat.mtimeMs, nowMs)) {
        try {
          unlinkSync(path);
        } catch {
          // ⚠️ 消せなくても GC 全体は止めない
        }
        continue;
      }
      survivors.push({ path, mtimeMs: stat.mtimeMs, size: stat.size });
      total += stat.size;
    }
    if (this.maxBytes > 0 && total > this.maxBytes) {
      survivors.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const info of survivors) {
        if (total <= this.maxBytes) break;
        try {
          unlinkSync(info.path);
          total -= info.size;
        } catch {
          // ⚠️ 消せなくても続行する
        }
      }
    }
  }

  // 💾 キャッシュが無ければ synth(tmpPath) で合成して保存する。
  // 合成は全ギルド共通で直列化する。ロック取得後に再確認する
  // （待ち時間の間に他が同じキーを保存していることがある）。
  async ensure(
    key: string,
    synth: (tmpPath: string) => Promise<void>,
  ): Promise<string> {
    const hit = this.get(key);
    if (hit) return hit;
    const run = this.mutex.then(async () => {
      const hitAgain = this.get(key);
      if (hitAgain) return hitAgain;
      const tmpPath = join(this.cacheDir, `.tts-${randomUUID()}.wav.tmp`);
      try {
        await synth(tmpPath);
      } catch (error) {
        // ⚠️ 失敗した一時ファイルは残さない（.tmp は GC 対象外のため）。
        try {
          unlinkSync(tmpPath);
        } catch {
          // ⚠️ synth 側で消している場合もある
        }
        throw error;
      }
      if (!existsSync(tmpPath)) {
        throw new Error("TTS合成の結果ファイルが作成されませんでした。");
      }
      try {
        this.put(key, tmpPath);
      } catch (error) {
        try {
          unlinkSync(tmpPath);
        } catch {
          // ⚠️ 無視
        }
        throw error;
      }
      return this.getPath(key);
    });
    // ⚠️ 失敗した合成が後続のチェーンを壊さないよう、成否どちらでも
    // 次へ進める形で mutex をつなぎ直す。
    this.mutex = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
