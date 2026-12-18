// Test yardımcısı: zip (yerel dosya başlıkları) → [{name, text}]. Yalnız sıkıştırmasız (0) ve deflate (8).
export async function unzipEntries(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
  let i = 0;
  while (i + 30 <= b.length && dv.getUint32(i, true) === 0x04034b50) {
    const method = dv.getUint16(i + 8, true), size = dv.getUint32(i + 18, true), nlen = dv.getUint16(i + 26, true), xlen = dv.getUint16(i + 28, true);
    const name = new TextDecoder().decode(b.subarray(i + 30, i + 30 + nlen)), start = i + 30 + nlen + xlen, raw = b.subarray(start, start + size);
    let data = raw;
    if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    out.push({ name, text: new TextDecoder().decode(data) });
    i = start + size;
  }
  return out;
}
