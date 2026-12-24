// scripts/onnx-runtime.mjs — postbuild. The onnxruntime-web JSEP engine binary
// (28.4 MB) sits over Cloudflare's 25 MiB per-static-file limit, so the pinned
// binary is split into parts under dist/onnx/ and the page joins them and
// verifies the pinned sha256 before handing it to onnxruntime-web (wasmBinary).
// The ort-wasm* flavors webpack copied into dist/_next/static/media are never
// fetched at runtime (wasmPaths + wasmBinary override them) and are removed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const PINNED_SHA256 = "62ff86b2f2fa3a79eb87a7e4720e8ea9051942bf975f314181bf7dcef2feac06";
const WASM_SRC = "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm";
const LOADER_SRC = "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs";
const PART_COUNT = 2;

const outDir = "dist/onnx";
mkdirSync(outDir, { recursive: true });

const wasm = readFileSync(WASM_SRC);
const sha256 = createHash("sha256").update(wasm).digest("hex");
if (sha256 !== PINNED_SHA256) {
  throw new Error(
    `onnxruntime-web jsep wasm checksum ${sha256} does not match the pinned ${PINNED_SHA256} — refusing to ship an engine the page cannot verify`,
  );
}

const partBytes = Math.ceil(wasm.length / PART_COUNT);
const parts = [];
for (let index = 0; index < PART_COUNT; index += 1) {
  const slice = wasm.subarray(index * partBytes, Math.min((index + 1) * partBytes, wasm.length));
  const name = `ort-jsep-wasm-${sha256.slice(0, 8)}.part-${index + 1}`;
  writeFileSync(`${outDir}/${name}`, slice);
  parts.push({ file: name, bytes: slice.length });
}

writeFileSync(`${outDir}/ort-wasm-simd-threaded.jsep.mjs`, readFileSync(LOADER_SRC));
writeFileSync(`${outDir}/manifest.json`, `${JSON.stringify({ bytes: wasm.length, sha256, parts }, null, 2)}\n`);

const mediaDir = "dist/_next/static/media";
let removed = 0;
if (existsSync(mediaDir)) {
  for (const file of readdirSync(mediaDir)) {
    if (file.startsWith("ort-wasm")) {
      rmSync(`${mediaDir}/${file}`);
      removed += 1;
    }
  }
}
console.log(`onnx-runtime: ${wasm.length} bytes in ${PART_COUNT} parts + loader (sha256 ok); removed ${removed} bundled ort-wasm* assets`);
