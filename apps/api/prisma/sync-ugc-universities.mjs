import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const outputPath = join(root, 'data', 'ugc-universities.json');
const sources = [
  {
    type: 'PUBLIC',
    url: 'https://www.ugc.gov.bd/universities/public-universities',
  },
  {
    type: 'PRIVATE',
    url: 'https://www.ugc.gov.bd/universities/private-universities',
  },
];

const knownAliases = {
  180: ['DU'],
  181: ['RU'],
  182: ['BAU'],
  183: ['BUET'],
  184: ['CU'],
  185: ['JU'],
  186: ['IU'],
  187: ['SUST'],
  188: ['KU'],
  189: ['NU'],
  190: ['BOU'],
  191: ['BMU', 'BSMMU'],
  192: ['GAU'],
  193: ['HSTU'],
  194: ['MBSTU'],
  195: ['PSTU'],
  196: ['SAU'],
  197: ['CUET'],
  198: ['RUET'],
  199: ['KUET'],
  200: ['DUET'],
  201: ['NSTU'],
  202: ['JnU', 'JNU'],
  203: ['CoU'],
  204: ['JKKNIU'],
  205: ['CVASU'],
  206: ['Sylhet Agricultural University'],
  207: ['JUST'],
  208: ['PUST'],
  209: ['BRUR'],
  210: ['BUP'],
  211: ['GSTU', 'BSMRSTU'],
  212: ['BUTEX'],
  213: ['BU'],
  214: ['RMSTU'],
  215: ['BMU'],
  216: ['IAU'],
  217: ['CMU'],
  218: ['RMU'],
  219: ['RUB'],
  220: ['UFTB'],
  222: ['KAU'],
  223: ['JSTU'],
  225: ['AAUB'],
  226: ['CSTU'],
  228: ['HAU'],
  230: ['Kurigram Agricultural University'],
  231: ['SSTU'],
  232: ['PSTU'],
  235: ['BSTU'],
  236: ['DCU'],
  239: ['NSU'],
  240: ['USTC'],
  241: ['IUB'],
  243: ['IUBAT'],
  244: ['IIUC'],
  245: ['AUST'],
  246: ['AIUB'],
  248: ['UAP'],
  254: ['BRACU'],
  255: ['BU'],
  262: ['DIU'],
  263: ['Stamford', 'SUB'],
  264: ['SUB'],
  269: ['GUB'],
  271: ['WUB'],
  277: ['UIU'],
  280: ['BUBT'],
  285: ['ULAB'],
  286: ['ADUST'],
  287: ['BIU'],
  293: ['BUFT'],
  298: ['EBAUB'],
  305: ['BUHS'],
  306: ['CIU'],
  307: ['NDUB'],
  311: ['RSTU'],
  315: ['GUB'],
  318: ['BAUST'],
  319: ['BAUET'],
  320: ['BAIUST'],
  321: ['UoS'],
  322: ['CUB'],
  323: ['NPIUB'],
  327: ['CUST'],
  329: ['UGV'],
  332: ['ZUMS'],
  333: ['AMUST'],
  343: ['MUST'],
  344: ['CBUFT'],
  345: ['BAUST Khulna'],
  347: ['IIUSTB'],
  348: ['LUSA'],
};

function decodeHtmlEntities(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function domainAlias(website) {
  if (!website) return undefined;
  const firstWebsite = website.split(',')[0].trim().replace(/\s+/g, '');
  const normalizedUrl = /^https?:\/\//i.test(firstWebsite) ? firstWebsite : `https://${firstWebsite}`;
  const hostLabels = new URL(normalizedUrl).hostname.split('.');
  const firstLabel = hostLabels[0].toLowerCase() === 'www' ? hostLabels[1] : hostLabels[0];
  return firstLabel.length >= 2 && firstLabel.length <= 24 ? firstLabel : undefined;
}

async function fetchPage(source) {
  const response = await fetch(source.url);
  if (!response.ok) throw new Error(`UGC request failed (${response.status}): ${source.url}`);
  const html = await response.text();
  const match = html.match(/data-page="([^"]+)"/);
  if (!match) throw new Error(`UGC page did not contain its university data: ${source.url}`);
  const page = JSON.parse(decodeHtmlEntities(match[1]));
  if (!Array.isArray(page.props?.universities) || !page.props.last_content_update) {
    throw new Error(`UGC page response shape changed: ${source.url}`);
  }
  return {
    source,
    updatedAt: page.props.last_content_update,
    universities: page.props.universities,
  };
}

async function main() {
  let existing = { universities: [] };
  try {
    existing = JSON.parse(await readFile(outputPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const existingByUgcId = new Map((existing.universities ?? []).map((university) => [university.ugcId, university]));
  const pages = await Promise.all(sources.map(fetchPage));
  const universities = pages.flatMap(({ source, universities: entries }) =>
    entries.map((entry) => {
      const previous = existingByUgcId.get(entry.id);
      const siteAlias = domainAlias(entry.website);
      const aliases = [...new Set([
        ...(previous?.aliases ?? []),
        ...(knownAliases[entry.id] ?? []),
        ...(siteAlias ? [siteAlias] : []),
        ...(entry.name_en.match(/\(([^)]+)\)/)?.[1]?.split(/[\/,]/).map((value) => value.trim()) ?? []),
      ])].filter((alias) => alias.toLowerCase() !== entry.name_en.trim().toLowerCase());
      return {
        ugcId: entry.id,
        type: source.type,
        nameEn: entry.name_en.trim().replace(/\s+/g, ' '),
        nameBn: entry.name_bn?.trim() || null,
        slug: entry.slug,
        website: entry.website?.trim() || null,
        marker: entry.marker || null,
        notices: entry.notices ?? [],
        aliases,
      };
    }),
  );

  const ids = universities.map((university) => university.ugcId);
  if (new Set(ids).size !== ids.length) throw new Error('UGC returned duplicate university IDs');
  if (universities.some((university) => !university.nameEn)) throw new Error('UGC returned a university without an English name');
  const names = universities.map((university) => university.nameEn.toLocaleLowerCase());
  if (new Set(names).size !== names.length) throw new Error('UGC returned duplicate university names');
  const slugs = universities.map((university) => university.slug);
  if (new Set(slugs).size !== slugs.length) throw new Error('UGC returned duplicate university slugs');

  universities.sort((left, right) =>
    left.type.localeCompare(right.type) || left.nameEn.localeCompare(right.nameEn, 'en'),
  );
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify({
    sourceUpdatedAt: pages.map((page) => page.updatedAt).sort().at(-1),
    sources: Object.fromEntries(pages.map((page) => [page.source.type, page.source.url])),
    universities,
  }, null, 2)}\n`, 'utf8');

  const counts = universities.reduce((result, university) => {
    (result[university.type] ??= []).push(university);
    return result;
  }, {});
  console.log(`Saved ${universities.length} UGC universities (${counts.PUBLIC.length} public, ${counts.PRIVATE.length} private).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
