// Draws assets/activity.svg from public GitHub activity.
// Usage: GITHUB_TOKEN=... node scripts/activity.mjs <username>
import { writeFileSync } from 'node:fs';

const login = process.argv[2];
const token = process.env.GITHUB_TOKEN;
if (!login || !token) {
  console.error('Usage: GITHUB_TOKEN=... node scripts/activity.mjs <username>');
  process.exit(1);
}

const query = `query($login:String!){user(login:$login){createdAt
  repositories(privacy:PUBLIC,ownerAffiliations:OWNER,isFork:false){totalCount}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-activity' },
  body: JSON.stringify({ query, variables: { login } })
});
const { data, errors } = await res.json();
if (!res.ok || errors || !data?.user) {
  console.error('GitHub did not return activity data.', errors ?? res.status);
  process.exit(1);
}

const { contributionsCollection: c, repositories, createdAt } = data.user;
const weeks = c.contributionCalendar.weeks.map(w => ({
  start: w.contributionDays[0].date,
  total: w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0)
}));
const months = {};
for (const w of c.contributionCalendar.weeks) {
  for (const d of w.contributionDays) months[d.date.slice(0, 7)] = (months[d.date.slice(0, 7)] ?? 0) + d.contributionCount;
}
const [topMonth, topCount] = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
const monthName = (ym, year = true) => new Date(`${ym.slice(0, 7)}-15T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const MONO = "ui-monospace,SFMono-Regular,'Cascadia Mono',Consolas,'Liberation Mono',Menlo,monospace";
const SANS = "'Segoe UI',-apple-system,BlinkMacSystemFont,'Noto Sans',Helvetica,Arial,sans-serif";
const text = (x, y, s, size, fill, { font = SANS, weight = 400, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${s}</text>`;

const INK = '#eaf2f6', SOFT = '#a3b4c4', BAR = '#1fb88c', LINE = '#1e2c3d';

function draw(file, { W, H, left, right, base, top, tileX, tileY, tileW, tileH, tileGap, head, note, big, small, title, labels }) {
const slot = (right - left) / weeks.length;
const width = Math.max(4, slot - 3);
const peak = Math.max(...weeks.map(w => w.total), 1);
const peakIndex = weeks.findIndex(w => w.total === peak);

const bars = weeks.map((w, i) => {
  if (!w.total) return '';
  const h = Math.max(4, (w.total / peak) * (base - top));
  const x = left + i * slot, r = Math.min(4, width / 2, h);
  return `<path d="M${x.toFixed(1)} ${base}v${(-(h - r)).toFixed(1)}q0 ${-r} ${r} ${-r}h${(width - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}v${(h - r).toFixed(1)}z" fill="${BAR}"/>`;
}).join('');

const ticks = [];
weeks.forEach((w, i) => {
  const m = w.start.slice(0, 7);
  const isNew = i === 0 || weeks[i - 1].start.slice(0, 7) !== m;
  if (isNew && Number(m.slice(5)) % 2 === 1 && i > 0 && i < weeks.length - 2) ticks.push(text((left + i * slot).toFixed(1), base + small + 11, monthName(m, false), small, SOFT));
});

const tiles = [
  ['Commits', c.totalCommitContributions],
  ['Public repos', repositories.totalCount],
  ['Busiest month', monthName(topMonth)],
  ['On GitHub since', createdAt.slice(0, 4)]
].map(([label, value], i) => {
  const x = tileX + (i % 2) * (tileW + tileGap), y = tileY + Math.floor(i / 2) * (tileH + tileGap);
  return `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="#111a28" stroke="${LINE}"/>${text(x + 16, y + small + 12, label, small, SOFT)}${text(x + 16, y + tileH - 14, value, Math.round(small * 1.44), INK, { weight: 700 })}`;
}).join('');

const total = c.contributionCalendar.totalContributions;
const label = `${count(total, 'contribution', 'contributions')} in the last 12 months. Busiest month: ${monthName(topMonth)}, with ${topCount}.`;
const labelX = Math.min(Math.max(left + peakIndex * slot + width / 2, left + small * 4), right - small * 4);

writeFileSync(new URL(`../assets/${file}`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
<title>${label}</title>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="#0b111c" stroke="${LINE}"/>
${text(tileX - 2, head, total, big, INK, { weight: 800 })}${text(tileX + 2, note, 'contributions in the last 12 months', labels, SOFT)}
${tiles}
${text(left, title, 'Contributions per week', labels, INK, { weight: 600 })}
<path d="M${left} ${base + 0.5}H${right}" stroke="#33475c"/>
${bars}${ticks.join('')}
${text(labelX.toFixed(1), top - 12, `${peak} in one week`, small, INK, { anchor: 'middle', font: MONO })}
</svg>
`);
return label;
}

const wide = { W: 1200, H: 326, left: 540, right: 1168, base: 262, top: 104, tileX: 32, tileY: 140, tileW: 214, tileH: 70, tileGap: 12, head: 88, note: 120, big: 64, small: 16, title: 52, labels: 19 };
const phone = { W: 620, H: 700, left: 32, right: 588, base: 632, top: 478, tileX: 32, tileY: 172, tileW: 271, tileH: 90, tileGap: 14, head: 100, note: 140, big: 80, small: 23, title: 418, labels: 26 };
draw('activity-narrow.svg', phone);
console.log(draw('activity.svg', wide));
