// Paint a Blender depth map with SDXL + ControlNet Union ProMax (depth) on the local ComfyUI.
// usage: node render-depth-cn.mjs <depth.png> <prompt-file> <out-dir> <strength> <seed> [seed...]
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:8000';
const [depthFile, promptFile, outDir, strength, ...seeds] = process.argv.slice(2);
const prompt = fs.readFileSync(promptFile, 'utf8').trim();
const negative = 'cathedral, vaulted hall, huge cavern, giant scale, tiny people, modern, photo, blurry, text, watermark';

// upload the depth map
const form = new FormData();
form.append('image', new Blob([fs.readFileSync(depthFile)], { type: 'image/png' }), 'mimic-depth.png');
form.append('overwrite', 'true');
const up = await (await fetch(`${base}/upload/image`, { method: 'POST', body: form })).json();

function graph(seed) {
  return {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'juggernautXL_ragnarokBy.safetensors' } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['1', 1] } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: negative, clip: ['1', 1] } },
    10: { class_type: 'LoadImage', inputs: { image: up.name } },
    11: { class_type: 'ControlNetLoader', inputs: { control_net_name: 'diffusion_pytorch_model_promax.safetensors' } },
    12: { class_type: 'SetUnionControlNetType', inputs: { control_net: ['11', 0], type: 'depth' } },
    13: { class_type: 'ControlNetApplyAdvanced', inputs: { positive: ['2', 0], negative: ['3', 0], control_net: ['12', 0], image: ['10', 0], strength: Number(strength), start_percent: 0.0, end_percent: 0.8, vae: ['1', 2] } },
    4: { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 576, batch_size: 1 } },
    5: { class_type: 'KSampler', inputs: { seed, steps: 25, cfg: 5.5, denoise: 1.0, sampler_name: 'dpmpp_2m', scheduler: 'karras', model: ['1', 0], positive: ['13', 0], negative: ['13', 1], latent_image: ['4', 0] } },
    6: { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    7: { class_type: 'SaveImage', inputs: { filename_prefix: 'mimic-cn', images: ['6', 0] } },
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
    await new Promise(r => setTimeout(r, 3000));
    const e = (await (await fetch(`${base}/history/${id}`)).json())[id];
    if (!e) continue;
    const err = (e.status?.messages ?? []).find(m => m[0] === 'execution_error');
    if (err) { console.error(`seed ${seed} failed:`, JSON.stringify(err[1]).slice(0, 800)); break; }
    for (const img of Object.values(e.outputs ?? {}).flatMap(o => o.images ?? [])) {
      const url = `${base}/view?filename=${encodeURIComponent(img.filename)}&type=${img.type}&subfolder=${encodeURIComponent(img.subfolder ?? '')}`;
      const dest = path.join(outDir, `cn-s${strength}-${seed}.png`);
      fs.writeFileSync(dest, Buffer.from(await (await fetch(url)).arrayBuffer()));
      console.log(`seed ${seed} done at ${Math.round((Date.now() - t0) / 1000)}s -> ${dest}`);
    }
    break;
  }
}
