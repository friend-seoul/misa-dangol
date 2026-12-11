// 미사 단골집 전투력 측정기 — 프론트엔드 (의존성 없음, 해시 라우팅)
import { initAlbum, renderAlbum, renderAlbumNew, renderAlbumDetail, renderAlbumEdit, renderLogin, renderProfileAlbum, albumFormDirty, clearDraft, rememberAlbumScroll, toast } from './album.js?v=20261211b';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1);
const LOGO = 'assets/logo.webp';
const API = (window.DANGOL_API || '/api').replace(/\/$/, '');
// 로그인 토큰: 사이트와 서버 도메인이 달라도 동작하도록 브라우저에 저장해 헤더로 전송(쿠키는 같은 도메인에서만 보조)
const tokens = JSON.parse(localStorage.getItem('dangol_tokens') || '{}');
const saveTokens = () => localStorage.setItem('dangol_tokens', JSON.stringify(tokens));
const authHeader = () => Object.entries(tokens).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ');
const apiUrl = u => (u && u.startsWith('/api/') ? API + u.slice(4) : u);
const STATUS_KO = { active: '활동', former: '탈퇴', review: '검토 필요' };
let meta = null;

class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(path, { method = 'GET', body, raw, type } = {}) {
  const headers = {};
  if (method !== 'GET') headers['x-dangol'] = '1';
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (raw && type) headers['content-type'] = type; // FormData 는 브라우저가 boundary 포함해 지정
  const auth = authHeader();
  if (auth) headers['x-dangol-auth'] = auth;
  const res = await fetch(`${API}${path}`, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined), credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || '요청에 실패했습니다.');
  if (data.token_name) { tokens[data.token_name] = data.token; saveTokens(); }
  if (data.logout) { for (const k of data.logout) delete tokens[k]; saveTokens(); }
  return data;
}
async function loadMeta() { meta = await api('/meta'); $('#footSeason').textContent = `${meta.season} SEASON`; return meta; }

// 회원 전용 조회: 401(CLUB_CODE_REQUIRED)이면 클럽 코드 입력 후 재시도
async function viewApi(path) {
  try { return await api(path); }
  catch (e) {
    if (e.status === 401 && e.message === 'CLUB_CODE_REQUIRED') { if (await askClubCode()) return api(path); throw new ApiError(401, '클럽 코드 확인이 필요합니다.'); }
    throw e;
  }
}
function askClubCode() {
  const dlg = $('#clubDialog'), form = $('#clubForm'), err = $('.dlg-err', form);
  err.textContent = ''; form.reset();
  return new Promise(resolve => {
    let ok = false;
    form.onsubmit = async e => {
      e.preventDefault();
      try { await api('/session/club', { method: 'POST', body: { code: $('#clubCode').value } }); ok = true; await loadMeta(); dlg.close(); }
      catch (x) { err.textContent = x.message; }
    };
    $('[data-close]', form).onclick = () => dlg.close();
    dlg.addEventListener('close', () => resolve(ok), { once: true });
    dlg.showModal();
  });
}

