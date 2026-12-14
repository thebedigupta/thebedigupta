// Draws assets/metrics.svg from your WakaTime coding time for the last 7 days.
// Runs in GitHub Actions with the WAKATIME_API_KEY secret. No other setup.
// Local test with saved data: node scripts/waka-metrics.mjs --from file.json --sample
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const fromFile = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
const sample = args.includes('--sample');
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'assets/metrics.svg';

async function load() {
  if (fromFile) return JSON.parse(readFileSync(fromFile, 'utf8'));
  const key = process.env.WAKATIME_API_KEY;
  if (!key) throw new Error('WAKATIME_API_KEY is not set');
  const res = await fetch('https://wakatime.com/api/v1/users/current/summaries?range=last_7_days', {
    headers: { Authorization: 'Basic ' + Buffer.from(key).toString('base64') },
  });
  if (!res.ok) throw new Error('WakaTime answered ' + res.status);
  return res.json();
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = (sec) => { const m = Math.round(sec / 60); const h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#ff5a1f', '#4ade80', '#60a5fa', '#f472b6', '#a8a29e'];

const json = await load();
const days = (json.data || []).map((d) => ({
  date: d.range?.date || d.range?.start?.slice(0, 10),
  sec: d.grand_total?.total_seconds || 0,
  langs: d.languages || [],
}));
const total = days.reduce((a, d) => a + d.sec, 0);
const avg = days.length ? total / days.length : 0;
const busiest = days.reduce((a, d) => (d.sec > (a?.sec ?? -1) ? d : a), null);
const langMap = {};
days.forEach((d) => d.langs.forEach((l) => (langMap[l.name] = (langMap[l.name] || 0) + l.total_seconds)));
let langs = Object.entries(langMap).sort((a, b) => b[1] - a[1]);
if (langs.length > 4) langs = [...langs.slice(0, 4), ['Other', langs.slice(4).reduce((a, l) => a + l[1], 0)]];
const langTotal = langs.reduce((a, l) => a + l[1], 0) || 1;

const W = 860, H = 330;
const gx = 24, gy = 150, gw = 812, gh = 92;
const max = Math.max(...days.map((d) => d.sec), 1);
const slot = gw / Math.max(days.length, 1);
let bars = '', labels = '', pts = [];
days.forEach((d, i) => {
  const h = Math.max(2, (d.sec / max) * gh);
  const x = gx + i * slot + slot * 0.22, w = slot * 0.56, y = gy + gh - h;
  const day = d.date ? DAYS[new Date(d.date + 'T12:00:00Z').getUTCDay()] : '';
  bars += `<rect class="bar" style="animation-delay:${(0.15 + i * 0.08).toFixed(2)}s" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${d === busiest ? '#ff5a1f' : '#2f6f4a'}"/>`;
  labels += `<text x="${(x + w / 2).toFixed(1)}" y="${gy + gh + 18}" text-anchor="middle" class="m" font-size="11" fill="#8f8a83">${day}</text>`;
  labels += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" class="m v" font-size="10.5" fill="#d6d3d1">${hm(d.sec)}</text>`;
  pts.push(`${(x + w / 2).toFixed(1)},${(y).toFixed(1)}`);
});
let split = '', legend = '', lx = gx, legx = gx;
langs.forEach(([name, sec], i) => {
  const w = (sec / langTotal) * gw;
  split += `<rect x="${lx.toFixed(1)}" y="286" width="${Math.max(w - 2, 1).toFixed(1)}" height="10" fill="${COLORS[i]}"/>`;
  lx += w;
  const label = `${name} ${((sec / langTotal) * 100).toFixed(1)}%`;
  legend += `<circle cx="${legx + 5}" cy="316" r="4" fill="${COLORS[i]}"/><text x="${legx + 14}" y="320" class="m" font-size="11.5" fill="#d6d3d1">${esc(label)}</text>`;
  legx += 20 + label.length * 7.2;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Coding metrics for the last 7 days: ${hm(total)} in total, ${hm(avg)} a day on average.">
<defs><style>
.m{font-family:'JetBrains Mono','SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace}
.u{font-family:'Segoe UI',Ubuntu,'Helvetica Neue',Arial,sans-serif}
.bar{transform-box:fill-box;transform-origin:bottom;transform:scaleY(0);animation:up .7s cubic-bezier(.2,.9,.2,1) forwards}
.v{opacity:0;animation:fade .4s ease 1s forwards}
.line{stroke-dasharray:1200;stroke-dashoffset:1200;animation:draw 1.8s ease .9s forwards}
.live{animation:pulse 1.4s ease-in-out infinite}
.sweep{animation:sweep 4s linear infinite}
@keyframes up{to{transform:scaleY(1)}}@keyframes fade{to{opacity:1}}@keyframes draw{to{stroke-dashoffset:0}}
@keyframes pulse{50%{opacity:.25}}@keyframes sweep{from{transform:translateX(0)}to{transform:translateX(${gw}px)}}
@media (prefers-reduced-motion:reduce){.bar{transform:none;animation:none}.v{opacity:1;animation:none}.line{stroke-dashoffset:0;animation:none}.live,.sweep{animation:none}}
</style>
<pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#242424"/></pattern>
<clipPath id="c"><rect x="${gx}" y="${gy - 18}" width="${gw}" height="${gh + 18}"/></clipPath></defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="#121212" stroke="#2c2c2c"/>
<text x="24" y="32" class="m" font-size="13" font-weight="700" fill="#ff5a1f">GET <tspan fill="#f6f1e7" font-weight="400">/metrics?range=7d</tspan></text>
<circle class="live" cx="${W - 92}" cy="27" r="5" fill="#ef4444"/><text x="${W - 80}" y="32" class="m" font-size="12" fill="#fca5a5">LIVE</text>
<text x="${W - 24}" y="32" text-anchor="end" class="m" font-size="11" fill="#8f8a83">wakatime</text>
<line x1="24" y1="46" x2="${W - 24}" y2="46" stroke="#2c2c2c"/>
<text x="24" y="86" class="u" font-size="30" font-weight="800" fill="#f6f1e7">${hm(total)}</text><text x="24" y="106" class="m" font-size="11.5" fill="#8f8a83">uptime in the editor, 7 days</text>
<text x="300" y="86" class="u" font-size="30" font-weight="800" fill="#4ade80">${hm(avg)}</text><text x="300" y="106" class="m" font-size="11.5" fill="#8f8a83">average per day</text>
<text x="560" y="86" class="u" font-size="30" font-weight="800" fill="#ff8a4c">${busiest ? DAYS[new Date(busiest.date + 'T12:00:00Z').getUTCDay()] : '-'}</text><text x="560" y="106" class="m" font-size="11.5" fill="#8f8a83">peak traffic${busiest ? ', ' + hm(busiest.sec) : ''}</text>
<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="url(#g)"/>
${bars}
<polyline class="line" points="${pts.join(' ')}" fill="none" stroke="#f6f1e7" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="1200"/>
<g clip-path="url(#c)"><rect class="sweep" x="${gx}" y="${gy - 18}" width="2" height="${gh + 18}" fill="#ff5a1f" opacity=".5"/></g>
${labels}
<text x="24" y="278" class="m" font-size="11.5" fill="#8f8a83">load split by language</text>
${split}
${legend}
${sample ? `<text x="${W - 24}" y="278" text-anchor="end" class="m" font-size="11" fill="#fbbf24">preview: sample days</text>` : ''}
</svg>`;
writeFileSync(out, svg);
console.log('wrote', out, hm(total));
