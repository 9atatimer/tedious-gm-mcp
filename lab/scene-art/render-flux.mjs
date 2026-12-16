// Queue a FLUX.1-dev illustration on the local ComfyUI for each seed, wait, save PNGs.
// usage: [DRAFT=1] node render-flux.mjs <prompt-file> <out-dir> <seed> [seed...]
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:8000';
const [promptFile, outDir, ...seeds] = process.argv.slice(2);
const prompt = fs.readFileSync(promptFile, 'utf8').trim();
// DRAFT=1: FLUX.1-schnell, 4 steps, 768x432 -- composition checks. Otherwise FLUX.1-dev, 24 steps, 1344x768.
const draft = process.env.DRAFT === '1';
const unet = draft ? 'flux1-schnell-Q4_K_S.gguf' : 'flux1-dev-Q8_0.gguf';
const steps = draft ? 4 : 24;
const [W, H] = draft ? [768, 432] : [1344, 768];
const prefix = draft ? 'draft' : 'seed';

function graph(seed) {
  return {
    1: { class_type: 'UnetLoaderGGUF', inputs: { unet_name: unet } },
    14: { class_type: 'DualCLIPLoaderGGUF', inputs: { clip_name1: 't5-v1_1-xxl-encoder-Q8_0.gguf', clip_name2: 'clip_l.safetensors', type: 'flux' } },
    15: { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['14', 0] } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['14', 0] } },
    16: { class_type: 'FluxGuidance', inputs: { conditioning: ['2', 0], guidance: 3.5 } },
    4: { class_type: 'EmptySD3LatentImage', inputs: { width: W, height: H, batch_size: 1 } },
    5: { class_type: 'KSampler', inputs: { seed, steps, cfg: 1.0, denoise: 1.0, sampler_name: 'euler', scheduler: 'simple', model: ['1', 0], positive: ['16', 0], negative: ['3', 0], latent_image: ['4', 0] } },
    6: { class_type: 'VAEDecodeTiled', inputs: { samples: ['5', 0], vae: ['15', 0], tile_size: 512, overlap: 64, temporal_size: 64, temporal_overlap: 8 } },
    7: { class_type: 'SaveImage', inputs: { filename_prefix: 'mimic-ambush', images: ['6', 0] } },
  };
}

fs.mkdirSync(outDir, { recursive: true });
const ids = [];
for (const s of seeds) {
  const r = await fetch(`${base}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: graph(Number(s)) }) });
  if (!r.ok) { console.error('rejected:', r.status, await r.text()); process.exit(1); }
  ids.push([s, (await r.json()).prompt_id]);
}
console.log('queued', ids.map(([s]) => s).join(' '));
const t0 = Date.now();
for (const [seed, id] of ids) {
  for (;;) {
    await new Promise(r => setTimeout(r, 4000));
    const e = (await (await fetch(`${base}/history/${id}`)).json())[id];
    if (!e) continue;
    const err = (e.status?.messages ?? []).find(m => m[0] === 'execution_error');
    if (err) { console.error(`seed ${seed} failed:`, JSON.stringify(err[1]).slice(0, 800)); break; }
    for (const img of Object.values(e.outputs ?? {}).flatMap(o => o.images ?? [])) {
      const url = `${base}/view?filename=${encodeURIComponent(img.filename)}&type=${img.type}&subfolder=${encodeURIComponent(img.subfolder ?? '')}`;
      const dest = path.join(outDir, `${prefix}${seed}.png`);
      fs.writeFileSync(dest, Buffer.from(await (await fetch(url)).arrayBuffer()));
      console.log(`seed ${seed} done at ${Math.round((Date.now() - t0) / 1000)}s -> ${dest}`);
    }
    break;
  }
}
