/**
 * Prints the social-preview tags of rendered pages and checks each og:image loads, like a crawler.
 *   node scripts/check-og-tags.mjs [baseUrl] [path ...]
 * Default base http://localhost:3000; default paths cover every section in en + bn.
 */
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const paths = process.argv.slice(3).length
  ? process.argv.slice(3)
  : ['/', '/bn', '/about', '/repository', '/challenges', '/news', '/statistics', '/faq', '/contact', '/resources', '/submit', '/sign-in', '/bn/register', '/dashboard'];
const UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
let failures = 0;
for (const p of paths) {
  const res = await fetch(base + p, { headers: { 'user-agent': UA } });
  const html = await res.text();
  const head = html.slice(0, html.indexOf('</head>'));
  const tags = {};
  for (const m of head.matchAll(/<meta\s+([^>]+?)\/?>/g)) {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], decode(a[2])]));
    const k = attrs.property || attrs.name;
    if (k && /^(og:|twitter:|description$|robots$)/.test(k)) (tags[k] ??= []).push(attrs.content);
  }
  const title = decode(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const canonical = head.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const hreflang = [...head.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`);
  console.log(`\n=== ${p}  [${res.status}]`);
  console.log(`title        ${title}`);
  for (const k of ['description', 'og:title', 'og:description', 'og:url', 'og:site_name', 'og:locale', 'og:type', 'og:image', 'og:image:width', 'twitter:card', 'twitter:image', 'robots'])
    if (tags[k]) console.log(`${k.padEnd(13)}${tags[k].join(' | ').slice(0, 150)}`);
  console.log(`canonical    ${canonical}\nhreflang     ${hreflang.join('  ')}`);
  const missing = ['og:title', 'og:description', 'og:url', 'og:image', 'og:site_name', 'twitter:card', 'twitter:image'].filter((k) => !tags[k]);
  if (missing.length) { failures++; console.log(`MISSING      ${missing.join(', ')}`); }
  for (const img of tags['og:image'] ?? []) {
    const url = img.startsWith('http') ? img : base + img;
    // Fetch the image from the same server we're testing, whatever origin the tag names.
    const u = new URL(url);
    const local = base + u.pathname + u.search;
    const r = await fetch(local, { headers: { 'user-agent': UA } });
    const bytes = (await r.arrayBuffer()).byteLength;
    const ok = r.ok && /^image\//.test(r.headers.get('content-type') ?? '') && bytes < 600_000;
    if (!ok) failures++;
    console.log(`image check  ${ok ? 'OK' : 'FAIL'} ${r.status} ${r.headers.get('content-type')} ${Math.round(bytes / 1024)} KB  ${u.pathname}${u.search}`);
  }
}
console.log(failures ? `\n${failures} problem(s)` : '\nall pages OK');
process.exit(failures ? 1 : 0);
