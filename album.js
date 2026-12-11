// 미사 단골집 — 사진앨범 · 회원 로그인 화면 (app.js 에서 공통 도구를 받아 사용)
let ctx; // { api, esc, $, view, getMeta, loadMeta, apiUrl, photoBox }
export function initAlbum(c) { ctx = c; }

// 비동기 응답이 오는 사이 다른 화면으로 이동했는지 확인
const stillOn = h => location.hash === h;

export const CAT = { regular: '정기라운딩', flash: '번개', screen: '스크린', daily: '일상' };
const MAX_PHOTOS = 20;

// Lucide 라인 아이콘 (ISC License)
const P = {
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  imagePlus: '<path d="M16 5h6"/><path d="M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  comment: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
  zoomIn: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>',
  zoomOut: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
};
export const icon = (n, size = 20, cls = '') => `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

const fmtDate = iso => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)).replace(/\.\s?/g, '.').replace(/\.$/, '');
function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}일 전`;
  return fmtDate(iso);
}
export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400);
}
const avatar = (a, cls = 'av') => a.photo ? `<span class="${cls}"><img src="${ctx.esc(ctx.apiUrl(a.photo))}" alt="" loading="lazy"></span>` : `<span class="${cls} empty">${ctx.esc((a.name || '?').slice(-2))}</span>`;
const isLoginErr = e => e.status === 401 && /LOGIN_REQUIRED/.test(e.message);
function loginGate(next, text = '사진앨범은 미사 단골집 회원 전용 공간이에요.') {
  const { esc } = ctx;
  return `<div class="al-gate">${icon('imagePlus', 30)}<p>${esc(text)}</p><a class="al-btn" href="#/login?next=${encodeURIComponent(next)}">본인 확인하기</a></div>`;
}

// ───────────────── 회원 로그인 (이름 + 비밀번호 → 첫 로그인 시 본인 비밀번호 설정)
export function renderLogin(params) {
  const { esc, $, view, api, loadMeta } = ctx;
  const next = params.get('next') || '/my';
  const go = () => { location.hash = '#' + (next.startsWith('/') ? next : '/'); };
  document.title = '본인 확인 | 미사 단골집';
  const cur = ctx.getMeta()?.me;
  if (cur && !cur.must_change) { location.replace('#' + (next.startsWith('/') ? next : '/')); return; }
  view.innerHTML = `<section class="login">
    <div class="eyebrow">MEMBERS ONLY</div><h2>본인 확인</h2>
    <p class="login-desc">이름과 비밀번호를 입력해 주세요. 처음이라면 운영진이 공지한 <b>초기 비밀번호</b>로 들어온 뒤 본인 비밀번호를 정하게 됩니다.</p>
    <form id="loginForm" class="login-form">
      <label for="lgName">이름</label><input id="lgName" required autocomplete="username" placeholder="본인 이름">
      <label for="lgPw">비밀번호</label><input id="lgPw" type="password" required autocomplete="current-password">
      <p class="dlg-err" role="alert"></p><button>확인 <span>→</span></button>
    </form>
    <p class="note">비밀번호를 잊었다면 운영진에게 초기화를 요청하세요.</p></section>`;
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('.dlg-err', view), btn = $('#loginForm button');
    err.textContent = ''; btn.disabled = true;
    try {
      const { results } = await api(`/search?q=${encodeURIComponent($('#lgName').value.trim())}`);
      if (!results.length) throw new Error('등록된 회원을 찾을 수 없습니다. 이름을 확인해 주세요.');
      if (results.length > 1) throw new Error('같은 이름의 회원이 있어요. 홈에서 이름 검색 → 내 프로필의 ‘프로필 수정’으로 본인 확인해 주세요.');
      const r = await api('/session/member', { method: 'POST', body: { member_id: results[0].id, password: $('#lgPw').value } });
      await loadMeta();
      if (!r.must_change) { toast(`${results[0].name} 님, 반가워요.`); return go(); }
      $('#loginForm').outerHTML = `<form id="setPwForm" class="login-form">
        <p class="login-desc">초기 비밀번호로 확인되었어요. 다른 사람이 쓰지 못하도록 <b>${esc(results[0].name)}</b> 님만 아는 비밀번호로 바꿔 주세요.</p>
        <label for="np1">새 비밀번호 (4자 이상)</label><input id="np1" type="password" required minlength="4" maxlength="64" autocomplete="new-password">
        <label for="np2">새 비밀번호 확인</label><input id="np2" type="password" required minlength="4" maxlength="64" autocomplete="new-password">
        <p class="dlg-err" role="alert"></p><button>저장하고 계속 <span>✓</span></button></form>`;
      $('#setPwForm').onsubmit = async ev => {
        ev.preventDefault();
        const er = $('#setPwForm .dlg-err');
        if ($('#np1').value !== $('#np2').value) { er.textContent = '새 비밀번호가 서로 다릅니다.'; return; }
        try { await api('/me/password', { method: 'POST', body: { password: $('#np1').value } }); await loadMeta(); toast('비밀번호를 저장했어요.'); go(); }
        catch (x) { er.textContent = x.message; }
      };
    } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
  };
}

