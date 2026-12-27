// A family's photo of a paper, without what the camera wrote in it: a phone's JPEG says
// where it was taken. The browser re-draws photos before sending (public/_kp/f/portal.js),
// which drops that; this does it on the server too, for a browser that couldn't. The
// picture itself isn't touched. Which way up it goes is kept, as it's part of that data.
// PNG and WebP lose theirs too. Null: a picture that can't be read, so can't be cleaned.

const tag = (b, i, s) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));

// The EXIF orientation (1 to 8) in an APP1 segment's data, or 1.
function orientation(d) {
  if (!tag(d, 0, 'Exif\0\0')) return 1;
  const t = d.subarray(6);
  const little = t[0] === 0x49;
  const u16 = (i) => (little ? t[i] | (t[i + 1] << 8) : (t[i] << 8) | t[i + 1]);
  const u32 = (i) => (little ? u16(i) + u16(i + 2) * 65536 : u16(i) * 65536 + u16(i + 2));
  if (t.length < 14) return 1;
  const at = u32(4);
  if (at + 2 > t.length) return 1;
  const n = u16(at);
  for (let i = 0; i < n; i++) {
    const e = at + 2 + i * 12;
    if (e + 12 > t.length) return 1;
    if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
  }
  return 1;
}

// An APP1 holding the orientation and nothing else.
const upright = (o) => Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);

const join = (all) => {
  const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0));
  let at = 0;
  for (const x of all) { out.set(x, at); at += x.length; }
  return out;
};

function png(b) {
  const parts = [b.subarray(0, 8)];
  for (let i = 8; i < b.length;) {
    if (i + 12 > b.length) return null;
    const end = i + 12 + new DataView(b.buffer, b.byteOffset + i, 4).getUint32(0);
    if (end > b.length) return null;
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt'].some((t) => tag(b, i + 4, t))) parts.push(b.subarray(i, end));
    if (tag(b, i + 4, 'IEND')) break;
    i = end;
  }
  return join(parts);
}

function webp(b) {
  const parts = [];
  for (let i = 12; i < b.length;) {
    if (i + 8 > b.length) return null;
    const n = new DataView(b.buffer, b.byteOffset + i + 4, 4).getUint32(0, true);
    const end = i + 8 + n + (n % 2);
    if (i + 8 + n > b.length) return null;
    let chunk = b.subarray(i, end);
    // The header's flags say what follows: no EXIF, no XMP.
    if (tag(b, i, 'VP8X')) { chunk = chunk.slice(); chunk[8] &= ~0x0c; }
    if (!tag(b, i, 'EXIF') && !tag(b, i, 'XMP ')) parts.push(chunk);
    i = end;
  }
  const out = join([b.slice(0, 12), ...parts]);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function dropCameraData(b, type) {
  if (type === 'image/png') return png(b);
  if (type === 'image/webp') return webp(b);
  return type === 'image/jpeg' ? jpeg(b) : b;
}

function jpeg(b) {
  const parts = [];
  let turn = 1;
  let i = 2;
  for (;;) {
    while (b[i] === 0xff && b[i + 1] === 0xff) i++;
    if (i + 1 >= b.length || b[i] !== 0xff) return null;
    const m = b[i + 1];
    // The end of the picture: some phones add a second one after it, with its own data.
    if (m === 0xd9) { parts.push(b.subarray(i, i + 2)); break; }
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (!(end >= i + 4 && end <= b.length)) return null;
    const data = b.subarray(i + 4, end);
    if (m === 0xe1) turn = turn === 1 ? orientation(data) : turn;
    // APP1 (EXIF, XMP), APP13 (captions and place names) and the index of a second picture go.
    if (m !== 0xe1 && m !== 0xed && !(m === 0xe2 && tag(data, 0, 'MPF\0'))) parts.push(b.subarray(i, end));
    i = end;
    if (m !== 0xda) continue;
    // The picture's own data, up to the next marker.
    const from = i;
    while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0 && b[i + 1] !== 0xff && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
    // Cut short, with no end marker: what there is of the picture still shows.
    if (i + 1 >= b.length) { parts.push(b.subarray(from)); break; }
    parts.push(b.subarray(from, i));
  }
  return join([Uint8Array.of(0xff, 0xd8), ...(turn > 1 ? [upright(turn)] : []), ...parts]);
}
