import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FPS = 30;
const atur = JSON.parse(readFileSync('atur.json', 'utf8'));
const UKURAN = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] };
const durasi = atur.durasi;
for (const f of atur.format) if (!UKURAN[f]) throw new Error(`format tidak dikenal: ${f} (pilih ${Object.keys(UKURAN).join(', ')})`);
mkdirSync('hasil', { recursive: true });
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.goto(pathToFileURL('video.html').href);

for (const format of atur.format) {
const [w, h] = UKURAN[format];
const keluaran = `hasil/the-empty-hour-${format.replace(':', 'x')}.mp4`;
await page.evaluate(([a, w, h]) => window.atur(a, w, h), [atur, w, h]);

// suara dibuat ffmpeg (tanpa berkas berlisensi). Nada utama di atas 200 Hz supaya terdengar di speaker laptop/HP.
const d = durasi, j = d * 10 / 15; // saat judul muncul
const lapis = [
  // akor latar A minor
  `aevalsrc='0.10*(sin(2*PI*220*t)+sin(2*PI*261.6*t)+0.8*sin(2*PI*329.6*t)+0.5*sin(2*PI*441*t))*(0.75+0.25*sin(2*PI*0.25*t))+0.08*sin(2*PI*55*t)':d=${d}`,
  // detak jam tiap detik, berhenti saat judul muncul
  `aevalsrc='0.7*lt(t,${j})*exp(-60*mod(t,1))*(sin(2*PI*1800*t)+0.6*sin(2*PI*2900*t))':d=${d}`,
  // lonceng saat judul (detik 10)
  `aevalsrc='gte(t,${j})*exp(-0.9*(t-${j}))*0.45*(sin(2*PI*440*t)+0.6*sin(2*PI*1108*t)+0.35*sin(2*PI*1760*t))':d=${d}`,
  // angin
  `anoisesrc=color=pink:amplitude=0.25:duration=${d}:seed=7`,
];
const ff = spawn('ffmpeg', ['-y', '-v', 'error',
  '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  ...lapis.flatMap(l => ['-f', 'lavfi', '-i', l]),
  '-filter_complex', `[4]highpass=f=200,lowpass=f=1500,tremolo=f=0.15:d=0.6[w];[1][2][3][w]amix=inputs=4:normalize=0,aecho=0.8:0.6:90|170:0.3|0.2,loudnorm=I=-16:TP=-1.5,afade=in:d=0.3,afade=out:st=${d - 1}:d=1,aresample=48000,aformat=channel_layouts=stereo[s]`,
  '-map', '0:v', '-map', '[s]', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', keluaran],
  { stdio: ['pipe', 'inherit', 'inherit'] });
const selesai = once(ff, 'close');

const total = Math.round(durasi * FPS);
for (let i = 0; i < total; i++) {
  const url = await page.evaluate(t => { window.gambar(t); return document.getElementById('c').toDataURL('image/jpeg', 0.95); }, i / FPS);
  if (!ff.stdin.write(Buffer.from(url.split(',')[1], 'base64'))) await once(ff.stdin, 'drain');
  if (i % 90 === 0) console.log(`${format} frame ${i}/${total}`);
}
ff.stdin.end();
const [kode] = await selesai;
if (kode !== 0) process.exit(1);
console.log('Selesai:', keluaran);
}
await browser.close();