// ───────────────── 앨범 목록
let listCache = null; // { key, posts, more, offset, filterMember, scrollY } — 상세에서 돌아올 때 위치 유지
export function rememberAlbumScroll() { if (listCache) listCache.scrollY = window.scrollY; }

export async function renderAlbum(params) {
  const { esc, $, view, api } = ctx;
  const cat = CAT[params.get('cat')] ? params.get('cat') : '';
  const sort = ['popular', 'oldest'].includes(params.get('sort')) ? params.get('sort') : 'latest';
  const member = params.get('member') || '';
  const key = `${cat}|${sort}|${member}`;
  document.title = '사진앨범 | 미사 단골집';
  const qs = o => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ cat, sort, member, ...o })) if (v && !(k === 'sort' && v === 'latest')) p.set(k, v); const s = p.toString(); return `#/album${s ? `?${s}` : ''}`; };
  view.innerHTML = `<section class="album">
    <header class="al-head">
      <div><div class="eyebrow">OUR MOMENTS</div><h2>우리의 순간들</h2><p class="al-sub">함께한 라운드, 함께한 사람들.</p></div>
      <a class="al-btn" href="#/album/new">${icon('camera', 18)}<span>사진 올리기</span></a>
    </header>
    <div id="alMemberBar"></div>
    <div class="al-tools">
      <div class="al-chips" role="tablist" aria-label="카테고리">${[['', '전체'], ...Object.entries(CAT)].map(([k, v]) => `<a role="tab" href="${qs({ cat: k })}" aria-selected="${k === cat}">${v}</a>`).join('')}</div>
      <label class="al-sort"><span class="sr">정렬</span><select id="alSort"><option value="latest">최신순</option><option value="popular">인기순</option><option value="oldest">오래된 순</option></select></label>
    </div>
    <div id="alGrid" class="al-grid">${'<div class="al-card skel"><div class="al-ph"></div><p></p><p></p></div>'.repeat(6)}</div>
    <div id="alMore" class="al-more"></div>
  </section>`;
  $('#alSort').value = sort;
  $('#alSort').onchange = e => { location.hash = qs({ sort: e.target.value }); };

  const grid = $('#alGrid'), moreEl = $('#alMore');
  const showMemberBar = fm => { $('#alMemberBar').innerHTML = fm ? `<div class="al-member">${avatar(fm)}<span><b>${esc(fm.name)}</b> 님이 올린 사진</span><a href="${qs({ member: '' })}">전체 보기</a></div>` : ''; };
  const draw = () => {
    const c = listCache;
    showMemberBar(c.filterMember);
    if (!c.posts.length) {
      grid.className = 'al-grid';
      grid.innerHTML = `<div class="al-empty">${icon('imagePlus', 34)}<p><b>아직 기록된 추억이 없어요.</b><br>단골집의 첫 번째 순간을 남겨주세요.</p><a class="al-btn" href="#/album/new">${icon('camera', 18)}<span>사진 올리기</span></a></div>`;
      moreEl.innerHTML = ''; return;
    }
    const heroFirst = sort === 'latest';
    grid.className = 'al-grid';
    grid.innerHTML = c.posts.map((p, i) => card(p, heroFirst && i === 0)).join('');
    moreEl.innerHTML = c.more ? '<div class="al-sentinel">불러오는 중…</div>' : '';
    if (c.more) observeMore();
  };
  let io;
  const observeMore = () => {
    io?.disconnect();
    const s = $('.al-sentinel', moreEl); if (!s) return;
    io = new IntersectionObserver(async ents => {
      if (!ents.some(x => x.isIntersecting) || listCache.loading) return;
      listCache.loading = true;
      try {
        const r = await api(`/album/posts?${new URLSearchParams({ category: cat, sort, member, offset: listCache.offset })}`);
        listCache.posts.push(...r.posts); listCache.more = r.more; listCache.offset = r.next_offset;
        grid.insertAdjacentHTML('beforeend', r.posts.map(p => card(p, false)).join(''));
        if (!r.more) { io.disconnect(); moreEl.innerHTML = ''; }
      } catch (x) { moreEl.innerHTML = `<p class="muted">${esc(x.message)}</p>`; io.disconnect(); }
      listCache.loading = false;
    }, { rootMargin: '600px' });
    io.observe(s);
  };

  if (listCache?.key === key && listCache.posts) { draw(); requestAnimationFrame(() => window.scrollTo(0, listCache.scrollY || 0)); return; }
  const here = location.hash;
  try {
    const r = await api(`/album/posts?${new URLSearchParams({ category: cat, sort, member })}`);
    if (!stillOn(here)) return;
    listCache = { key, posts: r.posts, more: r.more, offset: r.next_offset, filterMember: r.filter_member, scrollY: 0 };
    draw();
  } catch (x) {
    if (!stillOn(here)) return;
    if (isLoginErr(x)) { $('.album').innerHTML = loginGate(location.hash.slice(1)); return; }
    grid.innerHTML = `<p class="muted">${esc(x.message)}</p>`;
  }
}

