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
const left = 540, right = 1168, base = 262, top = 104;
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
  if (isNew && Number(m.slice(5)) % 2 === 1 && i > 0 && i < weeks.length - 2) ticks.push(text((left + i * slot).toFixed(1), base + 27, monthName(m, false), 16, SOFT));
});

const tiles = [
  ['Commits', c.totalCommitContributions],
  ['Public repos', repositories.totalCount],
  ['Busiest month', monthName(topMonth)],
  ['On GitHub since', createdAt.slice(0, 4)]
].map(([label, value], i) => {
  const x = 32 + (i % 2) * 226, y = 140 + Math.floor(i / 2) * 82;
  return `<rect x="${x}" y="${y}" width="214" height="70" rx="10" fill="#111a28" stroke="${LINE}"/>${text(x + 16, y + 28, label, 16, SOFT)}${text(x + 16, y + 56, value, 23, INK, { weight: 700 })}`;
}).join('');

const total = c.contributionCalendar.totalContributions;
const label = `${count(total, 'contribution', 'contributions')} in the last 12 months. Busiest month: ${monthName(topMonth)}, with ${topCount}.`;
const labelX = Math.min(Math.max(left + peakIndex * slot + width / 2, left + 60), right - 60);

writeFileSync(new URL('../assets/activity.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="326" viewBox="0 0 1200 326" role="img" aria-label="${label}">
<title>${label}</title>
<rect x=".5" y=".5" width="1199" height="325" rx="18" fill="#0b111c" stroke="${LINE}"/>
${text(30, 88, total, 64, INK, { weight: 800 })}${text(34, 120, 'contributions in the last 12 months', 19, SOFT)}
${tiles}
${text(left, 52, 'Contributions per week', 19, INK, { weight: 600 })}
<path d="M${left} ${base + 0.5}H${right}" stroke="#33475c"/>
${bars}${ticks.join('')}
${text(labelX.toFixed(1), top - 12, `${peak} in one week`, 16, INK, { anchor: 'middle', font: MONO })}
</svg>
`);
console.log(label);