// ───────── 라우터
const view = $('#view'), home = $('#home');
initAlbum({ api, esc, $, view, getMeta: () => meta, loadMeta, apiUrl, photoBox });
const pathOf = h => (h.replace(/^#/, '') || '/').split('?')[0];
// 하단 탭(모바일)·상단 메뉴(PC)의 현재 위치 표시
function markNav(path) {
  let tab = 'home';
  if (path === '/scores') tab = 'scores';
  else if (path === '/apply') tab = 'apply';
  else if (path.startsWith('/album')) tab = 'album';
  else if (path === '/my' || path === '/login' || (meta?.me && path === `/player/${meta.me.id}`)) tab = 'my';
  else if (path.startsWith('/player') || path === '/admin') tab = '';
  document.querySelectorAll('[data-tab-key]').forEach(a => { if (a.dataset.tabKey === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
let lastHash = location.hash, skipNext = false, routeSeq = 0;
async function router() {
  const seq = ++routeSeq; // 늦게 끝난 이전 화면의 결과가 현재 화면을 덮어쓰지 않도록
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = hash.split('?');
  const params = new URLSearchParams(qs || '');
  markNav(path);
  const isHome = path === '/' || path === '' || path === 'home';
  home.hidden = !isHome; view.hidden = isHome;
  if (!isHome) window.scrollTo(0, 0);
  if (isHome) { document.title = '미사 단골집 | 전투력 측정기'; renderTalk(); return; }
  view.innerHTML = '<div class="loading">불러오는 중…</div>';
  try {
    let m;
    if (path === '/scores') await renderScores(params);
    else if (path === '/apply') renderApply();
    else if ((m = path.match(/^\/player\/([\w-]+)$/))) await renderPlayer(m[1]);
    else if (path === '/admin') await renderAdmin();
    else if (path === '/album') await renderAlbum(params);
    else if (path === '/album/new') renderAlbumNew();
    else if ((m = path.match(/^\/album\/([\w-]+)\/edit$/))) await renderAlbumEdit(m[1]);
    else if ((m = path.match(/^\/album\/([\w-]+)$/))) await renderAlbumDetail(m[1]);
    else if (path === '/login') renderLogin(params);
    else if (path === '/my') {
      if (!meta) await loadMeta();
      if (!meta.me) location.replace('#/login?next=%2Fmy');
      else { if (meta.me.must_change) pendingEdit = meta.me.id; location.replace(`#/player/${meta.me.id}`); }
    }
    else location.hash = '#/';
  } catch (e) {
    if (seq !== routeSeq) return;
    view.innerHTML = `<div class="loading">${esc(e.message)}<br><br><a class="linkbtn" href="#/">홈으로</a></div>`;
  }
}
window.addEventListener('hashchange', () => {
  if (skipNext) { skipNext = false; return; }
  const from = pathOf(lastHash), to = pathOf(location.hash);
  // 작성 중인 사진 등록 화면을 벗어날 때 확인
  if (from === '/album/new' && to !== '/album/new' && albumFormDirty()) {
    if (!confirm('작성 중인 내용이 사라집니다. 페이지를 나갈까요?')) { skipNext = true; location.hash = lastHash; return; }
    clearDraft();
  }
  if (from === '/album') rememberAlbumScroll();
  sessionStorage.setItem('dg_from_album', from === '/album' ? '1' : '0');
  lastHash = location.hash;
  router();
});
window.addEventListener('beforeunload', e => { if (pathOf(location.hash) === '/album/new' && albumFormDirty()) { e.preventDefault(); e.returnValue = ''; } });

// ───────── 홈: 이름 검색
$('#lookup').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#msg'), choices = $('#choices');
  const q = $('#name').value.trim();
  msg.textContent = ''; choices.hidden = true; choices.innerHTML = '';
  if (!q) return;
  try {
    const { results } = await viewApi(`/search?q=${encodeURIComponent(q)}`);
    if (!results.length) { msg.textContent = '등록된 선수를 찾을 수 없습니다. 이름을 다시 확인해 주세요.'; return; }
    if (results.length === 1) { location.hash = `#/player/${results[0].id}`; return; }
    msg.textContent = `같은 이름의 선수가 ${results.length}명 있습니다. 본인을 선택해 주세요.`;
    choices.innerHTML = results.map(r => `<button type="button" data-id="${esc(r.id)}">${esc(r.name)} <small>${r.first_year ? `${r.first_year}–${r.last_year} · ` : ''}${r.rounds}경기</small></button>`).join('');
    choices.hidden = false;
  } catch (x) { msg.textContent = x.message; }
});
$('#choices').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) location.hash = `#/player/${b.dataset.id}`; });

// ───────── 선수 프로필
function photoBox(url, name, cls = 'pf-photo') {
  return url
    ? `<div class="${cls}"><img src="${esc(apiUrl(url))}" alt="${esc(name)} 프로필 사진"></div>`
    : `<div class="${cls} empty"><img src="${LOGO}" alt="사진 미등록 (공식 마크)"></div>`;
}
function rankBlock(label, title, block, season, typeKo) {
  const r = block.season;
  const num = r.rank ? `<span class="rk-num${r.rank >= 100 ? ' small' : ''}">${r.rank}</span>` : '<span class="rk-num dash">—</span>';
  const sub = r.rank ? `${season} 시즌 · ${r.total}명 중` : `${season} 시즌 · 미측정`;
  return `<div><div class="rk-label">${label}</div><span class="rk-no">NO.</span>${num}<p class="rk-title">${title}</p><p class="rk-sub">${sub}</p></div>`;
}
const statCells = s => s ? `<td><b>${fmt1(s.avg)}</b></td><td>${s.best}</td><td>${s.rounds}</td>` : '<td class="muted" colspan="3" style="text-align:right">미측정</td>';

async function renderPlayer(id) {
  const here = location.hash;
  if (!meta) await loadMeta();
  const d = await viewApi(`/members/${id}`);
  if (location.hash !== here) return;
  const { member: m, season } = d;
  document.title = `${m.name} | 미사 단골집`;
  const field = d.records.filter(r => r.type === 'field'), screen = d.records.filter(r => r.type === 'screen');
  const hasScreen = screen.length > 0;
  view.innerHTML = `
  <article class="pf">
    <div class="pf-top"><span>DANGOL GOLF CLUB</span><span>${season} SEASON</span></div>
    <div class="pf-id">
      ${photoBox(m.photo, m.name)}
      <div class="pf-name">
        <div class="eyebrow">${m.status === 'former' ? 'FORMER CLUB MEMBER' : 'OFFICIAL CLUB MEMBER'}</div>
        <h1>${esc(m.name)}</h1>
        <p class="pf-mbti">${m.mbti ? esc(m.mbti) : 'MBTI 미등록'}</p>
        <button type="button" class="linkbtn" id="editBtn">프로필 수정 ✎</button>
      </div>
      <div class="pf-about">
        <div class="eyebrow">ABOUT ME</div>
        <p class="q">나를 한마디로 소개한다면?</p>
        ${m.bio ? `<blockquote>“${esc(m.bio)}”</blockquote>` : '<blockquote class="empty">아직 등록된 소개가 없습니다.</blockquote>'}
      </div>
    </div>
    <div class="pf-ranks">
      ${rankBlock('FIELD RANKING', '단골집 필드 순위', d.field, season)}
      ${rankBlock('SCREEN RANKING', '단골집 스크린 순위', d.screen, season)}
    </div>
    <div class="pf-alltime"><span>ALL-TIME FIELD RANKING</span><b>${d.field.all.rank ? `역대 ${d.field.all.rank}위<small>${d.field.all.total}명 중</small>` : '미측정'}</b></div>
    ${hasScreen ? `<div class="pf-alltime"><span>ALL-TIME SCREEN RANKING</span><b>${d.screen.all.rank ? `역대 ${d.screen.all.rank}위<small>${d.screen.all.total}명 중</small>` : '미측정'}</b></div>` : ''}

    <div class="sec-title">PLAYER STATS</div>
    <table class="stats"><thead><tr><th>구분</th><th>평균 타수</th><th>최저타</th><th>경기수</th></tr></thead><tbody>
      <tr><td>필드 · ${season} 시즌</td>${statCells(d.field.season.stats)}</tr>
      <tr><td>필드 · 역대</td>${statCells(d.field.all.stats)}</tr>
      <tr><td>스크린 · ${season} 시즌</td>${statCells(d.screen.season.stats)}</tr>
      ${hasScreen ? `<tr><td>스크린 · 역대</td>${statCells(d.screen.all.stats)}</tr>` : ''}
    </tbody></table>

    <div class="sec-title">SCORE TREND · FIELD</div>
    ${field.length ? `<div class="chart-wrap">${chartSvg(field)}</div>` : '<div class="chart-empty">필드 기록 미측정</div>'}
    ${hasScreen ? `<div class="sec-title">SCORE TREND · SCREEN</div><div class="chart-wrap">${chartSvg(screen)}</div>` : ''}

    <div class="sec-title">ROUND LOG</div>
    ${d.records.length ? `<table class="log"><thead><tr><th>날짜</th><th>골프장</th><th>타수</th></tr></thead><tbody>
      ${[...d.records.filter(r => r.date).reverse(), ...d.records.filter(r => !r.date)].map(r => `<tr><td>${r.date ? esc(r.date.replaceAll('-', '.')) : '날짜 미상'}</td><td>${esc(r.course)}${r.type === 'screen' ? '<span class="tag">스크린</span>' : ''}</td><td>${r.strokes}</td></tr>`).join('')}
    </tbody></table>` : '<div class="chart-empty">기록 미측정</div>'}

    <section class="pf-album" id="pfAlbum"></section>
    ${d.can_edit ? `<div class="pf-my"><a class="linkbtn" href="#/album?member=${esc(m.id)}">내가 올린 게시물</a><a class="linkbtn" href="#/album/new">사진 올리기</a><button type="button" class="linkbtn" id="myLogout">로그아웃</button></div>` : ''}

    <p class="note">순위는 유효한 18홀 타수의 평균(낮은 순)으로 계산한 단골집 내부 랭킹이며, 코스 난이도 보정은 하지 않습니다. 필드와 스크린은 따로 집계하고 불참은 제외합니다. 같은 평균은 공동 순위이며, 날짜 미상 기록은 시즌 순위에서 빠지고 역대 순위에만 반영됩니다.</p>
  </article>`;
  $('#editBtn').onclick = () => openEdit(d);
  renderProfileAlbum(m.id, $('#pfAlbum'), d.can_edit);
  if ($('#myLogout')) $('#myLogout').onclick = async () => { if (!confirm('이 기기에서 로그아웃할까요?')) return; await api('/session/logout', { method: 'POST' }); await loadMeta(); toast('로그아웃했어요.'); location.hash = '#/'; };
  markNav(location.hash.replace(/^#/, '').split('?')[0]);
  if (pendingEdit === id) { pendingEdit = null; openEdit(d); }
}

// 경기별 스코어 그래프 (날짜순, 날짜 미상은 오른쪽에 구분 표시). 축: 위로 갈수록 낮은 타수(좋은 기록)
function chartSvg(recs) {
  const dated = recs.filter(r => r.date), undated = recs.filter(r => !r.date);
  const pts = [...dated, ...undated];
  // 화면 폭에 맞춰 viewBox 너비를 정해 글자 크기가 PC에서 과도하게 커지지 않도록 함
  const W = Math.max(300, Math.min(1000, Math.round((view.clientWidth || 360) - 60))), H = 200, L = 34, R = 14, T = 24, B = 34;
  const vals = pts.map(p => p.strokes);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(3, Math.ceil((hi - lo) * 0.15));
  lo = Math.floor((lo - pad) / 5) * 5; hi = Math.ceil((hi + pad) / 5) * 5;
  const n = pts.length;
  const x = i => n === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1);
  const y = v => T + ((v - lo) * (H - T - B)) / (hi - lo || 1);
  const grid = [];
  const step = (hi - lo) > 30 ? 10 : 5;
  for (let v = lo; v <= hi; v += step) grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ffffff1a"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end" font-size="9" fill="#9aa69a">${v}</text>`);
  const line = (arr, off, dash) => arr.length > 1 ? `<polyline fill="none" stroke="#c1b59a" stroke-width="1.6" ${dash ? 'stroke-dasharray="3 3"' : ''} points="${arr.map((p, i) => `${x(i + off)},${y(p.strokes)}`).join(' ')}"/>` : '';
  const showLabel = n <= 16;
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.strokes)}" r="3.2" fill="${p.date ? '#f4f1e8' : '#14291f'}" stroke="#f4f1e8" stroke-width="1.4"><title>${p.date || '날짜 미상'} ${p.course} ${p.strokes}타</title></circle>${showLabel || i === n - 1 ? `<text x="${x(i)}" y="${y(p.strokes) - 7}" text-anchor="middle" font-size="9" fill="#f4f1e8">${p.strokes}</text>` : ''}`).join('');
  const yrs = [];
  let prevY = null;
  dated.forEach((p, i) => { const yy = p.date.slice(0, 4); if (yy !== prevY) { yrs.push(`<text x="${x(i)}" y="${H - 16}" text-anchor="${i === 0 ? 'start' : 'middle'}" font-size="9" fill="#9aa69a">${yy}</text>`); prevY = yy; } });
  let sep = '';
  if (undated.length) {
    const sx = dated.length ? (x(dated.length - 1) + x(dated.length)) / 2 : L;
    sep = `${dated.length ? `<line x1="${sx}" x2="${sx}" y1="${T - 10}" y2="${H - B + 4}" stroke="#74816e" stroke-dasharray="2 3"/>` : ''}<text x="${(sx + W - R) / 2 + (dated.length ? 0 : 0)}" y="${H - 16}" text-anchor="middle" font-size="9" fill="#9aa69a">날짜 미상</text>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="경기별 타수 그래프, ${n}경기">${grid.join('')}${line(dated, 0)}${line(undated, dated.length, true)}${dots}${yrs.join('')}${sep}<text x="${W - R}" y="${H - 3}" text-anchor="end" font-size="8.5" fill="#74816e">위로 갈수록 좋은 기록(낮은 타수)</text></svg>`;
}

// ───────── 프로필 수정 (비밀번호로 본인 확인 → 첫 로그인 시 본인 비밀번호 설정 → 사진/MBTI/한 줄 소개)
const pwInput = (id, label, ac) => `<label for="${id}">${label}</label><input id="${id}" type="password" required minlength="4" maxlength="64" autocomplete="${ac}">`;
function openEdit(d, mode) {
  const dlg = $('#editDialog'), m = d.member;
  const reopen = async () => { await loadMeta(); const fresh = await viewApi(`/members/${m.id}`); renderPlayer(m.id); openEdit(fresh); };
  if (!d.can_edit) {
    dlg.innerHTML = `<div class="eyebrow" style="color:#74816e">PROFILE EDIT</div><h2>본인 확인</h2>
      <p><b>${esc(m.name)}</b> 님의 비밀번호를 입력해 주세요. 처음이라면 운영진이 공지한 <b>초기 비밀번호</b>를 입력한 뒤 본인 비밀번호로 바꾸게 됩니다. 한 번 확인하면 이 기기에서 90일 동안 유지됩니다.</p>
      <form class="dlg-form" id="codeForm">${pwInput('editPw', '비밀번호', 'current-password')}
      <p class="dlg-err" role="alert"></p><button>확인 <span>→</span></button><button type="button" class="ghost" data-close>닫기</button></form>
      <p class="hint">비밀번호를 잊었다면 운영진에게 초기화를 요청하세요.</p>`;
    $('#codeForm').onsubmit = async e => {
      e.preventDefault();
      try { await api('/session/member', { method: 'POST', body: { member_id: m.id, password: $('#editPw').value } }); await reopen(); }
      catch (x) { $('.dlg-err', dlg).textContent = x.message; }
    };
  } else if (d.must_change || mode === 'password') {
    const first = d.must_change;
    dlg.innerHTML = `<div class="eyebrow" style="color:#74816e">PASSWORD</div><h2>${first ? '본인 비밀번호 정하기' : '비밀번호 변경'}</h2>
      ${first ? `<p>초기 비밀번호로 확인되었습니다. 다른 사람이 수정하지 못하도록 <b>${esc(m.name)}</b> 님만 아는 비밀번호로 바꿔 주세요. 다음부터는 이 비밀번호로 들어옵니다.</p>` : ''}
      <form class="dlg-form" id="pwForm">${first ? '' : pwInput('curPw', '현재 비밀번호', 'current-password')}
        ${pwInput('newPw', '새 비밀번호 (4자 이상)', 'new-password')}${pwInput('newPw2', '새 비밀번호 확인', 'new-password')}
        <p class="dlg-err" role="alert"></p><button>저장하기 <span>✓</span></button>
        ${first ? '<button type="button" class="ghost" id="logoutBtn">나중에 하기 (본인 확인 해제)</button>' : '<button type="button" class="ghost" id="backBtn">돌아가기</button>'}</form>`;
    $('#pwForm').onsubmit = async e => {
      e.preventDefault();
      const err = $('.dlg-err', dlg);
      if ($('#newPw').value !== $('#newPw2').value) { err.textContent = '새 비밀번호가 서로 다릅니다.'; return; }
      try { await api('/me/password', { method: 'POST', body: { password: $('#newPw').value, current_password: $('#curPw')?.value } }); await reopen(); }
      catch (x) { err.textContent = x.message; }
    };
    if ($('#backBtn')) $('#backBtn').onclick = () => openEdit(d);
    if ($('#logoutBtn')) $('#logoutBtn').onclick = async () => { await api('/session/logout', { method: 'POST' }); await loadMeta(); renderPlayer(m.id); dlg.close(); };
  } else {
    const max = d.bio_max;
    dlg.innerHTML = `<div class="eyebrow" style="color:#74816e">PROFILE EDIT</div><h2>${esc(m.name)} 프로필 수정</h2>
      <form class="dlg-form" id="profileForm">
        <label>프로필 사진</label>
        <div class="ph-edit"><div id="phPrev">${photoBox(m.photo, m.name)}</div>
          <div class="btns"><label class="filebtn">사진 선택<input type="file" id="phFile" accept="image/*"></label>
          ${m.photo ? '<button type="button" class="ghost" id="phDel">사진 삭제</button>' : ''}</div></div>
        <p class="hint">세로 사진을 권장합니다. 업로드 시 자동으로 축소·압축되며 위치 정보(EXIF)는 제거됩니다.</p>
        <label for="mbti">MBTI</label><input id="mbti" value="${esc(m.mbti)}" maxlength="6" placeholder="예: ENFP" autocapitalize="characters" autocomplete="off" spellcheck="false">
        <label for="bio">나를 한마디로 소개한다면?</label><textarea id="bio" maxlength="${max}" rows="2" placeholder="자유롭게 입력해 주세요">${esc(m.bio)}</textarea>
        <div class="counter"><span id="bioCount">0</span> / ${max}</div>
        <p class="hint">사진 · MBTI · 소개는 순위에 영향을 주지 않습니다.</p>
        <p class="dlg-err" role="alert"></p><p class="dlg-ok" role="status"></p>
        <button>저장하기 <span>✓</span></button><button type="button" class="ghost" data-close>닫기</button>
        <button type="button" class="ghost" id="pwBtn">비밀번호 변경</button>
        <button type="button" class="ghost" id="logoutBtn">이 기기에서 본인 확인 해제</button>
      </form>`;
    const err = $('.dlg-err', dlg), ok = $('.dlg-ok', dlg);
    const count = () => { $('#bioCount').textContent = [...$('#bio').value].length; };
    $('#bio').oninput = count; count();
    $('#mbti').oninput = e => { e.target.value = e.target.value.toUpperCase(); };
    $('#phFile').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      err.textContent = ''; ok.textContent = '사진 업로드 중…';
      try {
        if (file.size > 25 * 1024 * 1024) throw new Error('25MB 이하의 사진을 선택해 주세요.');
        const blob = await compressImage(file);
        const r = await api('/me/photo', { method: 'POST', raw: blob, type: 'image/jpeg' });
        $('#phPrev').innerHTML = photoBox(r.photo, m.name);
        ok.textContent = '사진이 저장되었습니다.';
        dirty = true;
      } catch (x) { ok.textContent = ''; err.textContent = x.message; }
    };
    if ($('#phDel')) $('#phDel').onclick = async () => {
      if (!confirm('프로필 사진을 삭제할까요?')) return;
      try { await api('/me/photo', { method: 'DELETE' }); $('#phPrev').innerHTML = photoBox(null, m.name); $('#phDel').remove(); ok.textContent = '사진을 삭제했습니다.'; dirty = true; }
      catch (x) { err.textContent = x.message; }
    };
    $('#profileForm').onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; ok.textContent = '';
      try { await api('/me/profile', { method: 'PATCH', body: { mbti: $('#mbti').value, bio: $('#bio').value } }); dirty = true; dlg.close(); }
      catch (x) { err.textContent = x.message; }
    };
    $('#logoutBtn').onclick = async () => { await api('/session/logout', { method: 'POST' }); await loadMeta(); dirty = true; dlg.close(); };
    $('#pwBtn').onclick = () => openEdit(d, 'password');
  }
  let dirty = false;
  const closeBtn = $('[data-close]', dlg); if (closeBtn) closeBtn.onclick = () => dlg.close();
  dlg.onclose = () => { if (dirty) renderPlayer(m.id); };
  if (!dlg.open) dlg.showModal();
}