function card(p, hero) {
  const { esc } = ctx;
  const ratio = p.cover?.width && p.cover?.height ? p.cover.width / p.cover.height : 1;
  const img = p.cover?.url
    ? `<img src="${esc(p.cover.url)}"${hero && p.cover.full ? ` srcset="${esc(p.cover.url)} 600w, ${esc(p.cover.full)} 1920w" sizes="(min-width:1080px) 1040px, 100vw"` : ''} alt="${esc(p.title)}" loading="lazy" decoding="async" onload="this.parentNode.classList.add('ok')" onerror="this.parentNode.classList.add('err')" style="object-position:center ${hero ? '62%' : (ratio > 1 ? '50%' : '40%')}">`
    : '';
  return `<a class="al-card${hero ? ' al-lead' : ''}" href="#/album/${esc(p.id)}">
    <div class="al-ph">${img}${p.photo_count > 1 ? `<span class="al-multi" aria-label="사진 ${p.photo_count}장">${icon('copy', 14)}${p.photo_count}</span>` : ''}
      ${hero ? `<div class="al-hero-cap"><span class="al-cat">${CAT[p.category]}</span><h3>${esc(p.title)}</h3><p>${esc(p.author.name)} · ${fmtDate(p.created_at)}</p></div>` : ''}</div>
    ${hero ? '' : `<div class="al-meta"><span class="al-cat">${CAT[p.category]}</span><h3>${esc(p.title)}</h3><p>${esc(p.author.name)} · ${fmtDate(p.created_at)}</p></div>`}
    <div class="al-counts"><span class="${p.liked ? 'on' : ''}">${icon('heart', 14)}${p.like_count}</span><span>${icon('comment', 14)}${p.comment_count}</span></div>
  </a>`;
}

// ───────────────── 사진 등록
let draft = null; // 업로드 실패 시에도 입력값 유지: { items:[{id, full, thumb, w, h, url}], category, title, content, postId, uploaded }
export const albumFormDirty = () => Boolean(draft && !draft.done && (draft.items.length || draft.title || draft.content));
export function clearDraft() { if (draft) draft.items.forEach(i => URL.revokeObjectURL(i.url)); draft = null; }

async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    return await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error(/heic|heif/i.test(file.type + file.name)
        ? 'HEIC 사진을 이 브라우저에서 열 수 없어요. 사진 앱에서 JPG로 내보내거나, 설정 > 카메라 > 포맷 > ‘높은 호환성’을 사용해 주세요.'
        : `‘${file.name}’ 사진을 열 수 없어요. JPG·PNG·WebP 사진을 선택해 주세요.`));
      img.src = URL.createObjectURL(file);
    });
  }
}
function encode(src, maxSide, q) {
  const s = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); // 캔버스 재인코딩 → EXIF·GPS 제거, 방향 보정 반영
  const blob = (type, quality) => new Promise(r => c.toBlob(r, type, quality));
  return blob('image/webp', q).then(b => (b && b.type === 'image/webp' ? b : blob('image/jpeg', Math.min(0.88, q + 0.03)))).then(b => ({ blob: b, w: c.width, h: c.height }));
}
async function prepare(file) {
  const src = await decode(file);
  const full = await encode(src, 1920, 0.82), thumb = await encode(src, 600, 0.8);
  src.close?.();
  return { id: Math.random().toString(36).slice(2), full: full.blob, thumb: thumb.blob, w: full.w, h: full.h, url: URL.createObjectURL(thumb.blob) };
}

