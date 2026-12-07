import { readFile } from 'node:fs/promises';

const data = await readFile(new URL('./metro-koi-user-guide-bn-female.webm', import.meta.url));
function vint(at, id = false) {
  const first = data[at];
  let mask = 0x80, length = 1;
  while (length <= 8 && !(first & mask)) { mask >>= 1; length++; }
  let value = BigInt(id ? first : first & (mask - 1));
  for (let i = 1; i < length; i++) value = (value << 8n) | BigInt(data[at + i]);
  return { length, value, unknown: !id && value === (1n << BigInt(7 * length)) - 1n };
}
function element(at) {
  const id = vint(at, true), size = vint(at + id.length);
  const body = at + id.length + size.length;
  return { id: id.value, body, end: size.unknown ? data.length : body + Number(size.value), size: size.unknown ? null : Number(size.value) };
}
const segment = element(element(0).end);
let duration = null, tracks = [];
for (let p = segment.body; p < segment.end;) {
  const e = element(p);
  if (e.id === 0x1549a966n) {
    for (let q = e.body; q < e.end;) {
      const sub = element(q);
      if (sub.id === 0x4489n) duration = sub.size === 8 ? data.readDoubleBE(sub.body) : sub.size === 4 ? data.readFloatBE(sub.body) : null;
      q = sub.end;
    }
  }
  if (e.id === 0x1654ae6bn) {
    for (let q = e.body; q < e.end;) {
      const entry = element(q);
      if (entry.id === 0xaen) {
        for (let k = entry.body; k < entry.end;) {
          const sub = element(k);
          if (sub.id === 0x83n) tracks.push(Number(data[sub.body]));
          k = sub.end;
        }
      }
      q = entry.end;
    }
  }
  p = e.end;
}
console.log(JSON.stringify({ bytes: data.length, duration, trackTypes: tracks, hasVideo: tracks.includes(1), hasAudio: tracks.includes(2) }));