// 사진 압축: 긴 변 900px, JPEG 0.85 (캔버스 재인코딩으로 EXIF 제거)
async function compressImage(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('이미지를 읽을 수 없습니다. JPG/PNG 사진을 선택해 주세요.')); img.src = URL.createObjectURL(file); });
  }
  const w0 = src.width, h0 = src.height, scale = Math.min(1, 900 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * scale); c.height = Math.round(h0 * scale);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('이미지 변환에 실패했습니다.');
  return blob;
}

// ───────── 전체 스코어 (리더보드)
async function renderScores(params) {
  if (!meta) await loadMeta();
  const type = params.get('type') === 'screen' ? 'screen' : 'field';
  const seasons = meta.seasons[type];
  const season = params.get('season') === 'all' ? 'all' : (seasons.includes(Number(params.get('season'))) ? Number(params.get('season')) : meta.season);
  const here = location.hash;
  const lb = await viewApi(`/leaderboard?type=${type}&season=${season}`);
  if (location.hash !== here) return;
  document.title = '전체 스코어 | 미사 단골집';
  const typeKo = type === 'field' ? '필드' : '스크린';
  const go = (t, s) => { location.hash = `#/scores?type=${t}&season=${s}`; };
  view.innerHTML = `
    <div class="eyebrow">OFFICIAL LEADERBOARD</div>
    <h2>전체 스코어</h2>
    <div class="lb-head">
      <div class="tabs" role="tablist"><button type="button" role="tab" aria-pressed="${type === 'field'}" data-t="field">필드</button><button type="button" role="tab" aria-pressed="${type === 'screen'}" data-t="screen">스크린</button></div>
      <select class="lb-season" id="seasonSel" aria-label="시즌 선택">
        ${seasons.map(y => `<option value="${y}" ${season === y ? 'selected' : ''}>${y} 시즌</option>`).join('')}
        <option value="all" ${season === 'all' ? 'selected' : ''}>역대 통합</option>
      </select>
    </div>
    <p class="lb-meta">${season === 'all' ? '역대 통합' : `${season} 시즌`} ${typeKo} · ${lb.total}명 · 평균 타수 낮은 순${lb.min_rounds > 1 ? ` · 최소 ${lb.min_rounds}경기` : ''}</p>
    ${lb.rows.length ? `<table class="lb"><thead><tr><th>POS</th><th>PLAYER</th><th>AVG</th><th>BEST</th><th>RDS</th></tr></thead><tbody>
      ${lb.rows.map(r => `<tr class="${r.rank <= 3 ? 'top' : ''}" data-id="${esc(r.member_id)}">
        <td class="r">${lb.rows.filter(x => x.rank === r.rank).length > 1 ? 'T' : ''}${r.rank}</td>
        <td class="p${meta.me?.id === r.member_id ? ' me' : ''}"><a href="#/player/${esc(r.member_id)}">${photoBox(r.photo, r.name, 'th')}<span class="nm"><b>${esc(r.name)}</b><small>${r.mbti ? esc(r.mbti) : '&nbsp;'}</small></span></a></td>
        <td class="avg">${fmt1(r.avg)}</td><td>${r.best}</td><td>${r.rounds}</td></tr>`).join('')}
    </tbody></table>` : `<div class="lb-empty"><b>—</b><p>${season === 'all' ? '' : `${season} 시즌 `}${typeKo} 기록 미측정<br>${type === 'screen' ? '스크린 기록은 운영진이 등록하면 바로 집계됩니다.' : '등록된 기록이 없습니다.'}</p></div>`}
    <p class="note">AVG 평균 타수(소수 첫째 자리 표시, 순위는 반올림 전 값 기준) · BEST 최저타 · RDS 경기수 · T 공동 순위.<br>코스 난이도 보정 없는 단골집 내부 평균 랭킹입니다.${season !== 'all' && type === 'field' ? ' 날짜 미상 기록은 역대 통합에만 반영됩니다.' : ''}</p>`;
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => go(b.dataset.t, meta.seasons[b.dataset.t].includes(season) ? season : (season === 'all' ? 'all' : meta.season)));
  $('#seasonSel').onchange = e => go(type, e.target.value);
  view.querySelectorAll('tbody tr[data-id]').forEach(tr => tr.onclick = e => { if (!e.target.closest('a')) location.hash = `#/player/${tr.dataset.id}`; });
}