export function renderAlbumNew() {
  const { esc, $, view, getMeta } = ctx;
  const me = getMeta()?.me;
  document.title = '새로운 추억 남기기 | 미사 단골집';
  if (!me || me.must_change) { view.innerHTML = `<section class="album">${loginGate('/album/new', '사진은 본인 확인한 회원만 올릴 수 있어요.')}</section>`; return; }
  if (!draft || draft.done) draft = { items: [], category: '', title: '', content: '', postId: null, uploaded: 0 };
  view.innerHTML = `<section class="al-new">
    <header class="al-bar"><a href="#/album" class="al-ico" aria-label="닫기">${icon('x', 22)}</a><h2>새로운 추억 남기기</h2><span></span></header>
    <label class="al-drop" id="alDrop">${icon('imagePlus', 30)}<b>사진 추가하기</b><small>한 번에 최대 ${MAX_PHOTOS}장</small>
      <input type="file" id="alFiles" accept="image/*" multiple hidden></label>
    <p class="al-hint" id="alPrepMsg" role="status"></p>
    <ol class="al-previews" id="alPreviews"></ol>
    <form id="alForm" class="al-form" novalidate>
      <div class="al-field"><span class="al-label">작성자</span><div class="al-author">${esc(me.name)}</div></div>
      <div class="al-field"><span class="al-label">카테고리 <em>필수</em></span>
        <div class="al-chips pick" role="radiogroup">${Object.entries(CAT).map(([k, v]) => `<button type="button" role="radio" data-cat="${k}" aria-checked="${draft.category === k}">${v}</button>`).join('')}</div></div>
      <div class="al-field"><label class="al-label" for="alTitle">제목 <em>필수</em></label>
        <input id="alTitle" maxlength="50" placeholder="오늘의 추억에 제목을 붙여주세요." value="${esc(draft.title)}" autocomplete="off"><div class="counter"><span id="alTitleN">0</span> / 50</div></div>
      <div class="al-field"><label class="al-label" for="alContent">내용</label>
        <textarea id="alContent" maxlength="1000" rows="4" placeholder="함께했던 순간을 자유롭게 남겨주세요.">${esc(draft.content)}</textarea><div class="counter"><span id="alContentN">0</span> / 1000</div></div>
      <p class="dlg-err" id="alErr" role="alert"></p>
      <div class="al-progress" id="alProg" hidden><div><i></i></div><span></span></div>
      <div class="al-submit"><button id="alSubmit">사진 등록하기</button></div>
    </form></section>`;
  const prev = $('#alPreviews'), err = $('#alErr');
  const drawPreviews = () => {
    prev.innerHTML = draft.items.map((it, i) => `<li data-i="${i}"><img src="${it.url}" alt="${i + 1}번째 사진">${i === 0 ? '<span class="al-cover">대표</span>' : `<button type="button" class="al-mk" data-cover="${i}">대표로</button>`}
      <div class="al-pv-tools"><button type="button" data-mv="${i}" data-d="-1" aria-label="앞으로" ${i === 0 ? 'disabled' : ''}>${icon('left', 16)}</button><button type="button" data-mv="${i}" data-d="1" aria-label="뒤로" ${i === draft.items.length - 1 ? 'disabled' : ''}>${icon('right', 16)}</button><button type="button" data-rm="${i}" aria-label="삭제">${icon('x', 16)}</button></div></li>`).join('');
    $('#alDrop small').textContent = draft.items.length ? `${draft.items.length} / ${MAX_PHOTOS}장 선택됨` : `한 번에 최대 ${MAX_PHOTOS}장`;
  };
  const locked = () => Boolean(draft.postId); // 업로드가 시작되면 사진 구성은 고정(재시도는 이어서)
  prev.onclick = e => {
    if (locked()) { err.textContent = '업로드 중인 사진은 바꿀 수 없어요. 다시 시도 또는 닫기 후 새로 등록해 주세요.'; return; }
    const b = e.target.closest('button'); if (!b) return;
    const a = draft.items;
    if (b.dataset.rm !== undefined) { URL.revokeObjectURL(a[b.dataset.rm].url); a.splice(+b.dataset.rm, 1); }
    else if (b.dataset.cover !== undefined) a.unshift(...a.splice(+b.dataset.cover, 1));
    else if (b.dataset.mv !== undefined) { const i = +b.dataset.mv, j = i + +b.dataset.d; [a[i], a[j]] = [a[j], a[i]]; }
    drawPreviews();
  };
  const addFiles = async files => {
    if (locked()) return;
    const list = [...files].filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    const room = MAX_PHOTOS - draft.items.length;
    if (list.length > room) toast(`사진은 최대 ${MAX_PHOTOS}장까지예요. ${room}장만 추가했어요.`);
    const msg = $('#alPrepMsg'); let done = 0;
    for (const f of list.slice(0, room)) {
      msg.textContent = `사진 정리 중… ${++done} / ${Math.min(list.length, room)}`;
      try { draft.items.push(await prepare(f)); drawPreviews(); } catch (x) { toast(x.message); }
    }
    msg.textContent = '';
  };
  $('#alFiles').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  const drop = $('#alDrop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };
  view.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { draft.category = b.dataset.cat; view.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-checked', String(x === b))); });
  const cnt = () => { $('#alTitleN').textContent = [...$('#alTitle').value].length; $('#alContentN').textContent = [...$('#alContent').value].length; };
  $('#alTitle').oninput = e => { draft.title = e.target.value; cnt(); };
  $('#alContent').oninput = e => { draft.content = e.target.value; cnt(); };
  cnt(); drawPreviews();

  $('#alForm').onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    if (!draft.items.length) { err.textContent = '사진을 1장 이상 추가해 주세요.'; return; }
    if (!draft.category) { err.textContent = '카테고리를 선택해 주세요.'; return; }
    if (!draft.title.trim()) { err.textContent = '제목을 입력해 주세요.'; $('#alTitle').focus(); return; }
    const btn = $('#alSubmit'), prog = $('#alProg');
    btn.disabled = true; prog.hidden = false;
    const setProg = (n, label) => { $('i', prog).style.width = `${Math.round(n * 100)}%`; $('span', prog).textContent = label; };
    try {
      if (!draft.postId) {
        const r = await ctx.api('/album/posts', { method: 'POST', body: { category: draft.category, title: draft.title, content: draft.content } });
        draft.postId = r.id; draft.uploaded = 0;
      } else {
        await ctx.api(`/album/posts/${draft.postId}`, { method: 'PATCH', body: { category: draft.category, title: draft.title, content: draft.content } });
      }
      const total = draft.items.length;
      for (let i = draft.uploaded; i < total; i++) {
        setProg(i / total, `사진 올리는 중 ${i + 1} / ${total}`);
        const it = draft.items[i], fd = new FormData();
        fd.append('full', it.full, 'full'); fd.append('thumb', it.thumb, 'thumb'); fd.append('width', it.w); fd.append('height', it.h);
        await ctx.api(`/album/posts/${draft.postId}/photos`, { method: 'POST', raw: fd });
        draft.uploaded = i + 1;
      }
      setProg(1, '마무리 중…');
      await ctx.api(`/album/posts/${draft.postId}/publish`, { method: 'POST' });
      const id = draft.postId;
      draft.done = true; clearDraft(); listCache = null;
      toast('새로운 추억이 등록되었어요.');
      location.replace(`#/album/${id}`);
    } catch (x) {
      if (x.status === 404 && draft.postId) { draft.postId = null; draft.uploaded = 0; } // 임시 글이 정리된 경우 처음부터
      err.textContent = `${x.message} 입력한 내용은 그대로 있어요. 다시 시도해 주세요.`;
      btn.textContent = '다시 시도'; btn.disabled = false; prog.hidden = true;
    }
  };
}

// ───────────────── 게시물 상세
export async function renderAlbumDetail(id) {
  const { esc, $, view, api, photoBox } = ctx;
  let d;
  const here = location.hash;
  try { d = await api(`/album/posts/${id}`); }
  catch (x) { if (!stillOn(here)) return; if (isLoginErr(x)) { view.innerHTML = `<section class="album">${loginGate(`/album/${id}`)}</section>`; return; } throw x; }
  if (!stillOn(here)) return;
  const { post: p, photos } = d;
  document.title = `${p.title} | 미사 단골집`;
  view.innerHTML = `<article class="al-detail">
    <header class="al-bar"><button type="button" class="al-ico" id="alBack" aria-label="뒤로">${icon('back', 22)}</button><span class="al-cat">${CAT[p.category]}</span>
      ${p.can_manage ? `<div class="al-menu"><button type="button" class="al-ico" id="alMore" aria-haspopup="true" aria-expanded="false" aria-label="더보기">${icon('more', 22)}</button>
        <div class="al-pop" id="alPop" hidden><a href="#/album/${esc(p.id)}/edit">게시물 수정</a><button type="button" id="alDel" class="danger">게시물 삭제</button></div></div>` : '<span></span>'}</header>
    <div class="al-viewer">
      <div class="al-track" id="alTrack">${photos.map((ph, i) => `<figure><img src="${esc(ph.url || '')}" alt="${esc(p.title)} ${i + 1}" ${i > 1 ? 'loading="lazy"' : ''} decoding="async" onerror="this.closest('figure').classList.add('err')"></figure>`).join('')}</div>
      ${photos.length > 1 ? `<button type="button" class="al-nav prev" aria-label="이전 사진">${icon('left', 22)}</button><button type="button" class="al-nav next" aria-label="다음 사진">${icon('right', 22)}</button><span class="al-count" id="alCount">1 / ${photos.length}</span>` : ''}
      <button type="button" class="al-full" id="alFull" aria-label="전체 화면">${icon('expand', 18)}</button>
    </div>
    ${photos.length > 1 ? `<div class="al-thumbs" id="alThumbs">${photos.map((ph, i) => `<button type="button" data-go="${i}" aria-label="${i + 1}번째 사진" aria-current="${i === 0}"><img src="${esc(ph.thumb || '')}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    <div class="al-body">
      <a class="al-who" href="#/player/${esc(p.author.id)}">${photoBox(p.author.photo, p.author.name, 'al-who-ph')}<span><b>${esc(p.author.name)}</b><small>${fmtDate(p.created_at)}${p.updated_at && p.updated_at !== p.created_at && new Date(p.updated_at) - new Date(p.created_at) > 60e3 ? ' · 수정됨' : ''}</small></span></a>
      <h1>${esc(p.title)}</h1>
      ${p.content ? `<p class="al-text">${esc(p.content)}</p>` : ''}
      <div class="al-actions">
        <button type="button" class="al-like ${p.liked ? 'on' : ''}" id="alLike" aria-pressed="${p.liked}">${icon('heart', 22)}<span id="alLikeN">${p.like_count}</span></button>
        <span class="al-cc">${icon('comment', 21)}<span id="alCommentN">${p.comment_count}</span></span>
        <button type="button" class="al-save" id="alSave">${icon('download', 20)}<span>사진 저장</span></button>
      </div>
      <section class="al-comments"><h2 class="sec-title">COMMENTS</h2><ul id="alComments"></ul>
        ${d.me ? `<form id="alCForm" class="al-cform"><input id="alCInput" maxlength="500" placeholder="댓글을 남겨 주세요" autocomplete="off" enterkeyhint="send"><button>등록</button></form>`
          : `<p class="muted al-clogin">댓글은 <a href="#/login?next=${encodeURIComponent(`/album/${p.id}`)}">본인 확인</a> 후 남길 수 있어요.</p>`}
      </section>
    </div></article>`;

  // 뒤로: 앨범에서 왔으면 브라우저 뒤로(스크롤 위치 유지), 아니면 앨범 목록
  $('#alBack').onclick = () => { if (sessionStorage.getItem('dg_from_album') === '1') history.back(); else location.hash = '#/album'; };

  // 사진 슬라이드 (터치 스와이프는 스크롤 스냅, PC는 화살표·키보드)
  const track = $('#alTrack');
  let cur = 0;
  const setCur = i => {
    cur = Math.max(0, Math.min(photos.length - 1, i));
    if ($('#alCount')) $('#alCount').textContent = `${cur + 1} / ${photos.length}`;
    view.querySelectorAll('#alThumbs button').forEach((b, j) => b.setAttribute('aria-current', String(j === cur)));
    $('#alThumbs button[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  };
  const goTo = i => { track.scrollTo({ left: track.clientWidth * i, behavior: 'smooth' }); };
  track.addEventListener('scroll', () => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur) setCur(i); }, { passive: true });
  view.querySelector('.al-nav.prev')?.addEventListener('click', () => goTo(cur - 1));
  view.querySelector('.al-nav.next')?.addEventListener('click', () => goTo(cur + 1));
  $('#alThumbs')?.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) goTo(+b.dataset.go); });
  const onKey = e => { if (!document.body.contains(track)) return document.removeEventListener('keydown', onKey); if (document.querySelector('.al-fs')) return; if (e.key === 'ArrowLeft') goTo(cur - 1); if (e.key === 'ArrowRight') goTo(cur + 1); };
  document.addEventListener('keydown', onKey);
  $('#alFull').onclick = () => openFullscreen(photos, cur, p);
  track.addEventListener('click', e => { if (e.target.tagName === 'IMG') openFullscreen(photos, cur, p); });
  $('#alSave').onclick = () => savePhoto(photos[cur], p, cur);

  // 더보기 메뉴
  if (p.can_manage) {
    const pop = $('#alPop'), more = $('#alMore');
    more.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; more.setAttribute('aria-expanded', String(!pop.hidden)); };
    document.addEventListener('click', () => { pop.hidden = true; }, { once: true });
    $('#alDel').onclick = async () => {
      if (!confirm('이 게시물과 사진을 모두 삭제할까요? 되돌릴 수 없습니다.')) return;
      try { await api(`/album/posts/${p.id}`, { method: 'DELETE' }); listCache = null; toast('게시물을 삭제했어요.'); location.replace('#/album'); }
      catch (x) { alert(x.message); }
    };
  }

  // 좋아요 (즉시 반영 후 서버 결과로 확정)
  let liking = false;
  $('#alLike').onclick = async () => {
    if (!d.me) { location.hash = `#/login?next=${encodeURIComponent(`/album/${p.id}`)}`; return; }
    if (liking) return; liking = true;
    const btn = $('#alLike'), on = !btn.classList.contains('on');
    btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on));
    $('#alLikeN').textContent = Number($('#alLikeN').textContent) + (on ? 1 : -1);
    try { const r = await api(`/album/posts/${p.id}/like`, { method: on ? 'POST' : 'DELETE' }); $('#alLikeN').textContent = r.like_count; btn.classList.toggle('on', r.liked); if (listCache) listCache = null; }
    catch (x) { btn.classList.toggle('on', !on); $('#alLikeN').textContent = p.like_count; toast(x.message); }
    liking = false;
  };

  // 댓글
  const drawComments = list => {
    $('#alComments').innerHTML = list.length ? list.map(c => `<li data-id="${esc(c.id)}">${avatar(c.author)}<div class="al-c">
      <p class="al-c-head"><a href="#/player/${esc(c.author.id)}">${esc(c.author.name)}</a><time datetime="${esc(c.created_at)}">${ago(c.created_at)}${c.updated_at && new Date(c.updated_at) - new Date(c.created_at) > 1000 ? ' · 수정됨' : ''}</time></p>
      <p class="al-c-text">${esc(c.content)}</p>
      ${c.mine || c.can_delete ? `<p class="al-c-tools">${c.mine ? '<button type="button" data-edit>수정</button>' : ''}${c.can_delete ? '<button type="button" data-del>삭제</button>' : ''}</p>` : ''}</div></li>`).join('')
      : '<li class="al-c-empty">첫 댓글을 남겨 주세요.</li>';
  };
  let comments = d.comments;
  drawComments(comments);
  const reloadComments = async () => { const r = await api(`/album/posts/${p.id}`); comments = r.comments; drawComments(comments); $('#alCommentN').textContent = r.post.comment_count; listCache = null; };
  $('#alComments').onclick = async e => {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const c = comments.find(x => x.id === li.dataset.id);
    if (e.target.closest('[data-del]')) {
      if (!confirm('댓글을 삭제할까요?')) return;
      try { await api(`/album/comments/${c.id}`, { method: 'DELETE' }); await reloadComments(); } catch (x) { toast(x.message); }
    }
    if (e.target.closest('[data-edit]')) {
      const box = $('.al-c-text', li);
      box.outerHTML = `<form class="al-cform edit"><input maxlength="500" value="${esc(c.content)}" aria-label="댓글 수정"><button>저장</button><button type="button" class="ghost" data-cancel>취소</button></form>`;
      const f = $('form', li); $('input', f).focus();
      $('[data-cancel]', f).onclick = () => drawComments(comments);
      f.onsubmit = async ev => { ev.preventDefault(); try { await api(`/album/comments/${c.id}`, { method: 'PATCH', body: { content: $('input', f).value } }); await reloadComments(); } catch (x) { toast(x.message); } };
    }
  };
  if ($('#alCForm')) $('#alCForm').onsubmit = async e => {
    e.preventDefault();
    const inp = $('#alCInput'), btn = $('#alCForm button');
    if (!inp.value.trim()) { inp.focus(); return; }
    btn.disabled = true;
    try { await api(`/album/posts/${p.id}/comments`, { method: 'POST', body: { content: inp.value } }); inp.value = ''; await reloadComments(); }
    catch (x) { toast(x.message); }
    btn.disabled = false;
  };
}

