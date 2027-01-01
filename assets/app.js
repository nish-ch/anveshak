const $ = (id) => document.getElementById(id),
  all = (s) => document.querySelectorAll(s),
  done = new Set(['blog', 'about']),
  threads = new Set();
const el = (tag, props, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const text = (tag, textContent) => textContent && el(tag, { textContent });
const card = (href, className, ...kids) =>
  el('a', { href, className, target: '_blank', rel: 'noopener' }, ...kids);
const day = (d) =>
  new Date(d).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const get = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw Error('Error ' + r.status);
  return r.json();
};
// Icons: Font Awesome Free 6.7.2, CC BY 4.0, https://fontawesome.com/license/free
const ICONS = {
  Likes: [512, 'M47.6 300.4L228.3 469.1c7.5 7 17.4 10.9 27.7 10.9s20.2-3.9 27.7-10.9L464.4 300.4c30.4-28.3 47.6-68 47.6-109.5v-5.8c0-69.9-50.5-129.5-119.4-141C347 36.5 300.6 51.4 268 84L256 96 244 84c-32.6-32.6-79-47.5-124.6-39.9C50.5 55.6 0 115.2 0 185.1v5.8c0 41.5 17.2 81.2 47.6 109.5z'],
  Reposts: [576, 'M272 416c17.7 0 32-14.3 32-32s-14.3-32-32-32l-112 0c-17.7 0-32-14.3-32-32l0-128 32 0c12.9 0 24.6-7.8 29.6-19.8s2.2-25.7-6.9-34.9l-64-64c-12.5-12.5-32.8-12.5-45.3 0l-64 64c-9.2 9.2-11.9 22.9-6.9 34.9s16.6 19.8 29.6 19.8l32 0 0 128c0 53 43 96 96 96l112 0zM304 96c-17.7 0-32 14.3-32 32s14.3 32 32 32l112 0c17.7 0 32 14.3 32 32l0 128-32 0c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9l64 64c12.5 12.5 32.8 12.5 45.3 0l64-64c9.2-9.2 11.9-22.9 6.9-34.9s-16.6-19.8-29.6-19.8l-32 0 0-128c0-53-43-96-96-96L304 96z'],
  Replies: [512, 'M512 240c0 114.9-114.6 208-256 208c-37.1 0-72.3-6.4-104.1-17.9c-11.9 8.7-31.3 20.6-54.3 30.6C73.6 471.1 44.7 480 16 480c-6.5 0-12.3-3.9-14.8-9.9c-2.5-6-1.1-12.8 3.4-17.4c0 0 0 0 0 0s0 0 0 0s0 0 0 0c0 0 0 0 0 0l.3-.3c.3-.3 .7-.7 1.3-1.4c1.1-1.2 2.8-3.1 4.9-5.7c4.1-5 9.6-12.4 15.2-21.6c10-16.6 19.5-38.4 21.4-62.9C17.7 326.8 0 285.1 0 240C0 125.1 114.6 32 256 32s256 93.1 256 208z'],
};
const stats = (...counts) =>
  el(
    'small',
    { className: 'stats' },
    ...Object.entries(ICONS).map(([label, [w, d]], i) =>
      el(
        'span',
        {
          title: label,
          innerHTML: `<svg viewBox="0 0 ${w} 512" role="img" aria-label="${label}"><path d="${d}"/></svg>`,
        },
        String(counts[i] ?? 0),
      ),
    ),
  );
const SIZE = 20;
const button = (k, textContent) =>
  $('tab-' + k).append(
    el('button', { className: 'card', textContent, onclick: () => load(k) }),
  );
const older = (k) => button(k, k == 'repo' ? 'Older repos' : 'Older posts');
let cursor = '',
  queue = [],
  ended = false,
  page = 1;
const visible = ({ post, reason }) => !reason && !post.record.reply;

function blog(box) {
  const rest = [...box.querySelectorAll('a[hidden]')];
  rest.slice(0, SIZE).forEach((a) => (a.hidden = false));
  return rest.length > SIZE;
}

async function post(box) {
  for (let count = 0; count < SIZE; ) {
    if (!queue.length) {
      if (ended) break;
      const d = await get(
        'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=nish.ch&filter=posts_and_author_threads&limit=50' +
          (cursor && '&cursor=' + encodeURIComponent(cursor)),
      );
      queue = d.feed;
      cursor = d.cursor || '';
      ended = !cursor;
      continue;
    }
    const { post: p, reason } = queue.shift();
    const r = p.record;
    if (reason) continue;
    if (r.reply) {
      threads.add(r.reply.parent.uri);
      continue;
    }
    const media = p.embed?.media || p.embed,
      images = !p.labels?.length && media?.images;
    count++;
    box.append(
      card(
        'https://bsky.app/profile/nish.ch/post/' + p.uri.split('/').pop(),
        'card note',
        text('small', day(r.createdAt)),
        text('p', r.text),
        threads.has(p.uri) && text('b', 'Thread: read more →'),
        images &&
          el(
            'div',
            { className: 'thumbs' },
            ...images.map((i) =>
              el('img', { src: i.thumb, alt: i.alt, loading: 'lazy' }),
            ),
          ),
        media?.external && text('small', 'Link: ' + media.external.title),
        stats(p.likeCount, p.repostCount, p.replyCount),
      ),
    );
  }
  if (!box.querySelector('.note')) box.append('No posts yet.');
  return !ended || queue.some(visible);
}

async function repo(box) {
  const list = await get(
    `https://api.github.com/users/nish-ch/repos?sort=pushed&per_page=${SIZE}&page=${page}`,
  );
  page++;
  box.append(
    ...list.map((r) =>
      card(
        r.html_url,
        'card',
        text('h3', r.name),
        text('p', r.description),
        text(
          'small',
          [r.fork && 'Fork', r.language, 'Updated ' + day(r.pushed_at)]
            .filter(Boolean)
            .join(', '),
        ),
      ),
    ),
  );
  if (page == 2 && !list.length) box.append('No repos yet.');
  return list.length == SIZE;
}

async function load(k) {
  const box = $('tab-' + k);
  box.querySelector('button')?.remove();
  try {
    if (await { blog, post, repo }[k](box)) older(k);
  } catch (e) {
    button(k, 'Could not load (' + e.message + '). Tap to try again.');
  }
}

// The tab lives in the URL, so the menu also works from a blog page.
function show() {
  const hash = location.hash.slice(1),
    k = $('tab-' + hash) ? hash : 'blog';
  all('nav a').forEach((a) => a.setAttribute('aria-current', a.hash == '#' + k));
  all('section').forEach((s) => (s.hidden = s.id != 'tab-' + k));
  scrollTo(0, 0);
  if (!done.has(k)) {
    done.add(k);
    load(k);
  }
}

if ($('tab-blog').querySelector('a[hidden]')) older('blog');
addEventListener('hashchange', show);
show();
