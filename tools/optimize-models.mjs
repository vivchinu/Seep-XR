// Shrinks the reference models to Quest 3 budgets.
// usage: node tools/optimize-models.mjs [name ...]   (no name = all, run in parallel processes)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, resample, textureCompress, metalRough, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packHands } from './pack-hands.mjs';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const SRC = process.env.MODEL_SRC || path.join(os.homedir(), 'Downloads');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/models');
const MODELS = {
  bigtop: { file: 'secret_of_the_mimic_-_busted_big_top.glb', tris: 34000, tex: 1024,
    anims: ['Jumpscare', 'HallwayChase_05', 'PlenumSearchIdle', 'PlenumSearchLoop'] },
  cabin: { file: 'tragacienagas_-_living_swamp_cabin_animated (1).glb', tris: 42000, tex: 1024 },
  source: { file: 'bendy_and_the_ink_machine_-_alpha_map.glb', tris: 52000, tex: 1024, keepNodes: ['InkMachine'] },
  mimic: { file: 'reanimal_-_mimic_computer (1).glb', tris: 11000, tex: 1024 },
  hands: { file: 'hand_monster.glb', hands: true },
};

async function optimize(name) {
  const cfg = MODELS[name];
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(path.join(SRC, cfg.file));
  const root = doc.getRoot();
  const credit = root.getAsset().extras;
  if (cfg.hands) { // vertex order matters here, so none of the reordering steps below
    const r = await packHands(doc); doc.createExtension(EXTTextureWebP).setRequired(true); await doc.transform(prune({ keepExtras: true })); root.getAsset().extras = credit; const to = path.join(OUT, `${name}.glb`); await io.write(to, doc);
    console.log(`${name}: ${r.poses} poses, ${r.verts} vertices, ${r.tris} tris each, shoulder mismatch ${(r.seam * 100).toFixed(1)}% of arm length, ${(fs.statSync(to).size / 1e6).toFixed(2)} MB`); return;
  }
  if (cfg.anims) for (const a of root.listAnimations()) {
    if (!cfg.anims.some((n) => a.getName().includes(n))) a.dispose();
  }
  if (cfg.keepNodes) for (const n of root.listNodes()) {
    if (n.getMesh() && !cfg.keepNodes.some((k) => n.getName().includes(k))) n.dispose();
  }
  const count = () => root.listMeshes().flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0) | 0;
  const before = count();
  await doc.transform(metalRough());
  // the game's shader only reads base colour, normal and emissive maps: drop the rest to save GPU memory
  for (const m of root.listMaterials()) {
    m.setMetallicRoughnessTexture(null).setOcclusionTexture(null);
    m.setExtension('KHR_materials_specular', null);
  }
  await doc.transform(dedup(), prune(), weld());
  const ratio = Math.min(1, cfg.tris / count());
  if (ratio < 0.98) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 }));
  await doc.transform(
    resample(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex, cfg.tex], quality: 80, slots: /baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80, slots: /normal|emissive/ }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  root.getAsset().extras = credit; // keep author + licence inside the file
  const out = path.join(OUT, `${name}.glb`);
  await io.write(out, doc);
  console.log(`${name}: ${before} -> ${count()} tris, ${(fs.statSync(path.join(SRC, cfg.file)).size / 1e6).toFixed(1)} -> ${(fs.statSync(out).size / 1e6).toFixed(2)} MB, anims: ${root.listAnimations().map((a) => a.getName()).join(', ') || 'none'}`);
}

fs.mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
if (args.length === 1) await optimize(args[0]);
else {
  const self = fileURLToPath(import.meta.url);
  const codes = await Promise.all((args.length ? args : Object.keys(MODELS)).map((n) => new Promise((res) => {
    spawn(process.execPath, [self, n], { stdio: 'inherit' }).on('exit', res);
  })));
  process.exitCode = codes.some(Boolean) ? 1 : 0;
}