async function savePhoto(ph, p, i) {
  if (!ph?.url) return;
  const name = `dangol-${p.title.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}-${i + 1}.${ph.url.includes('.webp') ? 'webp' : 'jpg'}`;
  try {
    const blob = await (await fetch(ph.url)).blob();
    const file = new File([blob], name, { type: blob.type });
    // 휴대폰: 공유 시트로 사진 앱에 저장, PC: 파일로 다운로드
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(max-width: 767px)').matches) { await navigator.share({ files: [file] }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (x) { if (x.name !== 'AbortError') window.open(ph.url, '_blank', 'noopener'); }
}

// 전체 화면 뷰어: 스와이프·화살표·확대(두 번 탭/버튼)·저장, 뒤로 가기로 닫기
function openFullscreen(photos, start, p) {
  const { esc } = ctx;
  const el = document.createElement('div');
  el.className = 'al-fs'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '사진 전체 화면');
  el.innerHTML = `<div class="al-fs-bar"><button type="button" data-close aria-label="닫기">${icon('x', 24)}</button><span data-count>${start + 1} / ${photos.length}</span>
    <span><button type="button" data-zoom aria-label="확대">${icon('zoomIn', 22)}</button><button type="button" data-save aria-label="사진 저장">${icon('download', 22)}</button></span></div>
    <div class="al-fs-track">${photos.map((ph, i) => `<figure><div class="al-fs-zoom"><img src="${esc(ph.url || '')}" alt="${esc(p.title)} ${i + 1}" decoding="async"></div></figure>`).join('')}</div>
    ${photos.length > 1 ? `<button type="button" class="al-nav prev" aria-label="이전 사진">${icon('left', 26)}</button><button type="button" class="al-nav next" aria-label="다음 사진">${icon('right', 26)}</button>` : ''}`;
  document.body.append(el); document.body.classList.add('fs-open');
  const track = el.querySelector('.al-fs-track');
  let cur = start, zoomed = false;
  requestAnimationFrame(() => { track.scrollLeft = track.clientWidth * start; });
  const count = () => { el.querySelector('[data-count]').textContent = `${cur + 1} / ${photos.length}`; };
  const unzoom = () => { if (!zoomed) return; zoomed = false; el.classList.remove('zoomed'); track.querySelectorAll('.al-fs-zoom').forEach(z => z.scrollTo(0, 0)); el.querySelector('[data-zoom]').innerHTML = icon('zoomIn', 22); };
  const toggleZoom = (x, y) => {
    const z = track.children[cur].querySelector('.al-fs-zoom');
    zoomed = !zoomed; el.classList.toggle('zoomed', zoomed);
    el.querySelector('[data-zoom]').innerHTML = icon(zoomed ? 'zoomOut' : 'zoomIn', 22);
    if (zoomed) requestAnimationFrame(() => { const r = z.getBoundingClientRect(); z.scrollTo(((x ?? r.width / 2) / r.width) * z.scrollWidth - r.width / 2, ((y ?? r.height / 2) / r.height) * z.scrollHeight - r.height / 2); });
    else z.scrollTo(0, 0);
  };
  track.addEventListener('scroll', () => { if (zoomed) return; const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur) { cur = i; count(); } }, { passive: true });
  const go = i => { unzoom(); cur = Math.max(0, Math.min(photos.length - 1, i)); track.scrollTo({ left: track.clientWidth * cur, behavior: 'smooth' }); count(); };
  let lastTap = 0;
  track.addEventListener('click', e => { if (e.target.tagName !== 'IMG') return; const t = Date.now(); if (t - lastTap < 320) { const r = e.target.getBoundingClientRect(); toggleZoom(e.clientX - r.left, e.clientY - r.top); lastTap = 0; } else lastTap = t; });
  track.addEventListener('dblclick', e => e.preventDefault());
  el.querySelector('[data-zoom]').onclick = () => toggleZoom();
  el.querySelector('[data-save]').onclick = () => savePhoto(photos[cur], p, cur);
  el.querySelector('.al-nav.prev')?.addEventListener('click', () => go(cur - 1));
  el.querySelector('.al-nav.next')?.addEventListener('click', () => go(cur + 1));
  const close = () => { el.remove(); document.body.classList.remove('fs-open'); document.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop); };
  const onKey = e => { if (e.key === 'Escape') history.back(); if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === 'ArrowRight') go(cur + 1); };
  const onPop = () => close();
  history.pushState({ fs: 1 }, ''); // 휴대폰 뒤로 가기 = 뷰어 닫기
  window.addEventListener('popstate', onPop);
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-close]').onclick = () => history.back();
}

