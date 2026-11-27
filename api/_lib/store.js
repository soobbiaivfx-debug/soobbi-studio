import crypto from 'node:crypto';
import { put, list, del } from '@vercel/blob';
import { waitUntil } from '@vercel/functions';

const AUTH_SALT = 'soobbi_studio_auth_v2::';
const DEFAULT_ADMIN_HASH = '60c1bcf74faff7ea361f7839127a36be50b33a376dad51a27ceed7fd09f3ee12';
const SESSION_COOKIE = 'soobbi_admin_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

export const DEFAULT_WORKS = [
  {
    id: 'work-01',
    title: '고예일_cut_02_완성.mov',
    category: 'FILM',
    year: '2025',
    mediaType: 'video',
    description: 'a short film project for visual storytelling — analog cinema framing fused with kinetic compositing.',
    mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    posterUrl: './assets/clouds-mono.jpg',
    published: true,
  },
  {
    id: 'work-02',
    title: 'LIQUID_MONOLITH_01.jpg',
    category: '3D / VFX',
    year: '2026',
    mediaType: 'image',
    description: 'molten liquid-chrome torus sculpture suspended in brutalist obsidian architecture.',
    mediaUrl: './assets/artwork-vfx-01.jpg',
    posterUrl: './assets/artwork-vfx-01.jpg',
    published: true,
  },
  {
    id: 'work-03',
    title: 'SOOBBI_KINETIC_VFX_01.mp4',
    category: 'VFX / 3D',
    year: '2025',
    mediaType: 'video',
    description: 'experimental houdini simulation and generative ai pipeline reel.',
    mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    posterUrl: './assets/clouds-violet.jpg',
    published: true,
  },
  {
    id: 'work-04',
    title: 'PRISM_LIGHT_ARCHIVE_02.jpg',
    category: 'AI VISUAL',
    year: '2026',
    mediaType: 'image',
    description: 'generative caustics and holographic glass wave installation study in spatial daylight.',
    mediaUrl: './assets/artwork-ai-02.jpg',
    posterUrl: './assets/artwork-ai-02.jpg',
    published: true,
  },
  {
    id: 'work-05',
    title: 'SURREAL_SPACE_ARCHIVE.mov',
    category: 'MOTION',
    year: '2025',
    mediaType: 'video',
    description: 'surreal luxury fashion editorial motion graphics and spatial soundscape.',
    mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    posterUrl: './assets/clouds-violet.jpg',
    published: true,
  },
];

export const DEFAULT_ABOUT = {
  name: 'soobbi_studio',
  manifesto: '머릿속에만 있던 무드를 현실의 프레임으로. 나만의 시각 언어를 실험하는 비주얼 아카이브입니다.',
  bio: 'soobbi_studio는 AI, VFX, 3D, 영상을 넘나들며 실험적인 비주얼을 만드는 학생 크리에이터의 작업 공간입니다.\n\n거창한 형식보다 지금 내가 보고 싶은 장면에서 출발해, 생성형 AI와 3D·합성 툴을 자유롭게 섞어 나만의 무드와 리듬을 구현합니다.',
  email: 'hello@soobbi-studio.com',
  avatarUrl: '',
  socialLinks: [
    { id: 'link-ig', label: 'INSTAGRAM', url: 'https://instagram.com/' },
  ],
  disciplines: ['FILM', 'VFX', '3D', 'MOTION GRAPHIC', 'AI VISUAL', 'VISUAL STORYTELLING'],
  screenings: [
    { year: '2026 | SEOUL', title: 'AI & VFX Solo Screening' },
    { year: '2025 | TOKYO', title: 'Cinematic Motion Festival Invited Artist' },
  ],
};

export const DEFAULT_NOTES = [
  {
    id: 'note-welcome',
    type: 'notice',
    pinned: true,
    title: 'soobbi_studio 포트폴리오 아카이브 오픈 안내',
    body: '안녕하세요, soobbi_studio입니다.\n이 공간에서 새로운 작업 소식, 전시·상영 공지, 그리고 짧은 작업 노트를 꾸준히 공유할 예정입니다. 협업이나 프로젝트 문의는 CONTACT 탭을 이용해 주세요!',
    imageUrl: '',
    date: '2026. 11. 28.',
    published: true,
  },
];

function getSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.BLOB_READ_WRITE_TOKEN || 'soobbi_fallback_dev_secret';
}

export function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function hashPassword(pw) {
  return crypto.createHash('sha256').update(AUTH_SALT + String(pw ?? '')).digest('hex');
}

export function safeEqualHex(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  if (sa.length !== sb.length || sa.length === 0) return false;
  return crypto.timingSafeEqual(Buffer.from(sa, 'utf8'), Buffer.from(sb, 'utf8'));
}

export function getExpectedDefaultHash() {
  if (process.env.ADMIN_PASSWORD) {
    return hashPassword(process.env.ADMIN_PASSWORD);
  }
  return DEFAULT_ADMIN_HASH;
}

function getVaultPrefix() {
  const key = crypto
    .createHmac('sha256', getSecret())
    .update('soobbi_studio_private_vault_v1')
    .digest('hex')
    .slice(0, 28);
  return `cms/vault-${key}-`;
}

function parseCookies(request) {
  const header = request.headers.get('cookie') || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

export function createSessionCookie() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = `admin.${exp}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
  const token = `${payload}.${sig}`;
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function verifyAdminSession(request) {
  try {
    const cookies = parseCookies(request);
    const token = cookies[SESSION_COOKIE];
    if (!token) return false;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'admin') return false;
    const exp = Number(parts[1]);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
    const payload = `${parts[0]}.${parts[1]}`;
    const expectedSig = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
    return safeEqualHex(parts[2], expectedSig);
  } catch (_) {
    return false;
  }
}

function inferMediaType(url, explicit) {
  if (explicit === 'image' || explicit === 'video') return explicit;
  const u = String(url || '').toLowerCase();
  if (u.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/.test(u)) return 'image';
  return 'video';
}

export function sanitizeWorks(input) {
  if (!Array.isArray(input) || input.length === 0) return DEFAULT_WORKS;
  return input.slice(0, 120).map((w, i) => {
    const mediaUrl = String(w?.mediaUrl || w?.videoUrl || '').trim().slice(0, 2000);
    const mediaType = inferMediaType(mediaUrl, w?.mediaType);
    return {
      id: String(w?.id || `work-${Date.now()}-${i}`).slice(0, 80),
      title: String(w?.title || 'UNTITLED').trim().slice(0, 180),
      category: String(w?.category || (mediaType === 'image' ? 'IMAGE' : 'FILM')).trim().slice(0, 60),
      year: String(w?.year || '2026').trim().slice(0, 20),
      mediaType,
      description: String(w?.description || '').trim().slice(0, 1500),
      mediaUrl,
      posterUrl: String(w?.posterUrl || (mediaType === 'image' ? mediaUrl : '')).trim().slice(0, 2000),
      published: w?.published !== false,
    };
  });
}

function sanitizeExternalUrl(url) {
  const raw = String(url || '').trim().slice(0, 2000);
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(raw)) return 'https://' + raw;
  return '';
}

function sanitizeImageUrl(url) {
  const raw = String(url || '').trim().slice(0, 2000);
  if (!raw) return '';
  if (/^(https?:\/\/|\.\/|\/)/i.test(raw)) return raw;
  return '';
}

export function sanitizeAbout(input) {
  if (!input || typeof input !== 'object') return DEFAULT_ABOUT;
  const rawLinks = Array.isArray(input.socialLinks) ? input.socialLinks : DEFAULT_ABOUT.socialLinks;
  const socialLinks = rawLinks
    .slice(0, 20)
    .map((item, i) => ({
      id: String(item?.id || `link-${Date.now()}-${i}`).slice(0, 60),
      label: String(item?.label || 'LINK').trim().slice(0, 40),
      url: sanitizeExternalUrl(item?.url),
    }))
    .filter((item) => item.label && item.url);

  return {
    name: String(input.name || DEFAULT_ABOUT.name).trim().slice(0, 100),
    manifesto: String(input.manifesto || DEFAULT_ABOUT.manifesto).trim().slice(0, 600),
    bio: String(input.bio || DEFAULT_ABOUT.bio).trim().slice(0, 3000),
    email: String(input.email || DEFAULT_ABOUT.email).trim().slice(0, 160),
    avatarUrl: sanitizeImageUrl(input.avatarUrl),
    socialLinks,
    disciplines: Array.isArray(input.disciplines)
      ? input.disciplines.map((d) => String(d).trim().slice(0, 50)).filter(Boolean).slice(0, 20)
      : DEFAULT_ABOUT.disciplines,
    screenings: Array.isArray(input.screenings)
      ? input.screenings.slice(0, 20).map((s) => ({
          year: String(s?.year || '').trim().slice(0, 40),
          title: String(s?.title || '').trim().slice(0, 160),
        }))
      : DEFAULT_ABOUT.screenings,
  };
}

export function sanitizeNotes(input) {
  if (!Array.isArray(input)) return DEFAULT_NOTES;
  return input.slice(0, 100).map((n, i) => ({
    id: String(n?.id || `note-${Date.now()}-${i}`).slice(0, 80),
    type: n?.type === 'notice' ? 'notice' : 'post',
    pinned: Boolean(n?.pinned),
    title: String(n?.title || 'UNTITLED').trim().slice(0, 180),
    body: String(n?.body || '').trim().slice(0, 5000),
    imageUrl: sanitizeImageUrl(n?.imageUrl),
    date: String(n?.date || new Date().toLocaleDateString('ko-KR')).trim().slice(0, 40),
    published: n?.published !== false,
  }));
}

async function readLatestJsonByPrefix(prefix) {
  if (!isBlobConfigured()) return null;
  const { blobs } = await list({ prefix });
  if (!blobs || blobs.length === 0) return null;
  blobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  const res = await fetch(blobs[0].url, { cache: 'no-store' });
  if (!res.ok) return null;
  return await res.json();
}

async function writeSnapshotJson(prefix, data) {
  if (!isBlobConfigured()) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured on this Vercel project.');
  }
  const pathname = `${prefix}${Date.now()}.json`;
  const saved = await put(pathname, JSON.stringify(data), {
    access: 'public',
    addRandomSuffix: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });

  waitUntil(
    (async () => {
      try {
        const { blobs } = await list({ prefix });
        blobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        const stale = blobs.slice(2).map((b) => b.url);
        if (stale.length > 0) await del(stale);
      } catch (err) {
        console.error('Snapshot cleanup failed:', err);
      }
    })()
  );

  return saved;
}

export async function readPublicState() {
  const stored = await readLatestJsonByPrefix('cms/public-state-');
  return {
    works: stored?.works ? sanitizeWorks(stored.works) : DEFAULT_WORKS,
    about: stored?.about ? sanitizeAbout(stored.about) : DEFAULT_ABOUT,
    notes: Array.isArray(stored?.notes) ? sanitizeNotes(stored.notes) : DEFAULT_NOTES,
    updatedAt: stored?.updatedAt || null,
  };
}

export async function writePublicState({ works, about, notes }) {
  const current = await readPublicState();
  const next = {
    works: works !== undefined ? sanitizeWorks(works) : current.works,
    about: about !== undefined ? sanitizeAbout(about) : current.about,
    notes: notes !== undefined ? sanitizeNotes(notes) : current.notes,
    updatedAt: new Date().toISOString(),
  };
  await writeSnapshotJson('cms/public-state-', next);
  return next;
}

export async function readVaultState() {
  const stored = await readLatestJsonByPrefix(getVaultPrefix());
  return {
    messages: Array.isArray(stored?.messages) ? stored.messages : [],
    adminHash: typeof stored?.adminHash === 'string' && stored.adminHash.length === 64 ? stored.adminHash : null,
  };
}

export async function writeVaultState(patch) {
  const current = await readVaultState();
  const next = {
    messages: Array.isArray(patch.messages) ? patch.messages.slice(0, 200) : current.messages,
    adminHash: patch.adminHash !== undefined ? patch.adminHash : current.adminHash,
    updatedAt: new Date().toISOString(),
  };
  await writeSnapshotJson(getVaultPrefix(), next);
  return next;
}

export function isManagedBlobUrl(url) {
  try {
    const parsed = new URL(String(url || ''));
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('.public.blob.vercel-storage.com');
  } catch (_) {
    return false;
  }
}
