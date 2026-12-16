// A whole package version as one zip (stored, no compression), for a person to download from
// the dashboard. buildZip is pure; zipSource reads each file from storage first.
import type { Env } from "../../platform/env";
import { fetchKey } from "./library.service";
import type { LoadedSource } from "./sources.types";

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function localHeader(name: Uint8Array, data: Uint8Array, crc: number): Uint8Array {
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  local.setUint16(6, 0x0800, true); // names are UTF-8
  local.setUint32(14, crc, true);
  local.setUint32(18, data.length, true);
  local.setUint32(22, data.length, true);
  local.setUint16(26, name.length, true);
  return new Uint8Array(local.buffer);
}

function centralHeader(name: Uint8Array, data: Uint8Array, crc: number, offset: number): Uint8Array {
  const cd = new DataView(new ArrayBuffer(46));
  cd.setUint32(0, 0x02014b50, true);
  cd.setUint16(4, 20, true);
  cd.setUint16(6, 20, true);
  cd.setUint16(8, 0x0800, true);
  cd.setUint32(16, crc, true);
  cd.setUint32(20, data.length, true);
  cd.setUint32(24, data.length, true);
  cd.setUint16(28, name.length, true);
  cd.setUint32(42, offset, true);
  return new Uint8Array(cd.buffer);
}

/** A stored zip of these entries, in order. */
export function buildZip(entries: { path: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const { path, data } of entries) {
    const name = enc.encode(path);
    const crc = crc32(data);
    parts.push(localHeader(name, data, crc), name, data);
    central.push(centralHeader(name, data, crc, offset), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length / 2, true);
  end.setUint16(10, central.length / 2, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let at = 0;
  for (const p of [...parts, ...central, new Uint8Array(end.buffer)]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The whole version as one zip. Files with no stored bytes (unlinked media, missing objects) are left out. */
export async function zipSource(env: Env, loaded: LoadedSource): Promise<Uint8Array> {
  const entries: { path: string; data: Uint8Array }[] = [];
  for (const f of loaded.files) {
    if (!f.key) continue;
    const obj = await fetchKey(env, f.key).catch(() => null);
    if (!obj) continue;
    entries.push({ path: f.path, data: new Uint8Array(await obj.bytes()) });
  }
  return buildZip(entries);
}
