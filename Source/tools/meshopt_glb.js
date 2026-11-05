#!/usr/bin/env node
/*
 * EXT_meshopt_compression pass for INKBOLT GLBs (brief 3.4, optional step).
 *   node meshopt_glb.js in.glb out.glb
 * Run after quantize_glb.py. Every vertex, index and animation bufferView is
 * encoded with the meshoptimizer encoder (vendor/meshopt_encoder.js, MIT);
 * the runtime decodes with vendor/meshopt_decoder.js through the r128
 * GLTFLoader's setMeshoptDecoder. Images stay raw. Prints the saving; the
 * caller keeps the compressed file only when it saves at least 30%.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const MeshoptEncoder = require(path.join(__dirname, '../../vendor/meshopt_encoder.js'));

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGlb(buf) {
  const len = buf.readUInt32LE(8);
  let off = 12, json = null, bin = null;
  while (off < len) {
    const clen = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + clen);
    if (type === 0x4E4F534A) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004E4942) bin = chunk;
    off += 8 + clen;
  }
  return { json, bin };
}

function writeGlb(json, bin) {
  let j = Buffer.from(JSON.stringify(json), 'utf8');
  if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  let b = bin;
  if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(b.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([head, jh, j, bh, b]);
}

async function main(src, dst) {
  await MeshoptEncoder.ready;
  const input = fs.readFileSync(src);
  const { json, bin } = readGlb(input);
  // element stride per bufferView, from the accessors that use it
  const info = {};
  json.accessors.forEach((a) => {
    if (a.bufferView === undefined) return;
    const el = COMP[a.componentType] * NCOMP[a.type];
    const bv = json.bufferViews[a.bufferView];
    const stride = bv.byteStride || el;
    info[a.bufferView] = { stride, index: bv.target === 34963, el };
  });
  const images = new Set((json.images || []).map((im) => im.bufferView).filter((v) => v !== undefined));
  const parts = [];
  let off = 0;
  function push(data) {
    const pad = (4 - (off % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
    const start = off;
    parts.push(Buffer.from(data));
    off += data.length;
    return start;
  }
  let raw = 0, packed = 0;
  json.bufferViews.forEach((bv, i) => {
    const data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const inf = info[i];
    if (images.has(i) || !inf || inf.stride % 4 && !inf.index || inf.stride > 256) {
      bv.byteOffset = push(data);
      bv.buffer = 0;
      return;
    }
    let mode = 'ATTRIBUTES', count = bv.byteLength / inf.stride, size = inf.stride;
    if (inf.index) {
      mode = 'TRIANGLES';
      size = inf.el;
      count = bv.byteLength / size;
      if (count % 3) mode = 'INDICES';
    }
    const enc = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(data), count, size, mode);
    raw += data.length; packed += enc.length;
    const o = push(enc);
    bv.buffer = 1;               // fallback buffer (no data)
    bv.byteOffset = 0;
    bv.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: o, byteLength: enc.length, byteStride: size, mode, count } };
    if (inf.index) delete bv.byteStride;
    else bv.byteStride = size;
  });
  const out = Buffer.concat(parts);
  json.buffers = [{ byteLength: out.length },
    { byteLength: json.bufferViews.reduce((m, bv) => Math.max(m, bv.byteLength), 0) * 1, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  // fallback buffer length must cover every view placed in it at offset 0
  json.buffers[1].byteLength = Math.max(...json.bufferViews.filter((bv) => bv.buffer === 1).map((bv) => bv.byteLength), 4);
  for (const k of ['extensionsUsed', 'extensionsRequired']) {
    json[k] = json[k] || [];
    if (json[k].indexOf('EXT_meshopt_compression') < 0) json[k].push('EXT_meshopt_compression');
  }
  const glb = writeGlb(json, out);
  fs.writeFileSync(dst, glb);
  const saved = 1 - glb.length / input.length;
  console.log('meshopt ' + path.basename(src) + ': ' + (input.length / 1024).toFixed(0) + ' KB -> ' +
    (glb.length / 1024).toFixed(0) + ' KB (' + (saved * 100).toFixed(0) + '% smaller; buffers ' + raw + ' -> ' + packed + ')');
  return saved;
}

if (require.main === module) {
  main(process.argv[2], process.argv[3]).then((s) => process.exit(0), (e) => { console.error(e); process.exit(1); });
}
module.exports = main;
