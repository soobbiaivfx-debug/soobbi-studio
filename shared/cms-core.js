/**
 * soobbi_studio — Shared Core CMS, Vercel Blob Cloud Persistence + IndexedDB Offline Fallback,
 * Server-Verified Admin Auth, Safe Rendering, and Smooth Intro Controller.
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    works: 'soobbi_works_v20',
    about: 'soobbi_about_v20',
    notes: 'soobbi_notes_v21',
    messages: 'soobbi_messages_v20',
    adminPw: 'soobbi_admin_hash_v21',
  };

  const DEFAULT_WORKS = [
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

  const DEFAULT_ABOUT = {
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

  const DEFAULT_NOTES = [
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

  let cloudMode = false;
  let adminAuthenticated = false;

  // --- SECURITY HELPERS ---
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    const trimmed = String(url ?? '').trim();
    if (!trimmed) return '';
    if (/^(https?:|blob:|data:(image|video)\/|\.\/|\.\.\/|\/|idb:\/\/)/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function inferMediaType(url, explicitType) {
    if (explicitType === 'image' || explicitType === 'video') return explicitType;
    const u = String(url || '').toLowerCase();
    if (u.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/.test(u)) {
      return 'image';
    }
    return 'video';
  }

  function formatIndex(idx) {
    return String(idx + 1).padStart(2, '0');
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function canUseCloudApi() {
    return typeof global.fetch === 'function' && /^https?:$/i.test(global.location?.protocol || '');
  }

  // --- INDEXEDDB FALLBACK (ONLY FOR LOCAL/OFFLINE PREVIEW) ---
  const DB_NAME = 'soobbi_studio_media_db';
  const STORE_NAME = 'media_files';
  const blobUrlCache = new Map();

  function openMediaDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      try {
        const req = global.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('DB open failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function saveMediaFileLocal(file) {
    const detectedType = file.type && file.type.startsWith('image/') ? 'image' : 'video';
    const mediaKey = 'idb://media-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const liveBlobUrl = URL.createObjectURL(file);
    try {
      const db = await openMediaDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({ blob: file, name: file.name, type: file.type, mediaType: detectedType }, mediaKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      blobUrlCache.set(mediaKey, liveBlobUrl);
      return { url: mediaKey, resolvedUrl: liveBlobUrl, mediaType: detectedType, persistent: true, cloud: false };
    } catch (_) {
      return { url: liveBlobUrl, resolvedUrl: liveBlobUrl, mediaType: detectedType, persistent: false, cloud: false };
    }
  }

  async function saveMediaFile(file) {
    const detectedType = file.type && file.type.startsWith('image/') ? 'image' : 'video';
    if (!cloudMode) {
      return saveMediaFileLocal(file);
    }

    const safeName = String(file.name || 'media')
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/^_+/, '') || 'media';
    const targetPath = `media/${Date.now()}-${safeName}`;

    // Primary path: direct browser-to-Vercel-Blob upload (supports large videos up to 500 MB)
    try {
      const blobClient = await import('https://esm.sh/@vercel/blob@2.3.1/client');
      const uploaded = await blobClient.upload(targetPath, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        multipart: file.size > 5 * 1024 * 1024,
      });
      return {
        url: uploaded.url,
        resolvedUrl: uploaded.url,
        mediaType: detectedType,
        persistent: true,
        cloud: true,
      };
    } catch (clientErr) {
      // Fallback for smaller files (<= 4 MB) via direct streaming PUT /api/upload
      if (file.size <= 4 * 1024 * 1024) {
        const res = await fetch('/api/upload?filename=' + encodeURIComponent(safeName), {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          throw new Error(data.error || '클라우드 업로드에 실패했습니다.');
        }
        return {
          url: data.url,
          resolvedUrl: data.url,
          mediaType: detectedType,
          persistent: true,
          cloud: true,
        };
      }
      throw new Error(clientErr?.message || '대용량 클라우드 업로드에 실패했습니다.');
    }
  }

  async function resolveMediaUrl(url) {
    const safe = sanitizeUrl(url);
    if (!safe.startsWith('idb://')) return safe;
    if (blobUrlCache.has(safe)) return blobUrlCache.get(safe);
    try {
      const db = await openMediaDB();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(safe);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (record && record.blob) {
        const objUrl = URL.createObjectURL(record.blob);
        blobUrlCache.set(safe, objUrl);
        return objUrl;
      }
    } catch (_) {}
    return '';
  }

  async function deleteMediaFile(url) {
    const raw = String(url || '');
    if (cloudMode && raw.includes('.public.blob.vercel-storage.com')) {
      try {
        await fetch('/api/media-delete', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: raw }),
        });
      } catch (_) {}
      return;
    }
    if (!raw.startsWith('idb://')) return;
    if (blobUrlCache.has(raw)) {
      try { URL.revokeObjectURL(blobUrlCache.get(raw)); } catch (_) {}
      blobUrlCache.delete(raw);
    }
    try {
      const db = await openMediaDB();
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(raw);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  // --- STATE MANAGEMENT (CLOUD FIRST + LOCAL FALLBACK) ---
  function normalizeWork(w) {
    const url = w.mediaUrl || w.videoUrl || '';
    const mediaType = inferMediaType(url, w.mediaType);
    return {
      id: w.id || 'work-' + Date.now(),
      title: String(w.title || 'UNTITLED'),
      category: String(w.category || (mediaType === 'image' ? 'IMAGE' : 'FILM')),
      year: String(w.year || '2026'),
      mediaType,
      description: String(w.description || ''),
      mediaUrl: url,
      posterUrl: w.posterUrl || (mediaType === 'image' ? url : ''),
      published: w.published !== false,
    };
  }

  function normalizeNote(n) {
    return {
      id: n.id || 'note-' + Date.now(),
      type: n.type === 'notice' ? 'notice' : 'post',
      pinned: Boolean(n.pinned),
      title: String(n.title || 'UNTITLED'),
      body: String(n.body || ''),
      imageUrl: String(n.imageUrl || ''),
      date: String(n.date || new Date().toLocaleDateString('ko-KR')),
      published: n.published !== false,
    };
  }

  async function loadAllState() {
    let works = clone(DEFAULT_WORKS);
    let about = clone(DEFAULT_ABOUT);
    let notes = clone(DEFAULT_NOTES);
    let messages = [];
    const resolvedMap = {};

    if (canUseCloudApi()) {
      try {
        const res = await fetch('/api/state', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.cloudEnabled) {
            cloudMode = true;
            adminAuthenticated = Boolean(data.isAdmin);
            if (Array.isArray(data.works) && data.works.length > 0) {
              works = data.works.map(normalizeWork);
            }
            if (data.about && typeof data.about === 'object') {
              about = Object.assign(clone(DEFAULT_ABOUT), data.about);
              if (!Array.isArray(about.socialLinks)) about.socialLinks = clone(DEFAULT_ABOUT.socialLinks);
            }
            if (Array.isArray(data.notes)) {
              notes = data.notes.map(normalizeNote);
            }
            if (adminAuthenticated) {
              messages = await loadMessages();
            }
            return { works, about, notes, messages, resolvedMap, cloudMode: true, isAdmin: adminAuthenticated };
          }
        }
      } catch (_) {
        // Fall back smoothly to local storage if running locally without /api
      }
    }

    cloudMode = false;
    try {
      const sw = localStorage.getItem(STORAGE_KEYS.works);
      const sa = localStorage.getItem(STORAGE_KEYS.about);
      const sn = localStorage.getItem(STORAGE_KEYS.notes);
      const sm = localStorage.getItem(STORAGE_KEYS.messages);
      if (sw) works = JSON.parse(sw).map(normalizeWork);
      if (sa) {
        about = Object.assign(clone(DEFAULT_ABOUT), JSON.parse(sa));
        if (!Array.isArray(about.socialLinks)) about.socialLinks = clone(DEFAULT_ABOUT.socialLinks);
      }
      if (sn) notes = JSON.parse(sn).map(normalizeNote);
      if (sm) messages = JSON.parse(sm);
    } catch (_) {}

    for (const w of works) {
      if (w.mediaUrl && w.mediaUrl.startsWith('idb://')) {
        resolvedMap[w.mediaUrl] = await resolveMediaUrl(w.mediaUrl);
      }
    }
    if (about.avatarUrl && about.avatarUrl.startsWith('idb://')) {
      resolvedMap[about.avatarUrl] = await resolveMediaUrl(about.avatarUrl);
    }
    for (const n of notes) {
      if (n.imageUrl && n.imageUrl.startsWith('idb://')) {
        resolvedMap[n.imageUrl] = await resolveMediaUrl(n.imageUrl);
      }
    }
    return { works, about, notes, messages, resolvedMap, cloudMode: false, isAdmin: false };
  }

  function getPlayableUrl(w, resolvedMap) {
    const raw = sanitizeUrl(w.mediaUrl || w.videoUrl || '');
    if (raw.startsWith('idb://')) {
      return (resolvedMap && resolvedMap[raw]) || blobUrlCache.get(raw) || '';
    }
    return raw;
  }

  async function saveWorks(works) {
    if (cloudMode) {
      const res = await fetch('/api/state', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ works }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '클라우드 저장에 실패했습니다. 다시 로그인해 주세요.');
      }
      return data;
    }
    try { localStorage.setItem(STORAGE_KEYS.works, JSON.stringify(works)); } catch (_) {}
    return { ok: true };
  }

  async function saveAbout(about) {
    if (cloudMode) {
      const res = await fetch('/api/state', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ about }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '작가 정보 클라우드 저장에 실패했습니다.');
      }
      return data;
    }
    try { localStorage.setItem(STORAGE_KEYS.about, JSON.stringify(about)); } catch (_) {}
    return { ok: true };
  }

  async function saveNotes(notes) {
    if (cloudMode) {
      const res = await fetch('/api/state', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '공지 및 게시물 클라우드 저장에 실패했습니다.');
      }
      return data;
    }
    try { localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes)); } catch (_) {}
    return { ok: true };
  }

  async function loadMessages() {
    if (!cloudMode) {
      try {
        const sm = localStorage.getItem(STORAGE_KEYS.messages);
        return sm ? JSON.parse(sm) : [];
      } catch (_) {
        return [];
      }
    }
    try {
      const res = await fetch('/api/messages', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.messages) ? data.messages : [];
    } catch (_) {
      return [];
    }
  }

  async function submitMessage(payload) {
    if (cloudMode) {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '메세지 전송에 실패했습니다.');
      return data.message;
    }
    const msg = Object.assign({ id: 'msg-' + Date.now(), date: new Date().toLocaleDateString('ko-KR') }, payload);
    const list = await loadMessages();
    list.unshift(msg);
    try { localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(list)); } catch (_) {}
    return msg;
  }

  async function deleteMessageRemote(id, currentList) {
    if (cloudMode) {
      const res = await fetch('/api/messages?id=' + encodeURIComponent(id), {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '메세지 삭제에 실패했습니다.');
      return data.messages || [];
    }
    const next = (currentList || []).filter((x) => x.id !== id);
    try { localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(next)); } catch (_) {}
    return next;
  }

  function saveMessages(messages) {
    try { localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages)); } catch (_) {}
  }

  // --- OFFLINE SHA-256 FALLBACK + SERVER AUTH ---
  const AUTH_SALT = 'soobbi_studio_auth_v2::';
  const ADMIN_HASH = '60c1bcf74faff7ea361f7839127a36be50b33a376dad51a27ceed7fd09f3ee12';

  function sha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str ?? ''));
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(padLen);
    msg.set(bytes);
    msg[bytes.length] = 0x80;
    const view = new DataView(msg.buffer);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen - 4, bitLen >>> 0, false);
    const W = new Uint32Array(64);
    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^ ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^ (W[i - 15] >>> 3);
        const s1 = ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^ ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  function verifyAdminPassword(pw) {
    const candidate = sha256Hex(AUTH_SALT + String(pw ?? ''));
    let customHash = null;
    try { customHash = localStorage.getItem(STORAGE_KEYS.adminPw); } catch (_) {}
    if (customHash) return candidate === customHash;
    return candidate === ADMIN_HASH;
  }

  async function verifyAdminPasswordAsync(pw) {
    if (cloudMode) {
      const res = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pw }),
      });
      if (res.ok) {
        adminAuthenticated = true;
        return true;
      }
      return false;
    }
    const ok = verifyAdminPassword(pw);
    adminAuthenticated = ok;
    return ok;
  }

  async function checkAdminSession() {
    if (!cloudMode) return adminAuthenticated;
    try {
      const res = await fetch('/api/auth', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return false;
      const data = await res.json();
      adminAuthenticated = Boolean(data.authenticated);
      return adminAuthenticated;
    } catch (_) {
      return false;
    }
  }

  async function logoutAdminSession() {
    adminAuthenticated = false;
    if (cloudMode) {
      try {
        await fetch('/api/auth', { method: 'DELETE', credentials: 'same-origin' });
      } catch (_) {}
    }
  }

  function updateAdminPassword(newPw) {
    const trimmed = String(newPw || '').trim();
    if (trimmed.length < 4) return false;
    try {
      localStorage.setItem(STORAGE_KEYS.adminPw, sha256Hex(AUTH_SALT + trimmed));
      return true;
    } catch (_) {
      return false;
    }
  }

  async function updateAdminPasswordAsync(newPw) {
    const trimmed = String(newPw || '').trim();
    if (trimmed.length < 4) return false;
    if (cloudMode) {
      const res = await fetch('/api/auth', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: trimmed }),
      });
      return res.ok;
    }
    return updateAdminPassword(trimmed);
  }

  function exportBackup(works, about, notes) {
    const payload = {
      studio: 'soobbi_studio',
      exportedAt: new Date().toISOString(),
      works,
      about,
      notes: notes || [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'soobbi_studio_backup_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // --- BULLETPROOF 60FPS HOLD / TAP / CLICK / ENTER INTRO CONTROLLER ---
  function createIntroController(options) {
    const {
      holdButton,
      skipButton,
      durationMs = 750,
      onProgress,
      onComplete,
    } = options;

    let active = true;
    let holding = false;
    let autoCompleting = false;
    let progress = 0;
    let lastTs = 0;
    let rafId = 0;
    let keyDownAt = 0;
    let spaceHeld = false;
    let finishedAt = 0;

    function pinTopImmediate() {
      const html = document.documentElement;
      const prevBehavior = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      html.scrollTop = 0;
      document.body.scrollTop = 0;
      requestAnimationFrame(() => {
        window.scrollTo(0, 0);
        html.scrollTop = 0;
        html.style.scrollBehavior = prevBehavior;
      });
    }

    function tick(ts) {
      if (!active) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(64, ts - lastTs);
      lastTs = ts;

      if (autoCompleting) {
        progress = Math.min(100, progress + (dt / 220) * 100);
      } else if (holding) {
        progress = Math.min(100, progress + (dt / durationMs) * 100);
      } else if (progress > 0) {
        progress = Math.max(0, progress - (dt / 280) * 100);
      }

      if (onProgress) onProgress(progress, holding || autoCompleting);

      if (progress >= 100) {
        finish();
        return;
      }

      if (holding || autoCompleting || progress > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
        lastTs = 0;
      }
    }

    function startHold() {
      if (!active || holding || autoCompleting) return;
      holding = true;
      lastTs = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function triggerSmoothEnter() {
      if (!active || autoCompleting) return;
      autoCompleting = true;
      holding = false;
      lastTs = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function stopHold() {
      if (!active || !holding || autoCompleting) return;
      holding = false;
      lastTs = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function finish() {
      if (!active) return;
      active = false;
      holding = false;
      autoCompleting = false;
      finishedAt = performance.now();
      if (rafId) cancelAnimationFrame(rafId);
      progress = 100;
      if (holdButton && typeof holdButton.blur === 'function') {
        try { holdButton.blur(); } catch (_) {}
      }
      if (onProgress) onProgress(100, false);
      if (onComplete) onComplete();
      pinTopImmediate();
      setTimeout(pinTopImmediate, 80);
      setTimeout(pinTopImmediate, 250);
    }

    if (holdButton) {
      holdButton.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        startHold();
      });
      holdButton.addEventListener('click', (e) => {
        e.preventDefault();
        triggerSmoothEnter();
      });
      try { holdButton.focus({ preventScroll: true }); } catch (_) {}
    }

    if (skipButton) {
      skipButton.addEventListener('click', (e) => {
        e.preventDefault();
        finish();
      });
    }

    global.addEventListener('pointerup', stopHold);
    global.addEventListener('pointercancel', stopHold);

    function isSpaceEvent(e) {
      return e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar' || e.keyCode === 32;
    }

    global.addEventListener('keydown', (e) => {
      if (isSpaceEvent(e)) {
        const withinGrace = !active && (spaceHeld || (performance.now() - finishedAt < 650));
        if (active || withinGrace) {
          e.preventDefault();
          e.stopPropagation();
          if (active && !e.repeat) {
            spaceHeld = true;
            keyDownAt = performance.now();
            startHold();
          }
          if (!active) pinTopImmediate();
        }
        return;
      }
      if (!active) return;
      if (e.key === 'Enter' || e.key === 'Escape' || e.keyCode === 13 || e.keyCode === 27) {
        e.preventDefault();
        triggerSmoothEnter();
      }
    }, true);

    global.addEventListener('keyup', (e) => {
      if (isSpaceEvent(e)) {
        const wasSpaceHeld = spaceHeld;
        spaceHeld = false;
        if (active) {
          e.preventDefault();
          const heldMs = performance.now() - keyDownAt;
          if (heldMs < 320 || progress >= 35) {
            triggerSmoothEnter();
          } else {
            stopHold();
          }
        } else if (wasSpaceHeld || (performance.now() - finishedAt < 750)) {
          e.preventDefault();
          pinTopImmediate();
        }
      }
    }, true);

    return {
      finish,
      triggerSmoothEnter,
      isActive: () => active,
    };
  }

  // --- AUTOPLAY VIDEOS ON VIEWPORT INTERSECTION ---
  function observeVideos(rootEl) {
    if (!rootEl || !('IntersectionObserver' in global)) return null;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting) {
            const p = video.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.2 }
    );
    rootEl.querySelectorAll('video[data-autoplay-visible]').forEach((v) => observer.observe(v));
    return observer;
  }

  global.SoobbiCore = {
    DEFAULT_WORKS,
    DEFAULT_ABOUT,
    DEFAULT_NOTES,
    escapeHtml,
    sanitizeUrl,
    inferMediaType,
    formatIndex,
    saveMediaFile,
    resolveMediaUrl,
    deleteMediaFile,
    loadAllState,
    getPlayableUrl,
    saveWorks,
    saveAbout,
    saveNotes,
    saveMessages,
    loadMessages,
    submitMessage,
    deleteMessageRemote,
    verifyAdminPassword,
    verifyAdminPasswordAsync,
    checkAdminSession,
    logoutAdminSession,
    updateAdminPassword,
    updateAdminPasswordAsync,
    exportBackup,
    createIntroController,
    observeVideos,
    clone,
    isCloudMode: () => cloudMode,
  };
})(window);
