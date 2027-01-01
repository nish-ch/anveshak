import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const SITE = 'https://nish.ch',
  HANDLE = 'nish.ch',
  password = process.env.ATP_APP_PASSWORD;
if (!password) {
  console.log('No ATP_APP_PASSWORD secret, skipping atproto publishing.');
  process.exit(0);
}
// A Buffer body is sent as a PNG upload, anything else as JSON.
const call = async (url, body, token) => {
  const r = await fetch(
    url,
    body
      ? {
          method: 'POST',
          headers: {
            'content-type': Buffer.isBuffer(body) ? 'image/png' : 'application/json',
            ...(token && { authorization: 'Bearer ' + token }),
          },
          body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
        }
      : {},
  );
  if (!r.ok) throw new Error(url + ' ' + r.status + ' ' + (await r.text()));
  return r.json();
};
const { did } = await call(
  'https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=' + HANDLE,
);
const doc = await call(
  did.startsWith('did:web:')
    ? 'https://' + did.slice(8) + '/.well-known/did.json'
    : 'https://plc.directory/' + did,
);
const pds = doc.service.find((s) => s.id.endsWith('#atproto_pds')).serviceEndpoint;
const { accessJwt } = await call(pds + '/xrpc/com.atproto.server.createSession', {
  identifier: did,
  password,
});
const tid = (date, name) => {
  const h = createHash('sha256').update(name).digest();
  let n =
      ((BigInt(Date.parse(date)) * 1000n + BigInt(h.readUInt32BE(0))) << 10n) |
      BigInt(h.readUInt16BE(4) % 1024),
    out = '';
  for (let i = 0; i < 13; i++) {
    out = '234567abcdefghijklmnopqrstuvwxyz'[Number(n & 31n)] + out;
    n >>= 5n;
  }
  return out;
};
const put = (collection, rkey, record) =>
  call(
    pds + '/xrpc/com.atproto.repo.putRecord',
    {
      repo: did,
      collection,
      rkey,
      validate: false,
      record: { $type: collection, ...record },
    },
    accessJwt,
  );
// The publication icon is the Bluesky profile picture, already stored in this account.
const { value: profile } = await call(
  pds + '/xrpc/com.atproto.repo.getRecord?collection=app.bsky.actor.profile&rkey=self&repo=' + did,
);
const publication = (
  await put('site.standard.publication', tid('2026-01-01', 'publication'), {
    url: SITE,
    name: 'अन्वेषक',
    icon: profile.avatar,
  })
).uri;
const docs = {};
for (const file of existsSync('_posts') ? readdirSync('_posts') : []) {
  const m = file.match(/^(\d{4}-\d\d-\d\d)-(.+)\.(md|markdown)$/);
  if (!m || Date.parse(m[1]) > Date.now()) continue;
  const [, date, slug] = m;
  const src = readFileSync('_posts/' + file, 'utf8').match(
    /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/,
  );
  if (!src || /^atproto:\s*false/m.test(src[1])) continue;
  const title = (src[1].match(/^title:\s*(.+)$/m)?.[1] || slug).replace(
    /^["']|["']$/g,
    '',
  );
  const markdown = src[2].trim(),
    path = '/blog/' + slug + '/';
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_`>]/g, '')
    .trim();
  // Card image and summary.
  const image = src[1].match(/^image:\s*(.+)$/m)?.[1].trim() || '/content/covers/' + slug + '.png';
  const { blob } = await call(
    pds + '/xrpc/com.atproto.repo.uploadBlob',
    readFileSync('.' + image),
    accessJwt,
  );
  const description = (src[1].match(/^description:\s*(.+)$/m)?.[1] || text.split('\n')[0])
    .trim()
    .replace(/^["']|["']$/g, '')
    .slice(0, 160);
  docs[path] = (
    await put('site.standard.document', tid(date, slug), {
      site: publication,
      title,
      path,
      description,
      coverImage: blob,
      publishedAt: date + 'T00:00:00.000Z',
      textContent: text,
      content: {
        $type: 'at.markpub.markdown',
        flavor: 'gfm',
        text: { $type: 'at.markpub.text', markdown },
      },
    })
  ).uri;
  console.log('Published', title);
}
mkdirSync('_data', { recursive: true });
mkdirSync('.well-known', { recursive: true });
writeFileSync('_data/atproto.json', JSON.stringify({ publication, docs }));
writeFileSync('.well-known/site.standard.publication', publication);