// ───────── 정라신청서 (안내 페이지만, 접수 없음)
function renderApply() {
  document.title = '정라신청서 | 미사 단골집';
  view.innerHTML = `<section class="apply">
    <div class="eyebrow">2027 SEASON</div>
    <h2>정라신청서</h2>
    <p>2027년 정기라운딩 참석 신청 페이지입니다. 신청 일정과 양식은 추후 확정됩니다.</p>
    <ul>
      <li><span>신청 기간</span><span>추후 안내</span></li>
      <li><span>라운딩 일정 · 골프장</span><span>추후 안내</span></li>
      <li><span>모집 정원</span><span>추후 안내</span></li>
      <li><span>취소 · 변경 규정</span><span>추후 안내</span></li>
    </ul>
    <p class="muted" style="font-size:13px">현재는 신청을 받지 않습니다. 세부 내용이 확정되면 이 페이지에서 신청할 수 있도록 열어 드릴 예정입니다.</p>
  </section>`;
}

// ───────── 관리자 (#/admin, 메뉴에 노출하지 않음)
let admTab = 'rounds', admRound = null, admMemberFilter = '';
async function renderAdmin() {
  if (!meta) await loadMeta();
  document.title = '관리자 | 미사 단골집';
  if (!meta.admin) {
    view.innerHTML = `<section class="adm"><div class="eyebrow">ADMIN</div><h2>관리자 로그인</h2>
      ${meta.admin_enabled ? `<form id="admLogin" style="max-width:360px"><label for="admPw">PASSWORD</label><input id="admPw" type="password" required autocomplete="current-password" style="margin:9px 0"><button>로그인 <span>→</span></button><p id="msg" role="status"></p></form>` : '<p class="muted">관리자 비밀번호(ADMIN_PASSWORD)가 설정되지 않았습니다.</p>'}</section>`;
    const f = $('#admLogin');
    if (f) f.onsubmit = async e => { e.preventDefault(); try { await api('/admin/login', { method: 'POST', body: { password: $('#admPw').value } }); await loadMeta(); renderAdmin(); } catch (x) { $('#msg').textContent = x.message; } };
    return;
  }
  const st = await api('/admin/state');
  const memberById = new Map(st.members.map(m => [m.id, m]));
  const tabs = [['rounds', '경기 기록'], ['members', '회원'], ['settings', '설정'], ['history', '변경 이력'], ['album', '앨범']];
  view.innerHTML = `<section class="adm"><div class="eyebrow">ADMIN</div><h2>관리자</h2>
    <div class="row" style="justify-content:space-between"><span class="muted" style="font-size:12px">회원 ${st.members.length} · 경기 ${st.rounds.length} · 기록 ${st.scores.length}</span><button class="mini" id="admOut">로그아웃</button></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button type="button" aria-pressed="${admTab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="flash" id="flash"></div><div id="admBody"></div></section>`;
  view.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { admTab = b.dataset.tab; renderAdmin(); });
  $('#admOut').onclick = async () => { await api('/session/logout', { method: 'POST' }); await loadMeta(); renderAdmin(); };
  const flash = t => { $('#flash').innerHTML = t; };
  const act = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) sessionStorage.setItem('admFlash', typeof okMsg === 'function' ? okMsg(r) : okMsg); await renderAdmin(); } catch (x) { flash(esc(x.message)); } };
  const saved = sessionStorage.getItem('admFlash'); if (saved) { flash(saved); sessionStorage.removeItem('admFlash'); }
  const body = $('#admBody');
  const memberLabel = m => `${m.name} · ${STATUS_KO[m.status]} · ${m.id.slice(0, 4)}`;

  if (admTab === 'rounds') {
    const rounds = [...st.rounds].sort((a, b) => (b.date || '0000').localeCompare(a.date || '0000'));
    if (!admRound || !rounds.find(r => r.id === admRound)) admRound = rounds[0]?.id || null;
    const r = rounds.find(x => x.id === admRound);
    const scores = r ? st.scores.filter(s => s.round_id === r.id).sort((a, b) => a.strokes - b.strokes) : [];
    body.innerHTML = `
      <div class="sec-title" style="margin-top:0">새 경기 등록</div>
      <form id="newRound" class="row"><select id="nrType"><option value="field">필드</option><option value="screen">스크린</option></select><input id="nrDate" type="date" aria-label="날짜(모르면 비움)"><input id="nrCourse" placeholder="골프장/장소" required><button>추가</button></form>
      <div class="sec-title">경기 선택</div>
      <div class="rounds-list">${rounds.map(x => `<button type="button" data-round="${x.id}" aria-pressed="${x.id === admRound}"><span>${x.type === 'screen' ? '[스크린] ' : ''}${x.date || '날짜 미상'} · ${esc(x.course)}</span><span class="muted">${x.score_count}명</span></button>`).join('') || '<p class="muted">경기가 없습니다.</p>'}</div>
      ${r ? `<div class="sec-title">경기 정보</div>
      <form id="editRound" class="row"><select id="erType"><option value="field" ${r.type === 'field' ? 'selected' : ''}>필드</option><option value="screen" ${r.type === 'screen' ? 'selected' : ''}>스크린</option></select><input id="erDate" type="date" value="${r.date || ''}"><input id="erCourse" value="${esc(r.course)}" required><button>저장</button><button type="button" class="mini danger" id="delRound">경기 삭제</button></form>
      <p class="muted" style="font-size:11px">${r.source_key ? `원본: ${esc(r.source_key)}` : '관리자 등록 경기'}${r.date ? '' : ' · 날짜 미상 경기는 시즌 순위에서 제외되고 역대에만 반영됩니다.'}</p>
      <div class="sec-title">기록 (${scores.length}명)</div>
      <form id="addScore" class="row"><input id="asMember" list="memberList" placeholder="회원 이름 검색" required><input id="asStrokes" type="number" inputmode="numeric" min="50" max="200" placeholder="타수" required style="flex:0 0 90px"><button>저장</button></form>
      <datalist id="memberList">${st.members.map(m => `<option value="${esc(memberLabel(m))}"></option>`).join('')}</datalist>
      <div class="scroll"><table><thead><tr><th>회원</th><th>타수</th><th>원본</th><th></th></tr></thead><tbody>
        ${scores.map(s => { const m = memberById.get(s.member_id); return `<tr><td>${esc(m?.name || '?')}${m && m.status !== 'active' ? ` <span class="tag">${STATUS_KO[m.status]}</span>` : ''}</td><td><input type="number" min="50" max="200" value="${s.strokes}" data-score-m="${s.member_id}" inputmode="numeric"></td><td class="muted" style="font-size:11px">${esc(s.source_ref || '관리자')}</td><td><button class="mini danger" data-del-m="${s.member_id}">삭제</button></td></tr>`; }).join('')}
      </tbody></table></div>` : ''}`;
    body.querySelectorAll('[data-round]').forEach(b => b.onclick = () => { admRound = b.dataset.round; renderAdmin(); });
    $('#newRound').onsubmit = e => { e.preventDefault(); act(async () => { const x = await api('/admin/rounds', { method: 'POST', body: { type: $('#nrType').value, date: $('#nrDate').value || null, course: $('#nrCourse').value } }); admRound = x.id; }, '경기를 추가했습니다.'); };
    if (r) {
      $('#editRound').onsubmit = e => { e.preventDefault(); act(() => api(`/admin/rounds/${r.id}`, { method: 'PATCH', body: { type: $('#erType').value, date: $('#erDate').value || null, course: $('#erCourse').value } }), '경기 정보를 저장했습니다.'); };
      $('#delRound').onclick = () => { if (confirm('이 경기를 삭제할까요? (기록이 있으면 삭제되지 않습니다)')) act(() => api(`/admin/rounds/${r.id}`, { method: 'DELETE' }), '경기를 삭제했습니다.'); };
      $('#addScore').onsubmit = e => {
        e.preventDefault();
        const label = $('#asMember').value;
        const m = st.members.find(x => memberLabel(x) === label) || (st.members.filter(x => x.name === label.trim()).length === 1 ? st.members.find(x => x.name === label.trim()) : null);
        if (!m) { flash('회원을 목록에서 선택해 주세요. (동명이인은 ID 앞자리로 구분)'); return; }
        act(() => api('/admin/scores', { method: 'PUT', body: { member_id: m.id, round_id: r.id, strokes: $('#asStrokes').value } }), `${esc(m.name)} 기록을 저장했습니다.`);
      };
      body.querySelectorAll('[data-score-m]').forEach(inp => inp.onchange = () => act(() => api('/admin/scores', { method: 'PUT', body: { member_id: inp.dataset.scoreM, round_id: r.id, strokes: inp.value } }), '기록을 수정했습니다. 순위가 즉시 다시 계산됩니다.'));
      body.querySelectorAll('[data-del-m]').forEach(b => b.onclick = () => { if (confirm('이 기록을 삭제할까요?')) act(() => api('/admin/scores', { method: 'PUT', body: { member_id: b.dataset.delM, round_id: r.id, strokes: null } }), '기록을 삭제했습니다.'); });
    }
  }

  if (admTab === 'members') {
    const order = { review: 0, active: 1, former: 2 };
    const list = st.members.filter(m => !admMemberFilter || m.name.includes(admMemberFilter)).sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name, 'ko'));
    body.innerHTML = `
      <div class="sec-title" style="margin-top:0">회원 추가</div>
      <form id="newMember" class="row"><input id="nmName" placeholder="이름" required maxlength="20"><select id="nmStatus"><option value="active">활동</option><option value="review">검토 필요</option><option value="former">탈퇴</option></select><button>추가</button></form>
      <p class="muted" style="font-size:12px;line-height:1.6">‘검토 필요’는 명부와 이름이 정확히 일치하지 않는 기록입니다(예: 별명/오타 의심). 자동 병합하지 않으니 확인 후 상태를 바꾸거나 ‘병합’으로 기존 회원에 합쳐 주세요. 수정 코드는 회원 본인에게만 전달하세요(14일 유효, 1회용, 재발급 시 이전 코드와 기존 로그인은 무효).</p>
      <div class="row"><input id="memFilter" placeholder="이름 필터" value="${esc(admMemberFilter)}"></div>
      <div class="scroll"><table><thead><tr><th>이름</th><th>상태</th><th>기록</th><th>관리</th></tr></thead><tbody>
      ${list.map(m => `<tr class="st-${m.status}"><td>${esc(m.name)}${m.aliases?.length ? `<br><span class="muted" style="font-size:11px">원본 표기: ${esc(m.aliases.join(', '))}</span>` : ''}${m.note ? `<br><span class="muted" style="font-size:11px">${esc(m.note)}</span>` : ''}<br><span class="muted" style="font-size:11px">${m.has_password ? '본인 비번 설정됨' : '초기 비번 사용'}</span></td>
        <td><select data-status="${m.id}">${Object.entries(STATUS_KO).map(([k, v]) => `<option value="${k}" ${m.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
        <td>${m.score_count}</td>
        <td style="white-space:nowrap"><button class="mini" data-resetpw="${m.id}">비번 초기화</button> <button class="mini" data-rename="${m.id}">이름</button> <button class="mini" data-merge="${m.id}">병합</button> <button class="mini danger" data-delm="${m.id}">삭제</button></td></tr>`).join('')}
      </tbody></table></div>`;
    $('#memFilter').oninput = e => { admMemberFilter = e.target.value.trim(); const pos = e.target.selectionStart; renderAdmin().then(() => { const f = $('#memFilter'); f.focus(); f.setSelectionRange(pos, pos); }); };
    $('#newMember').onsubmit = e => {
      e.preventDefault();
      const name = $('#nmName').value, status = $('#nmStatus').value;
      act(async () => {
        try { return await api('/admin/members', { method: 'POST', body: { name, status } }); }
        catch (x) { if (x.status === 409 && confirm(`${x.message}\n\n동명이인으로 새로 등록할까요?`)) return api('/admin/members', { method: 'POST', body: { name, status, allow_duplicate: true } }); throw x; }
      }, '회원을 추가했습니다.');
    };
    body.querySelectorAll('[data-status]').forEach(s => s.onchange = () => act(() => api(`/admin/members/${s.dataset.status}`, { method: 'PATCH', body: { status: s.value } }), '상태를 변경했습니다.'));
    body.querySelectorAll('[data-rename]').forEach(b => b.onclick = () => { const m = memberById.get(b.dataset.rename); const n = prompt('새 이름', m.name); if (n && n.trim() !== m.name) act(() => api(`/admin/members/${m.id}`, { method: 'PATCH', body: { name: n } }), '이름을 변경했습니다.'); });
    body.querySelectorAll('[data-delm]').forEach(b => b.onclick = () => {
      const m = memberById.get(b.dataset.delm);
      const msg = m.score_count
        ? `${m.name} 님과 기록 ${m.score_count}건을 모두 삭제할까요?\n되돌릴 수 없으며, 원본을 다시 적재해도 이 이름은 제외됩니다.\n(기록을 남기려면 '탈퇴'로 바꾸세요)`
        : `${m.name} 님을 삭제할까요?`;
      if (confirm(msg)) act(() => api(`/admin/members/${m.id}${m.score_count ? '?with_scores=1' : ''}`, { method: 'DELETE' }), '삭제했습니다.');
    });
    body.querySelectorAll('[data-resetpw]').forEach(b => b.onclick = () => {
      const m = memberById.get(b.dataset.resetpw);
      if (confirm(`${m.name} 님의 비밀번호를 초기화할까요?\n공통 초기 비밀번호로 다시 들어가 새 비밀번호를 정하게 되며, 기존 로그인은 모두 해제됩니다.`)) act(() => api(`/admin/members/${m.id}/reset-password`, { method: 'POST' }), `${m.name} 님 비밀번호를 초기화했습니다.`);
    });
    body.querySelectorAll('[data-merge]').forEach(b => b.onclick = () => {
      const src = memberById.get(b.dataset.merge);
      const target = prompt(`‘${src.name}’의 기록을 합칠 대상 회원 이름을 입력하세요.\n(병합 후 ‘${src.name}’ 항목은 삭제됩니다)`);
      if (!target) return;
      const cands = st.members.filter(x => x.name === target.trim() && x.id !== src.id);
      if (cands.length !== 1) { flash(cands.length ? '같은 이름이 여러 명입니다. 먼저 이름을 구분해 주세요.' : '대상 회원을 찾을 수 없습니다.'); return; }
      if (confirm(`${src.name}(${src.score_count}건) → ${cands[0].name} 로 병합할까요? 되돌릴 수 없습니다.`)) act(() => api(`/admin/members/${src.id}/merge`, { method: 'POST', body: { into: cands[0].id } }), r => `${r.moved}건을 병합했습니다.`);
    });
  }

  if (admTab === 'settings') {
    const s = st.settings;
    body.innerHTML = `<form id="setForm" style="max-width:420px">
      <label for="sMin">순위 반영 최소 경기수</label><input id="sMin" type="number" min="1" max="50" value="${s.min_rounds}" style="margin:9px 0 16px">
      <label for="sBio">한 줄 소개 최대 글자 수</label><input id="sBio" type="number" min="10" max="200" value="${s.bio_max}" style="margin:9px 0 16px">
      <label style="display:flex;gap:10px;align-items:center;letter-spacing:0;font-size:14px;color:#f4f1e8;margin-bottom:16px"><input id="sFormer" type="checkbox" ${s.include_former_in_ranking ? 'checked' : ''} style="width:auto;margin:0"> 탈퇴 회원도 순위·검색에 포함</label>
      <label for="sInit">회원 공통 초기 비밀번호 ${s.initial_password_set ? '(설정됨 · 바꿀 때만 입력)' : '(미설정 — 회원 로그인 불가)'}</label><input id="sInit" type="text" minlength="4" maxlength="64" autocomplete="off" placeholder="새 초기 비밀번호" style="margin:9px 0 6px">
      <p class="note" style="margin:0 0 16px">본인 비밀번호를 아직 정하지 않은 회원만 사용합니다. 첫 로그인 후 반드시 본인 비밀번호로 바꾸게 됩니다.</p>
      <button>저장 <span>✓</span></button></form>
      <p class="note">기본값(잠정): 최소 1경기, 소개 50자, 탈퇴 회원 순위 제외(기록은 보존). 운영진 확정 후 조정하세요.</p>`;
    $('#setForm').onsubmit = e => { e.preventDefault(); act(() => api('/admin/settings', { method: 'PATCH', body: { min_rounds: Number($('#sMin').value), bio_max: Number($('#sBio').value), include_former_in_ranking: $('#sFormer').checked, ...($('#sInit').value ? { member_initial_password: $('#sInit').value } : {}) } }), '설정을 저장했습니다.'); };
  }

  if (admTab === 'album') {
    body.innerHTML = '<p class="muted">불러오는 중…</p>';
    try {
      const u = await api('/album/admin/usage');
      const mb = u.bytes / 1048576;
      body.innerHTML = `<table class="stats"><tbody>
        <tr><td>게시물</td><td><b>${u.posts}</b></td></tr><tr><td>사진</td><td><b>${u.photos}</b></td></tr>
        <tr><td>저장 용량 (원본+썸네일)</td><td><b>${mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`}</b></td></tr>
        <tr><td>무료 한도 1GB 대비</td><td><b>${(mb / 10.24).toFixed(1)}%</b></td></tr></tbody></table>
        <p class="note">관리자는 모든 게시물·댓글을 수정/삭제할 수 있습니다(각 게시물의 ··· 메뉴). 게시물을 삭제하면 사진 파일·좋아요·댓글도 함께 지워집니다.</p>`;
    } catch (x) { body.innerHTML = `<p class="muted">${esc(x.message)}</p>`; }
  }

  if (admTab === 'history') {
    const roundById = new Map(st.rounds.map(r => [r.id, r]));
    const ACT = { import: '초기 적재', create: '추가', update: '수정', delete: '삭제' };
    body.innerHTML = `<div class="scroll"><table><thead><tr><th>시각</th><th>작업</th><th>회원</th><th>경기</th><th>타수</th></tr></thead><tbody>
      ${st.history.map(h => { const r = roundById.get(h.round_id); return `<tr><td style="font-size:11px">${new Date(h.at).toLocaleString('ko-KR')}</td><td>${esc(ACT[h.action] || h.action)}</td><td>${esc(memberById.get(h.member_id)?.name || '-')}</td><td style="font-size:12px">${r ? `${r.date || '?'} ${esc(r.course)}` : '-'}</td><td>${h.old_strokes ?? ''}${h.old_strokes != null && h.new_strokes != null && h.old_strokes !== h.new_strokes ? ' → ' : ''}${h.old_strokes !== h.new_strokes ? (h.new_strokes ?? '') : ''}</td></tr>`; }).join('')}
    </tbody></table></div><p class="note">최근 200건</p>`;
  }
}

