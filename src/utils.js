// Utility helpers for 日迹 (Riji) diary Worker

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function errorJson(message, status = 400, code = "BAD_REQUEST") {
  return json({ error: message, code }, status);
}

export function generateId() {
  // Time-sortable prefix + random suffix for clean chronological ordering
  const ts = Date.now().toString(36).padStart(9, "0");
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${ts}_${rand}`;
}

export async function md5Hex(arrayBuffer) {
  const hashBuf = await crypto.subtle.digest("MD5", arrayBuffer);
  return Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function detectImageFormat(buffer, declaredMime = "") {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: "image/gif", ext: "gif" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { mime: "image/bmp", ext: "bmp" };
  }

  // ISO BMFF (AVIF / HEIC / HEIF): ....ftyp<brand>
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis") {
      return { mime: "image/avif", ext: "avif" };
    }
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return { mime: "image/heic", ext: "heic" };
    }
  }

  // TIFF: II*\0 or MM\0*
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return { mime: "image/tiff", ext: "tiff" };
  }

  // Fallback for valid safe raster MIME if declared explicitly (reject SVG for security)
  const lower = (declaredMime || "").toLowerCase().split(";")[0].trim();
  const safeMap = {
    "image/jxl": { mime: "image/jxl", ext: "jxl" },
    "image/x-icon": { mime: "image/x-icon", ext: "ico" },
  };
  if (safeMap[lower]) return safeMap[lower];

  return null;
}

export function extractTags(content) {
  if (!content) return [];
  // Strip fenced code blocks and inline code so code tokens aren't treated as tags
  const cleaned = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ");

  const tagSet = new Set();
  // Match #tag preceded by start-of-line, whitespace, or CJK/common punctuation; allow CJK, letters, numbers, _, -, /
  const regex = /(?:^|[\s(（【「『。，！？；：、…])#([\p{L}\p{N}_][\p{L}\p{N}_/-]{0,39})/gu;
  let match;
  while ((match = regex.exec(cleaned)) !== null) {
    const raw = match[1].replace(/^\/+|\/+$/g, "");
    if (raw && !/^\d+$/.test(raw)) {
      tagSet.add(raw);
    }
  }
  return Array.from(tagSet);
}

export function getOffsetMinutes(env) {
  const n = Number(env?.TIMEZONE_OFFSET_MINUTES ?? 480);
  return Number.isFinite(n) ? n : 480;
}

export function formatLocalDate(date = new Date(), offsetMinutes = 480) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidDateStr(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function addDays(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function getWeekRange(dateStr) {
  // ISO week: Monday to Sunday
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay() || 7; // 1 (Mon) .. 7 (Sun)
  const mon = new Date(Date.UTC(y, m - 1, d - (day - 1)));
  const sun = new Date(Date.UTC(y, m - 1, d + (7 - day)));

  // ISO week number
  const thursday = new Date(Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + 3));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((thursday - yearStart) / 86_400_000 + 1) / 7);
  const periodKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;

  const fmt = (x) =>
    `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
  return { startDate: fmt(mon), endDate: fmt(sun), periodKey };
}

export function getMonthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
    periodKey: `${y}-${mm}`,
  };
}

export function sanitizeFtsQuery(raw) {
  if (!raw) return "";
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*^(){}[\]:-]/g, ""))
    .filter(Boolean);
  if (!tokens.length) return "";
  return tokens.map((t) => `"${t}"`).join(" AND ");
}