// ───────────────── 게시물 수정 (카테고리·제목·내용)
export async function renderAlbumEdit(id) {
  const { esc, $, view, api } = ctx;
  let d;
  const here = location.hash;
  try { d = await api(`/album/posts/${id}`); }
  catch (x) { if (!stillOn(here)) return; if (isLoginErr(x)) { view.innerHTML = `<section class="album">${loginGate(`/album/${id}/edit`)}</section>`; return; } throw x; }
  if (!stillOn(here)) return;
  const p = d.post;
  if (!p.can_manage) { location.replace(`#/album/${id}`); return; }
  let cat = p.category;
  document.title = '게시물 수정 | 미사 단골집';
  view.innerHTML = `<section class="al-new">
    <header class="al-bar"><a href="#/album/${esc(id)}" class="al-ico" aria-label="닫기">${icon('x', 22)}</a><h2>게시물 수정</h2><span></span></header>
    <form id="alEdit" class="al-form">
      <div class="al-field"><span class="al-label">카테고리</span><div class="al-chips pick" role="radiogroup">${Object.entries(CAT).map(([k, v]) => `<button type="button" role="radio" data-cat="${k}" aria-checked="${cat === k}">${v}</button>`).join('')}</div></div>
      <div class="al-field"><label class="al-label" for="alTitle">제목</label><input id="alTitle" maxlength="50" value="${esc(p.title)}" required></div>
      <div class="al-field"><label class="al-label" for="alContent">내용</label><textarea id="alContent" maxlength="1000" rows="5">${esc(p.content)}</textarea></div>
      <p class="al-hint">사진 구성 변경은 게시물을 삭제한 뒤 다시 올려 주세요.</p>
      <p class="dlg-err" role="alert"></p>
      <div class="al-submit"><button>저장하기</button></div></form></section>`;
  view.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; view.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-checked', String(x === b))); });
  $('#alEdit').onsubmit = async e => {
    e.preventDefault();
    try { await api(`/album/posts/${id}`, { method: 'PATCH', body: { category: cat, title: $('#alTitle').value, content: $('#alContent').value } }); listCache = null; toast('수정했어요.'); location.replace(`#/album/${id}`); }
    catch (x) { $('.dlg-err', view).textContent = x.message; }
  };
}