// ───────── 오늘의 한마디 (메인)
let pendingEdit = null;
function timeAgo(iso) {
  const t = new Date(iso), diff = (Date.now() - t) / 1000;
  if (diff < 60) return '방금';
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }).format(t);
}
function setTalkOpen(open) {
  const box = $('#talkForm'), t = $('#talkToggle');
  box.hidden = !open; t.setAttribute('aria-expanded', String(open)); t.textContent = open ? '닫기' : '한마디 쓰기 ✎';
  if (open) $('input', box)?.focus();
}
if ($('#talkToggle')) $('#talkToggle').onclick = () => setTalkOpen($('#talkForm').hidden);
async function renderTalk() {
  const box = $('#talkForm'), list = $('#talkList');
  if (!box || !list) return; // 예전 화면이 캐시된 경우에도 나머지 기능은 동작
  let data;
  try { data = await api('/chats'); }
  catch (x) { list.innerHTML = `<li class="talk-empty">${esc(x.message)}</li>`; return; }
  const me = data.me;
  if (me && !me.must_change) {
    box.innerHTML = `<form id="talkPost" class="talk-form"><label for="talkText">${esc(me.name)} 님의 한마디</label>
      <div class="talk-row"><input id="talkText" maxlength="${data.max}" required placeholder="한마디로 표현해 봐요" autocomplete="off"><button aria-label="남기기">남기기</button></div>
      <p class="talk-msg" role="status"></p></form>`;
    $('#talkPost').onsubmit = async e => {
      e.preventDefault();
      try { await api('/chats', { method: 'POST', body: { text: $('#talkText').value } }); $('#talkText').value = ''; await renderTalk(); setTalkOpen(false); }
      catch (x) { $('.talk-msg', box).textContent = x.message; }
    };
  } else if (me) {
    box.innerHTML = `<p class="talk-msg">${esc(me.name)} 님, 본인 비밀번호를 먼저 정해야 한마디를 남길 수 있어요. <a class="linkbtn" href="#/player/${esc(me.id)}" id="talkSetPw">비밀번호 정하기 →</a></p>`;
    $('#talkSetPw').onclick = () => { pendingEdit = me.id; };
  } else {
    box.innerHTML = `<form id="talkLogin" class="talk-form"><label>본인 확인 후 남길 수 있어요</label>
      <div class="talk-row"><input id="talkName" required placeholder="이름" autocomplete="off"><input id="talkPw" type="password" required placeholder="비밀번호" autocomplete="current-password"><button>확인</button></div>
      <p class="talk-msg" role="status">처음이라면 운영진이 공지한 초기 비밀번호로 들어온 뒤 본인 비밀번호를 정하게 됩니다.</p></form>`;
    $('#talkLogin').onsubmit = async e => {
      e.preventDefault();
      const msg = $('.talk-msg', box);
      try {
        const { results } = await api(`/search?q=${encodeURIComponent($('#talkName').value.trim())}`);
        if (!results.length) throw new Error('등록된 회원을 찾을 수 없습니다.');
        if (results.length > 1) throw new Error('같은 이름의 회원이 있어요. 이름 검색 → 내 프로필의 ‘프로필 수정’에서 본인 확인해 주세요.');
        const r = await api('/session/member', { method: 'POST', body: { member_id: results[0].id, password: $('#talkPw').value } });
        await loadMeta();
        if (r.must_change) { pendingEdit = results[0].id; location.hash = `#/player/${results[0].id}`; return; }
        await renderTalk(); setTalkOpen(true);
      } catch (x) { msg.textContent = x.message; }
    };
  }
  list.innerHTML = data.chats.length ? data.chats.map(c => `<li>${esc(c.text)} <span class="talk-by">(<a href="#/player/${esc(c.member_id)}">${esc(c.name)}</a>)</span> <time datetime="${esc(c.created_at)}">${timeAgo(c.created_at)}</time>${c.mine || meta?.admin ? ` <button class="talk-del" data-del="${esc(c.id)}" aria-label="삭제">×</button>` : ''}</li>`).join('')
    : `<li class="talk-empty">최근 ${data.days || 7}일 동안 남긴 한마디가 없어요. 첫 이야기를 남겨 주세요.</li>`;
  list.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('이 한마디를 삭제할까요?')) return;
    try { await api(`/chats/${b.dataset.del}`, { method: 'DELETE' }); renderTalk(); } catch (x) { alert(x.message); }
  });
}

loadMeta().then(router).catch(e => { console.error(e); router(); });
