import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FPS = 30;
mkdirSync('hasil', { recursive: true });
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL('video.html').href);
await page.evaluate(() => window.siap);
const durasi = await page.evaluate(() => window.DURASI);

// musik latar dibuat ffmpeg: dengung rendah + angin, tanpa berkas berlisensi
const ff = spawn('ffmpeg', ['-y', '-v', 'error',
  '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-f', 'lavfi', '-i', `sine=frequency=55:duration=${durasi}`,
  '-f', 'lavfi', '-i', `sine=frequency=82.4:duration=${durasi}`,
  '-f', 'lavfi', '-i', `anoisesrc=color=brown:duration=${durasi}:seed=7`,
  '-filter_complex', `[1]volume=2.2[a];[2]volume=1.2,tremolo=f=0.2:d=0.7[b];[3]lowpass=f=400,volume=0.7[c];[a][b][c]amix=inputs=3:normalize=0,afade=in:d=1,afade=out:st=${durasi - 1.5}:d=1.5,loudnorm=I=-18:TP=-1.5,aresample=48000[s]`,
  '-map', '0:v', '-map', '[s]', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', 'hasil/the-empty-hour.mp4'],
  { stdio: ['pipe', 'inherit', 'inherit'] });
const selesai = once(ff, 'close');

const total = Math.round(durasi * FPS);
for (let i = 0; i < total; i++) {
  const url = await page.evaluate(t => { window.gambar(t); return document.getElementById('c').toDataURL('image/jpeg', 0.95); }, i / FPS);
  if (!ff.stdin.write(Buffer.from(url.split(',')[1], 'base64'))) await once(ff.stdin, 'drain');
  if (i % 90 === 0) console.log(`frame ${i}/${total}`);
}
ff.stdin.end();
const [kode] = await selesai;
await browser.close();
if (kode !== 0) process.exit(1);
console.log('Selesai: hasil/the-empty-hour.mp4');
