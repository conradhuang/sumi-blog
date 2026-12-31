/**
 * Self-contained QR Code Model 2 (Byte mode, ECC Level M, Versions 1..10) encoder.
 * Shared pure-JS module importable in both Browser ESM and Node unit tests.
 */

const QR_VER_TABLE = [
  null,
  { size: 21, totalCodewords: 26, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
  { size: 25, totalCodewords: 44, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
  { size: 29, totalCodewords: 70, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
  { size: 33, totalCodewords: 100, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
  { size: 37, totalCodewords: 134, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
  { size: 41, totalCodewords: 172, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] },
  { size: 45, totalCodewords: 196, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38] },
  { size: 49, totalCodewords: 242, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42] },
  { size: 53, totalCodewords: 292, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46] },
  { size: 57, totalCodewords: 346, ecPerBlock: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGenerator(ecLen);
  const rem = new Array(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < ecLen; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

export function encodeQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text || '')));
  let ver = 1;
  while (ver <= 10) {
    const spec = QR_VER_TABLE[ver];
    const dataCap = spec.blocks.reduce((sum, [cnt, dc]) => sum + cnt * dc, 0);
    const overheadBits = 4 + (ver < 10 ? 8 : 16);
    if (bytes.length * 8 + overheadBits <= dataCap * 8) break;
    ver++;
  }
  if (ver > 10) ver = 10;
  const spec = QR_VER_TABLE[ver];
  const dataCap = spec.blocks.reduce((sum, [cnt, dc]) => sum + cnt * dc, 0);

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, ver < 10 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataCodewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCodewords.push(b);
  }

  const dBlocks = [];
  const eBlocks = [];
  let off = 0;
  for (const [cnt, dc] of spec.blocks) {
    for (let k = 0; k < cnt; k++) {
      const slice = dataCodewords.slice(off, off + dc);
      off += dc;
      dBlocks.push(slice);
      eBlocks.push(rsRemainder(slice, spec.ecPerBlock));
    }
  }
  const finalBytes = [];
  const maxDataLen = Math.max(...dBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dBlocks) if (i < blk.length) finalBytes.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of eBlocks) finalBytes.push(blk[i]);
  }

  const n = spec.size;
  const mat = Array.from({ length: n }, () => new Array(n).fill(null));
  const reserved = Array.from({ length: n }, () => new Array(n).fill(false));
  const setFn = (r, c, val) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      mat[r][c] = val ? 1 : 0;
      reserved[r][c] = true;
    }
  };

  const placeFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inside &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(tr + dr, tc + dc, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  setFn(4 * ver + 9, 8, true);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }
  if (ver >= 7) {
    let vBits = ver << 12;
    for (let i = 5; i >= 0; i--) {
      if (vBits & (1 << (i + 12))) vBits ^= 0x1f25 << i;
    }
    const verInfo = (ver << 12) | vBits;
    for (let i = 0; i < 18; i++) {
      const bit = (verInfo >> i) & 1;
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      setFn(r, c, bit);
      setFn(c, r, bit);
    }
  }

  const maskId = 0;
  let bitIdx = 0;
  const totalBits = finalBytes.length * 8;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    const upward = ((n - 1 - col) >> 1) % 2 === 0;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        mat[r][c] = bit;
      }
    }
  }

  const formatData = (0b00 << 3) | maskId;
  let fRem = formatData << 10;
  for (let i = 4; i >= 0; i--) {
    if (fRem & (1 << (i + 10))) fRem ^= 0x537 << i;
  }
  const formatBits = ((formatData << 10) | fRem) ^ 0x5412;
  const fCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fCoords2 = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> (14 - i)) & 1;
    mat[fCoords1[i][0]][fCoords1[i][1]] = bit;
    mat[fCoords2[i][0]][fCoords2[i][1]] = bit;
  }

  return mat;
}