// ───────────────── 선수 프로필 '함께한 순간들'
export async function renderProfileAlbum(memberId, box, isMe) {
  const { esc, api } = ctx;
  box.innerHTML = `<h2 class="sec-title">함께한 순간들</h2><div class="pa-grid">${'<span class="skel"></span>'.repeat(3)}</div>`;
  try {
    const r = await api(`/album/members/${memberId}/photos`);
    if (!box.isConnected) return;
    if (r.login_required) { box.innerHTML = `<h2 class="sec-title">함께한 순간들</h2><p class="pa-empty">사진은 회원만 볼 수 있어요. <a href="#/login?next=${encodeURIComponent(`/player/${memberId}`)}">본인 확인</a></p>`; return; }
    box.innerHTML = `<div class="pa-head"><h2 class="sec-title">함께한 순간들</h2>${r.has_posts ? `<a href="#/album?member=${esc(memberId)}">전체 보기 ${icon('right', 14)}</a>` : ''}</div>
      ${r.photos.length ? `<div class="pa-grid">${r.photos.map(ph => `<a href="#/album/${esc(ph.post_id)}"><img src="${esc(ph.url || '')}" alt="" loading="lazy" decoding="async"></a>`).join('')}</div>`
        : `<p class="pa-empty">${isMe ? '아직 올린 사진이 없어요. <a href="#/album/new">첫 사진 올리기</a>' : '아직 올린 사진이 없어요.'}</p>`}`;
  } catch { box.innerHTML = '<h2 class="sec-title">함께한 순간들</h2><p class="pa-empty">사진을 불러오지 못했어요.</p>'; }
}
