/* =========================================================
   長篇捲動敘事模板：主程式（訪客畫面與編輯畫面共用）
   內容放在 content/site-data.js；這個檔案只負責排版、換頁與捲動效果。
   ========================================================= */
(function () {
  'use strict';
  const App = window.App = {
    mode: 'view', data: null, route: {},
    resolve: r => r || '',
    hooks: { changed() {}, action() {}, snapshot() {}, confirm(m, y) { y(); }, routed() {} },
  };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Math.random().toString(36).slice(2, 8);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  App.esc = esc; App.uid = uid;
  const isEdit = () => App.mode === 'edit';

  /* 空白標記 */
  const PH = {
    brand: '［網站名稱］', navLabel: '［選單名稱］', heroEn: '［Title］', heroZh: '［頁面標題］', heroSub: '［副標，可留空］', secLabel: '［標籤，可留空］',
    secTitle: '［小節標題］', thumb: '［小節縮圖］', bg: '［放入小節背景圖片或影片］', cap: '［背景圖說］', src: '［來源］',
    para: '［待填內文］', slide: '［放入全幅圖片］', fig: '［放入圖片］', desc: '［圖片說明］', label: '［標籤文字］',
    year: '［年份］', unit: '［單位］', yearText: '［這一年的說明］', video: '［放入影片］', name: '［名稱］',
    cardImg: '［放入直式圖片］', cardText: '［卡片說明］', colImg: '［放入直幅圖片］', colTitle: '［標題］', colText: '［說明文字］', colCap: '［圖說］',
    footBig: '［Site Name］', footZh: '［網站中文名稱］', newsTitle: '［訂閱區標題］', newsText: '［訂閱說明文字］',
    copyright: '［版權文字］', contact: '［聯絡資訊］', updated: '［最後更新日期］', linkLabel: '［連結名稱］',
    pageTitle: '［頁面標題］', pageBody: '［待填內文］', pageImg: '［放入圖片，可留空］',
    ppImg: '［放入人物意象圖］', ppName: '［人物姓名］', ppText: '［這個人的生平］', ppQuote: '［引文，可留空］',
    tlSub: '［副標，可留空］', tlWhen: '［時間，可留空］', tlTitle: '［事件標題］', tlBody: '［事件說明］', tlNote: '［年份補充，可留空］', tlSrc: '［資料來源標題］',
  };
  App.PH = PH;

  /* 介面文字的預設值（可在網站設定修改） */
  const UI_DEFAULT = { sections: 'Sections', chapters: 'Chapters', next: '下一節：', nextPage: '下一章：', goNext: '前往下一章', enlarge: '點圖片可以放大', close: '關閉', scrollHint: '捲動來繼續瀏覽', read: '已閱畢', sectionNav: '小節列表', srcLabel: '出處：', soon: 'coming soon', emailPh: 'Email', subscribe: '訂閱', back: '回到上一頁', closeNav: '關閉小節列表', menu: '選單', sound: '聲音開關' };
  const ui = k => (App.data.site.ui && App.data.site.ui[k]) || UI_DEFAULT[k];
  App.UI_DEFAULT = UI_DEFAULT;

  const ICON = {
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6" stroke-linecap="round"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" stroke-linecap="round"/></svg>',
  };

  /* ---------- 讀寫資料 ---------- */
  function getP(path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), App.data); }
  function setP(path, v) { const ks = path.split('.'), last = ks.pop(); const o = ks.reduce((o, k) => (o[k] == null ? (o[k] = {}) : o[k]), App.data); o[last] = v; }
  App.getP = getP; App.setP = setP;

  function txt(path, ph, opt = {}) {
    const v = getP(path) || '';
    if (isEdit()) return `<span class="ed${opt.multi ? ' ed-multi' : ''}" data-path="${path}" data-ph="${esc(PH[ph] || ph)}" spellcheck="false">${esc(v)}</span>`;
    if (!v) return opt.optional ? '' : `<span class="ph-t">${esc(PH[ph] || ph)}</span>`;
    return opt.multi ? `<span class="pre">${esc(v)}</span>` : esc(v);
  }
  const isVideo = r => /\.(mp4|webm|mov)$/i.test(r || '') || /^file:.*#v$/.test(r || '');
  function media(path, ph, opt = {}) {
    const r = getP(path), src = r ? App.resolve(r) : '';
    let h;
    if (src && (opt.video || isVideo(r) || getP(path + 'Type') === 'video')) h = `<video src="${esc(src)}" autoplay muted loop playsinline preload="metadata"></video>`;
    else if (src) h = `<img src="${esc(src)}" alt="${esc(opt.alt || '')}"${opt.eager ? '' : ' loading="lazy"'}>`;
    else h = `<div class="frame">${esc(PH[ph] || ph)}</div>`;
    if (isEdit()) {
      const kind = opt.video ? 'video' : opt.both ? 'both' : 'image';
      h += `<span class="ed-img">${kind !== 'video' ? `<button type="button" data-act="img" data-path="${path}">${src ? '換圖' : '上傳圖片'}</button>` : ''}${kind !== 'image' ? `<button type="button" data-act="vid" data-path="${path}">${src && kind === 'video' ? '換影片' : '上傳影片'}</button>` : ''}${src ? `<button type="button" data-act="img-del" data-path="${path}">移除</button>` : ''}</span>`;
    }
    return h;
  }
  function ctl(list, i, label) {
    return isEdit() ? `<span class="ed-ctl" data-list="${list}" data-i="${i}"><b>${esc(label)}</b><button type="button" data-act="up" title="往前移">↑</button><button type="button" data-act="down" title="往後移">↓</button><button type="button" data-act="del">刪除</button></span>` : '';
  }
  const addBtn = (list, kind, label) => (isEdit() ? `<button type="button" class="ed-add" data-act="add" data-list="${list}" data-kind="${kind}">＋ ${esc(label)}</button>` : '');

  /* ---------- 空白資料 ---------- */
  const BLOCK_NAMES = { text: '文字段落', slides: '全幅圖片輪播', split: '左右分欄（文字＋圖片）', years: '年份分欄', videos: '四格影片', cards: '卡片列', triple: '三欄圖片', people: '人物介紹' };
  App.BLOCK_NAMES = BLOCK_NAMES;
  const blank = {
    para: () => '',
    slideItem: () => ({ image: '', caption: '', source: '' }),
    splitItem: () => ({ image: '', source: '', desc: '', label: '' }),
    yearItem: () => ({ year: '', text: '' }),
    video: () => ({ video: '', name: '' }),
    card: () => ({ image: '', source: '', year: '', unit: '', text: '' }),
    col: () => ({ image: '', title: '', text: '', caption: '' }),
    link: () => ({ label: '', url: '' }),
    person: () => ({ image: '', name: '', text: '', quote: '' }),
    people: () => ({ type: 'people', items: [blank.person(), blank.person()] }),
    text: () => ({ type: 'text', paras: ['', ''] }),
    slides: () => ({ type: 'slides', items: [blank.slideItem(), blank.slideItem(), blank.slideItem()] }),
    split: () => ({ type: 'split', side: 'left', paras: [''], items: [blank.splitItem(), blank.splitItem(), blank.splitItem()] }),
    years: () => ({ type: 'years', items: [blank.yearItem(), blank.yearItem(), blank.yearItem()], image: '', source: '', desc: '' }),
    videos: () => ({ type: 'videos', items: [blank.video(), blank.video(), blank.video(), blank.video()] }),
    cards: () => ({ type: 'cards', items: [blank.card(), blank.card(), blank.card(), blank.card(), blank.card()] }),
    triple: () => ({ type: 'triple', items: [blank.col(), blank.col(), blank.col()] }),
    section: () => ({ id: uid('s'), title: '', label: '', hideTitle: false, thumb: '', bg: '', bgType: '', bgCaption: '', bgSource: '', bgSourceUrl: '', blocks: [blank.text()] }),
    page: () => ({ id: uid('chapter-'), kind: 'chapter', navLabel: '', status: 'open', heroEn: '', heroZh: '', heroSub: '', index: '', sections: [blank.section()] }),
    extra: () => ({ id: uid('page-'), navLabel: '', title: '', image: '', body: '' }),
  };
  App.blank = blank;

  function normalize(d) {
    d.siteId = d.siteId || 'story';
    d.site = Object.assign({ brand: '', footBig: '', footZh: '', newsTitle: '', newsText: '', newsShow: true, footShow: true, formUrl: '', copyright: '', contact: '', updated: '', links: [], audio: '', audioCredit: '', ui: {} }, d.site || {});
    d.site.ui = Object.assign({}, d.site.ui || {});
    d.pages = (d.pages || []).map(p => {
      p = Object.assign({ kind: 'chapter', navLabel: '', status: 'open', heroEn: '', heroZh: '', heroSub: '', index: '', sections: [] }, p);
      p.sections = p.sections.map(s => { s = Object.assign(blank.section(), s); s.blocks = (s.blocks || []).map(b => Object.assign(blank[b.type] ? blank[b.type]() : blank.text(), b)); return s; });
      return p;
    });
    d.extras = (d.extras || []).map(x => Object.assign(blank.extra(), x));
    return d;
  }
  App.normalize = normalize;

  /* ---------- 網址 ---------- */
  function parse() {
    const h = decodeURIComponent(location.hash.slice(1));
    const D = App.data, first = (D.pages.find(p => p.status !== 'soon') || D.pages[0] || {}).id;
    let id = h || first, sec = null;
    const m = /^(.*)-section-(\d+)$/.exec(h);
    if (m) { id = m[1]; sec = +m[2] - 1; }
    if (D.pages.some(p => p.id === id)) return { name: 'page', id, sec };
    if (D.extras.some(p => p.id === id)) return { name: 'extra', id };
    return { name: 'page', id: first, sec: null };
  }
  const secHash = (pid, i) => `${pid}-section-${String(i + 1).padStart(2, '0')}`;

  /* ---------- 讀過的小節（存在訪客自己的瀏覽器） ---------- */
  function readSet(pid) { try { return JSON.parse(localStorage.getItem('story-read') || '{}')[pid] || []; } catch (_) { return []; } }
  function markRead(pid, i) {
    if (isEdit()) return;
    try {
      const all = JSON.parse(localStorage.getItem('story-read') || '{}'); const a = all[pid] || [];
      if (a.includes(i)) return; a.push(i); all[pid] = a; localStorage.setItem('story-read', JSON.stringify(all));
    } catch (_) {}
    $$(`[data-read-sec="${pid === '__pages' ? 'p' + i : i}"]`).forEach(e => e.classList.add('is-read'));
  }

  /* =========================================================
     固定外框：導覽列、小節列表、聲音按鈕
     ========================================================= */
  let navOpen = false, snavOpen = false;
  function renderNav() {
    const D = App.data, r = App.route;
    const first = (D.pages.find(p => p.status !== 'soon') || D.pages[0] || {}).id || '';
    const link = p => {
      const lab = esc(p.navLabel) || `<span class="ph-t">${PH.navLabel}</span>`;
      const cls = p.kind === 'intro' ? 'zh' : 'num';
      if (p.status === 'soon') return `<span class="nl ${cls} soon" tabindex="0" aria-disabled="true">${lab}<span class="tip">${esc(ui('soon'))}</span></span>`;
      return `<a class="nl ${cls}${r.id === p.id ? ' cur' : ''}" href="#${p.id}"${r.id === p.id ? ' aria-current="page"' : ''}>${lab}</a>`;
    };
    $('#nav').className = 'nav' + (navOpen ? ' open' : '') + (navHidden && !navOpen ? ' hide' : '');
    $('#nav').innerHTML = `<a class="brand" href="#${first}">${esc(D.site.brand) || `<span class="ph-t">${PH.brand}</span>`}</a>
      <div class="overlay" data-act="nav-close"></div>
      <div class="nav-menu" id="nav-menu">${D.pages.map(link).join('')}${D.extras.length ? '<span class="sep" aria-hidden="true"></span>' : ''}${D.extras.map(x => `<a class="nl x${r.id === x.id ? ' cur' : ''}" href="#${x.id}">${esc(x.navLabel) || `<span class="ph-t">${PH.navLabel}</span>`}</a>`).join('')}</div>
      <button class="burger${navOpen ? ' x' : ''}" type="button" data-act="burger" aria-expanded="${navOpen}" aria-controls="nav-menu" aria-label="${esc(ui('menu'))}"><i></i><i></i></button>`;
  }
  function renderSnav() {
    const r = App.route, p = curPage();
    const el = $('#snav');
    if (r.name !== 'page' || !p || p.sections.length < 2) { el.innerHTML = ''; el.className = 'snav'; return; }
    const read = readSet(p.id);
    el.className = 'snav' + (snavOpen ? ' open' : '') + (snavShow ? ' show' : '');
    el.innerHTML = `<div class="snav-box"><button class="snav-tog" type="button" data-act="snav" aria-expanded="${snavOpen}">${esc(ui('sectionNav'))}</button>
      <div class="snav-list">${p.sections.map((s, i) => `<a class="sn-card${i === curSec ? ' cur' : ''}${read.includes(i) ? ' is-read' : ''}" data-read-sec="${i}" href="#${secHash(p.id, i)}" data-act="goto" data-sec="${i}" aria-label="${i + 1} ${esc(s.title)}"><span class="sn-thumb">${thumbOf(s, true)}<span class="read-hint">${esc(ui('read'))}</span></span><span class="sn-num">${i + 1}</span><span class="sn-lab">${esc(s.title) || PH.secTitle}</span></a>`).join('')}</div>
      <button class="snav-x" type="button" data-act="snav-x" aria-label="${esc(ui('closeNav'))}"></button></div>`;
  }
  function thumbOf(s, small) {
    const r = s.thumb || (s.bg && !isVideo(s.bg) && s.bgType !== 'video' ? s.bg : '');
    return r ? `<img src="${esc(App.resolve(r))}" alt="" loading="lazy">` : `<span class="frame">${small ? '' : esc(PH.thumb)}</span>`;
  }
  function renderAudio() {
    const a = App.data.site.audio, el = $('#audio');
    if (!a) { el.innerHTML = ''; return; }
    const src = App.resolve(a), cur = el.querySelector('audio');
    if (cur && cur.dataset.ref === a) return;
    const credit = App.data.site.audioCredit || '';
    el.hidden = false;
    el.innerHTML = `<audio src="${esc(src)}" data-ref="${esc(a)}" loop preload="metadata"></audio><button class="audio-btn" type="button" data-act="audio" aria-pressed="false" aria-label="${esc(ui('sound'))}${credit ? '：' + esc(credit) : ''}"${credit ? ` title="${esc(credit)}"` : ''}>${ICON.soundOff}</button>`;
    const au = el.querySelector('audio'); au.volume = .7;
    // 找不到聲音檔時，不顯示按鈕
    au.addEventListener('error', () => { if (!isEdit()) el.hidden = true; });
  }
  const curPage = () => App.data.pages.find(p => p.id === App.route.id);

  /* =========================================================
     頁面內容
     ========================================================= */
  function renderBlock(b, bp, pid) {
    const items = (list, fn) => b.items.map((it, i) => fn(it, `${bp}.items.${i}`, i)).join('');
    const paras = (path, list) => list.map((_, i) => `<p class="ts-p">${isEdit() ? `<span class="ed-ctl inline-ctl" data-list="${path}" data-i="${i}"><button type="button" data-act="up">↑</button><button type="button" data-act="down">↓</button><button type="button" data-act="del">刪除</button></span>` : ''}${txt(`${path}.${i}`, 'para', { multi: true })}</p>`).join('') + addBtn(path, 'para', '新增段落');
    switch (b.type) {
      case 'text':
        return `<div class="ts-group${b.black ? ' on-black' : ''}${b.quote ? ' is-quote' : ''}">${paras(`${bp}.paras`, b.paras)}</div>`;
      case 'slides':
        return `<div class="slides">${items(b.items, (it, ip, i) => `<i class="mk"${i ? ' data-fx="slide"' : ''}></i>
          <div class="slide"${i ? ' style="opacity:0;pointer-events:none"' : ''}><div class="slide-img slot">${media(`${ip}.image`, 'slide')}</div>${ctl(`${bp}.items`, i, '圖片 ' + (i + 1))}</div>
          <div class="slide-cap"><div class="fig-caption"><div>${txt(`${ip}.caption`, 'cap', { multi: true })}</div><div class="fig-source">${txt(`${ip}.source`, 'src')}</div></div></div>`)}
          ${addBtn(`${bp}.items`, 'slideItem', '新增全幅圖片')}</div>`;
      case 'split':
        return `<div class="split side-${b.side === 'right' ? 'right' : 'left'}">
          <div class="split-text"><div>${isEdit() ? `<button type="button" class="ed-add" data-act="flip" data-path="${bp}.side">左右對調</button>` : ''}${paras(`${bp}.paras`, b.paras)}</div></div>
          <div class="split-slides">${items(b.items, (it, ip, i) => `<i class="mk"${i ? ' data-fx="slide"' : ''}></i>
            <div class="slide"${i ? ' style="opacity:0;pointer-events:none"' : ''}><div class="sfig slot">${media(`${ip}.image`, 'fig')}${isEdit() ? `<div class="hover-cap">${txt(`${ip}.source`, 'src')}</div>` : ''}</div>${it.desc || isEdit() ? `<div class="sdesc">${txt(`${ip}.desc`, 'desc', { multi: true })}</div>` : ''}${it.source && !isEdit() ? `<div class="ssrc">${esc(ui('srcLabel'))}${esc(it.source)}</div>` : ''}${ctl(`${bp}.items`, i, '圖片 ' + (i + 1))}</div>
            <div class="slide-lab">${it.label || isEdit() ? `<span class="lab">${txt(`${ip}.label`, 'label', { multi: true })}</span>` : ''}</div>`)}
            ${addBtn(`${bp}.items`, 'splitItem', '新增圖片')}</div></div>`;
      case 'years':
        return `<div class="split years">
          <div class="yr-col">${items(b.items, (it, ip, i) => `<div class="yr-num">${ctl(`${bp}.items`, i, '年份 ' + (i + 1))}${txt(`${ip}.year`, 'year', { optional: !!it.text })}</div>${!isEdit() && !it.text && it.year ? '' : `<div class="yr-box">${txt(`${ip}.text`, 'yearText', { multi: true })}</div>`}`)}${addBtn(`${bp}.items`, 'yearItem', '新增年份')}</div>
          <div class="split-text"><div class="sfig slot">${media(`${bp}.image`, 'fig')}${isEdit() ? `<div class="hover-cap">${txt(`${bp}.source`, 'src')}</div>` : ''}</div><div class="sdesc">${txt(`${bp}.desc`, 'desc', { multi: true })}</div>${b.source && !isEdit() ? `<div class="ssrc">${esc(ui('srcLabel'))}${esc(b.source)}</div>` : ''}</div></div>`;
      case 'videos':
        return `<div class="pin p-scale" data-fx="scale"><div class="pin-in"><div class="four">${items(b.items, (it, ip, i) => `<div class="vcell slot">${media(`${ip}.video`, 'video', { video: true })}<span class="vname">${txt(`${ip}.name`, 'name')}</span></div>`)}
          <button class="vsound" type="button" data-act="vsound" aria-pressed="false" aria-label="${esc(ui('sound'))}">${ICON.soundOff}</button></div></div></div>`;
      case 'cards':
        return `<div class="pin p-cards" data-fx="cards"><div class="pin-in"><div class="cards">${items(b.items, (it, ip, i) => `<div class="card">${ctl(`${bp}.items`, i, '卡片 ' + (i + 1))}<div class="cimg slot">${media(`${ip}.image`, 'cardImg')}${it.source || isEdit() ? `<div class="hover-cap">${txt(`${ip}.source`, 'src')}</div>` : ''}</div><div class="cyear"><b>${txt(`${ip}.year`, 'year')}</b><span>${txt(`${ip}.unit`, 'unit')}</span></div><div class="ctext">${txt(`${ip}.text`, 'cardText', { multi: true })}</div></div>`)}</div>${addBtn(`${bp}.items`, 'card', '新增卡片')}</div></div>`;
      case 'people':
        return `<div class="people">${items(b.items, (it, ip, i) => `<article class="person">${ctl(`${bp}.items`, i, '人物 ' + (i + 1))}<div class="pp-img slot">${media(`${ip}.image`, 'ppImg', { alt: it.name ? it.name + '意象圖' : '' })}</div>
          <div class="pp-body"><h3 class="pp-name">${txt(`${ip}.name`, 'ppName')}</h3><p class="pp-text">${txt(`${ip}.text`, 'ppText', { multi: true })}</p>${it.quote || isEdit() ? `<p class="pp-quote">${txt(`${ip}.quote`, 'ppQuote', { multi: true, optional: true })}</p>` : ''}</div></article>`)}
          ${addBtn(`${bp}.items`, 'person', '新增人物')}</div>`;
      case 'triple':
        return `<div class="pin p-triple" data-fx="triple"><div class="pin-in"><div class="triple">${items(b.items, (it, ip, i) => `<div class="tcol"><div class="tbg slot">${media(`${ip}.image`, 'colImg')}</div><h3 class="ttitle">${txt(`${ip}.title`, 'colTitle')}</h3><div class="tover"><div class="tcap fig-caption">${txt(`${ip}.caption`, 'colCap')}</div><div class="ttext">${txt(`${ip}.text`, 'colText', { multi: true })}</div></div>${ctl(`${bp}.items`, i, '欄 ' + (i + 1))}</div>`)}</div></div></div>`;
    }
    return '';
  }

  function pageThumb(q) {
    const s0 = q.sections[0] || {};
    const r = q.thumb || s0.thumb || (s0.bg && s0.bgType !== 'video' && !isVideo(s0.bg) ? s0.bg : '');
    return r ? `<img src="${esc(App.resolve(r))}" alt="" loading="lazy">` : `<span class="frame">${esc(PH.thumb)}</span>`;
  }
  function indexMode(p) { return p.index || (p.sections.length > 1 ? 'sections' : 'none'); }
  function renderIndex(p, read) {
    const mode = indexMode(p);
    if (mode === 'pages') {
      const D = App.data, pr = readSet('__pages');
      const list = D.pages.filter(q => q !== p);
      return `<div class="sec-index"><div class="idx-head">${esc(ui('chapters'))}</div><div class="idx-grid">${list.map(q => {
        const k = D.pages.indexOf(q), inner = `<span class="idx-num">${esc(q.navLabel) || k}</span><span class="idx-thumb">${pageThumb(q)}<span class="read-hint">${esc(q.status === 'soon' ? ui('soon') : ui('read'))}</span></span><span class="idx-lab">${esc(q.heroZh) || `<span class="ph-t">${PH.heroZh}</span>`}</span>`;
        return q.status === 'soon' ? `<span class="idx-card soon is-read">${inner}</span>` : `<a class="idx-card${pr.includes(k) ? ' is-read' : ''}" data-read-sec="p${k}" href="#${q.id}">${inner}</a>`;
      }).join('')}</div></div>`;
    }
    if (mode !== 'sections') return '';
    return `<div class="sec-index"><div class="idx-head">${esc(ui('sections'))}</div><div class="idx-grid">${p.sections.map((x, j) => `<a class="idx-card${read.includes(j) ? ' is-read' : ''}" data-read-sec="${j}" href="#${secHash(p.id, j)}" data-act="goto" data-sec="${j}"><span class="idx-num">${esc(x.label) || j + 1}</span><span class="idx-thumb">${thumbOf(x)}<span class="read-hint">${esc(ui('read'))}</span></span><span class="idx-lab">${esc(x.title) || `<span class="ph-t">${PH.secTitle}</span>`}</span></a>`).join('')}</div></div>`;
  }
  function renderPage(p) {
    const D = App.data, pi = D.pages.indexOf(p), pp = `pages.${pi}`;
    const read = readSet(p.id);
    const single = p.sections.length === 1 && p.kind !== 'intro';
    const noTitle = s => single || s.hideTitle;
    const heroFx = p.sections[0] && noTitle(p.sections[0]) && !isEdit() ? ' data-fx="title"' : '';
    const heroHTML = `<header class="hero"${heroFx}>${p.heroEn || isEdit() || !p.heroZh ? `<div class="hero-en">${txt(`${pp}.heroEn`, 'heroEn')}</div>` : ''}<h1 class="hero-zh">${txt(`${pp}.heroZh`, 'heroZh')}</h1>${p.heroSub || isEdit() ? `<p class="hero-sub">${txt(`${pp}.heroSub`, 'heroSub', { optional: true })}</p>` : ''}</header>`;
    const secs = p.sections.map((s, i) => {
      const sp = `${pp}.sections.${i}`;
      const next = p.sections[i + 1];
      const top = i === 0 ? heroHTML + renderIndex(p, read) : '';
      const edSec = isEdit() ? `<div class="ed-secbar">${ctl(`${pp}.sections`, i, '小節 ' + (i + 1))}<span class="ed-mini-f ed-bgctl">這一節的背景${s.bg ? (s.bgType === 'video' ? '（影片）' : '（圖片）') : '（未放入）'}：<button type="button" data-act="img" data-path="${sp}.bg">${s.bg ? '換成圖片' : '上傳圖片'}</button><button type="button" data-act="vid" data-path="${sp}.bg">${s.bg ? '換成影片' : '上傳影片'}</button>${s.bg ? `<button type="button" data-act="img-del" data-path="${sp}.bg">移除</button>` : ''}</span><span class="ed-mini-f">目錄縮圖：<span class="ed-thumb slot">${media(`${sp}.thumb`, 'thumb')}</span><small>沒放縮圖時會用背景圖片</small></span>${single ? '' : `<label class="ed-chk"><input type="checkbox" data-act="black" data-path="${sp}.hideTitle"${s.hideTitle ? ' checked' : ''}> 不顯示這一節的大標題</label>`}</div>` : '';
      const capShow = s.bgCaption || s.bgSource || isEdit() || !s.bg;
      const titleHTML = noTitle(s) ? '' : `<div class="title-group" data-fx="title"><div class="sh-num">${isEdit() ? `<span class="ed" data-path="${sp}.label" data-ph="${i + 1}" spellcheck="false">${esc(s.label)}</span>` : esc(s.label) || i + 1}</div><h2 class="sh-title">${txt(`${sp}.title`, 'secTitle')}</h2></div>`;
      return `<section class="sec${noTitle(s) ? ' no-title' : ''}" id="${secHash(p.id, i)}" data-sec="${i}">
        <div class="sec-bg"><div class="bg-media slot">${media(`${sp}.bg`, 'bg', { both: true, eager: i === 0 })}</div><div class="bg-mask"></div></div>
        ${top}${edSec}${titleHTML}
        <div class="cap-area">${capShow ? `<div class="fig-caption"><div>${txt(`${sp}.bgCaption`, 'cap', { multi: true, optional: !!s.bg })}</div><div class="fig-source">${s.bgSourceUrl && !isEdit() ? `<a href="${esc(s.bgSourceUrl)}" target="_blank" rel="noopener">${esc(s.bgSource) || PH.src}</a>` : txt(`${sp}.bgSource`, 'src', { optional: !!s.bg && !isEdit() })}</div></div>` : ''}</div>
        ${s.blocks.map((b, k) => (isEdit() ? `<div class="ed-block"><div class="ed-blockbar">${ctl(`${sp}.blocks`, k, BLOCK_NAMES[b.type] || b.type)}${b.type === 'text' ? `<label class="ed-chk"><input type="checkbox" data-act="black" data-path="${sp}.blocks.${k}.black"${b.black ? ' checked' : ''}> 黑色底</label>` : ''}</div>` : '') + renderBlock(b, `${sp}.blocks.${k}`, p.id) + (isEdit() ? '</div>' : '')).join('')}
        ${isEdit() ? `<div class="ed-addblock"><b>在這個小節加入：</b>${Object.entries(BLOCK_NAMES).map(([k, n]) => `<button type="button" class="ed-add" data-act="add" data-list="${sp}.blocks" data-kind="${k}">＋ ${n}</button>`).join('')}</div>` : ''}
        ${next ? `<div class="proc-wrap" data-fx="proc" data-sec="${i}"><div class="proc"><div>${esc(ui('next'))}</div><div class="proc-title">${esc(next.title) || `<span class="ph-t">${PH.secTitle}</span>`}</div><div class="proc-line"><i></i></div><div class="proc-hint">${esc(ui('scrollHint'))}</div></div></div>` : `<i class="mk" data-fx="end" data-sec="${i}"></i>`}
      </section>`;
    }).join('');
    const nextPage = D.pages.slice(pi + 1).find(q => q.status !== 'soon');
    const pend = nextPage ? `<div class="proc-wrap pend" data-fx="pend" data-page="${pi}"><div class="proc"><div>${esc(ui('nextPage'))}</div><a class="proc-title" href="#${nextPage.id}">${esc(nextPage.heroZh) || `<span class="ph-t">${PH.heroZh}</span>`}</a><div class="proc-line"><i></i></div><a class="proc-go" href="#${nextPage.id}">${esc(ui('goNext'))} →</a></div></div>` : `<i class="mk" data-fx="pend-end" data-page="${pi}"></i>`;
    return (p.sections.length ? '' : heroHTML) + secs + (isEdit() ? `<div class="ed-addsec">${addBtn(`${pp}.sections`, 'section', '新增小節')}</div>` : '') + pend + renderNews();
  }
  function renderNews() {
    const s = App.data.site;
    if (!s.newsShow && !isEdit()) return '';
    return `<div class="news">${isEdit() && !s.newsShow ? '<p class="ed-note">（訂閱區目前設定為不顯示，可在「網站設定」打開）</p>' : ''}<div class="news-title">${txt('site.newsTitle', 'newsTitle')}</div><div class="news-text">${txt('site.newsText', 'newsText', { multi: true })}</div>
      <form class="news-form" data-act="news" novalidate><label class="sr" for="news-email">${esc(ui('emailPh'))}</label><input id="news-email" type="email" placeholder="${esc(ui('emailPh'))}" autocomplete="email"><button type="submit">${esc(ui('subscribe'))}</button></form><p class="news-msg" role="status"></p></div>`;
  }
  function renderFooter() {
    const s = App.data.site;
    if (s.footShow === false && !isEdit()) return '';
    return `<footer class="footer">${isEdit() && s.footShow === false ? '<p class="ed-note">（頁尾目前設定為不顯示，可在「網站設定」打開）</p>' : ''}<p class="foot-big">${txt('site.footBig', 'footBig')}</p><p class="foot-zh">${txt('site.footZh', 'footZh')}</p>
      ${!isEdit() && s.footBig && !s.links.some(l => l.label) ? '' : `<div class="foot-links">`}${!isEdit() && s.footBig && !s.links.some(l => l.label) ? '' : s.links.length ? s.links.map(l => `<a href="${esc(l.url || '#')}"${/^https?:/.test(l.url || '') ? ' target="_blank" rel="noopener"' : ''}>${esc(l.label) || `<span class="ph-t">${PH.linkLabel}</span>`}</a>`).join('') : `<span class="ph-t">${PH.linkLabel}</span>`}${!isEdit() && s.footBig && !s.links.some(l => l.label) ? '' : '</div>'}
      <div class="foot-row${!isEdit() && s.footBig && !s.links.some(l => l.label) ? ' no-links' : ''}">${['copyright', 'contact', 'updated'].map(k => { const filled = s.copyright || s.contact || s.updated; return !isEdit() && filled && !s[k] ? '' : `<span>${txt('site.' + k, k)}</span>`; }).join('')}</div></footer>`;
  }
  /* 網址變成可以點的連結（只在訪客畫面） */
  const linkify = s => esc(s).replace(/https?:\/\/[^\s，。；、）]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  /* 雙軌年表：左欄時代背景、右欄個人經歷，中間是年份 */
  function renderTimeline(t, tp) {
    const tag = side => esc(side === 'l' ? t.left : t.right);
    const ev = (e, ep, side) => `<div class="tl-ev ev-${side}"><span class="tl-tag">${tag(side)}</span>${e.when || isEdit() ? `<div class="tl-when">${txt(`${ep}.when`, 'tlWhen', { optional: true })}</div>` : ''}<h3 class="tl-title">${txt(`${ep}.title`, 'tlTitle')}</h3><p class="tl-body">${txt(`${ep}.body`, 'tlBody', { multi: true })}</p></div>`;
    const heads = `<div class="tl-heads" aria-hidden="true"><span class="h-l">${tag('l')}</span><span class="h-m"></span><span class="h-r">${tag('r')}</span></div>`;
    const chs = (t.chapters || []).map((c, ci) => {
      const cp = `${tp}.chapters.${ci}`;
      const rows = (c.rows || []).map((r, ri) => {
        const rp = `${cp}.rows.${ri}`, L = r.left || [], R = r.right || [];
        return `<div class="tl-row${L.length ? ' has-l' : ''}${R.length ? ' has-r' : ''}">
          <div class="tl-side tl-l">${L.map((e, k) => ev(e, `${rp}.left.${k}`, 'l')).join('')}</div>
          <div class="tl-axis"><i class="tl-dot"></i><div class="tl-year">${txt(`${rp}.year`, 'year')}</div>${r.note || isEdit() ? `<div class="tl-note">${txt(`${rp}.note`, 'tlNote', { optional: true })}</div>` : ''}</div>
          <div class="tl-side tl-r">${R.map((e, k) => ev(e, `${rp}.right.${k}`, 'r')).join('')}</div></div>`;
      }).join('');
      return `<section class="tl-ch"><h2 class="tl-ch-t"><span>${txt(`${cp}.title`, 'secTitle')}</span></h2>${heads}${rows}</section>`;
    }).join('');
    const src = (t.sources || []).length ? `<div class="tl-src"><h2>${txt(`${tp}.srcTitle`, 'tlSrc')}</h2><ul>${t.sources.map((s, i) => `<li><b>${txt(`${tp}.sources.${i}.label`, 'label')}</b>${isEdit() ? txt(`${tp}.sources.${i}.text`, 'para', { multi: true }) : `<span class="pre">${linkify(s.text)}</span>`}</li>`).join('')}</ul></div>` : '';
    return `<div class="tl">${chs}</div>${src}`;
  }
  function renderExtra(x) {
    const xi = App.data.extras.indexOf(x), xp = `extras.${xi}`, tl = x.timeline;
    const sub = tl && (tl.sub || isEdit()) ? `<p class="tl-sub">${txt(`${xp}.timeline.sub`, 'tlSub', { optional: true })}</p>` : '';
    const body = !tl || x.body || isEdit() ? `<div class="plain-body">${txt(`${xp}.body`, 'pageBody', { multi: true, optional: !!tl })}</div>` : '';
    return `<article class="plain${tl ? ' has-tl' : ''}"><div class="plain-in"><h1>${txt(`${xp}.title`, 'pageTitle')}</h1>${sub}${x.image || isEdit() ? `<div class="plain-img slot">${media(`${xp}.image`, 'pageImg')}</div>` : ''}${body}${tl ? renderTimeline(tl, `${xp}.timeline`) : ''}<a class="back" href="#" data-act="back">← ${esc(ui('back'))}</a></div></article>`;
  }

  App.render = function (keep) {
    const y = scrollY;
    App.route = parse();
    const r = App.route;
    renderNav();
    const p = curPage(), x = App.data.extras.find(e => e.id === r.id);
    $('#main').innerHTML = (r.name === 'extra' && x ? renderExtra(x) : p ? renderPage(p) : '') + renderFooter();
    curSec = -1; renderSnav(); renderAudio();
    const title = r.name === 'extra' ? (x && x.title) : p && (p.heroZh || p.navLabel);
    document.title = [title, App.data.site.brand].filter(Boolean).join(' | ') || '敘事網站';
    if (isEdit()) $$('.ed').forEach(el => { el.contentEditable = 'plaintext-only'; if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true'; });
    collect();
    if (keep) scrollTo(0, y);
    tick(true);
  };
  App.renderNav = () => renderNav();

  /* =========================================================
     捲動效果
     ========================================================= */
  let FX = [], navHidden = false, lastY = 0, snavShow = false, curSec = -1, ticking = false;
  function collect() { FX = $$('[data-fx]').map(el => ({ el, kind: el.dataset.fx, sec: el.closest('.sec') })); }
  function tick(force) {
    const vh = innerHeight, y = scrollY;
    // 導覽列：往下捲隱藏，往上捲出現
    if (!isEdit() && !navOpen) {
      const hide = y > 80 && y > lastY + 2 ? true : y < lastY - 2 || y <= 80 ? false : navHidden;
      if (hide !== navHidden) { navHidden = hide; $('#nav').classList.toggle('hide', hide); }
    }
    lastY = y;
    const p = curPage();
    if (App.route.name === 'page' && p) {
      // 小節列表：看完開場與目錄後出現；標出目前所在的小節
      const secs = $$('#main .sec');
      const idx = $('.sec-index');
      const show = isEdit() ? false : idx ? idx.getBoundingClientRect().bottom < vh * .5 : y > vh * .5;
      let cur = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= vh * .5) cur = i; });
      if (show !== snavShow) { snavShow = show; $('#snav').classList.toggle('show', show); if (!show && snavOpen) { snavOpen = false; renderSnav(); } }
      if (cur !== curSec) { curSec = cur; $$('#snav .sn-card').forEach((c, i) => c.classList.toggle('cur', i === cur)); }
    }
    if (isEdit()) return;
    for (const f of FX) {
      const r = f.el.getBoundingClientRect();
      if (!force && (r.bottom < -vh || r.top > vh * 2)) continue;
      const t = -r.top / vh;
      switch (f.kind) {
        case 'title': {
          const mask = f.sec && f.sec.querySelector('.bg-mask');
          let m = 1;
          if (t >= 0 && t < .27) m = 1 - t / .27; else if (t >= .27 && t < .6) m = 0; else if (t >= .6 && t < .9) m = .6 * (t - .6) / .3; else if (t >= .9 && t < 1.3) m = .6;
          if (mask) mask.style.opacity = m.toFixed(3);
          f.el.style.opacity = (t <= 0 ? 1 : 1 - .6 * clamp(t / .9)).toFixed(3);
          break;
        }
        case 'slide': { const s = f.el.nextElementSibling; if (s) { const o = clamp(-r.top / (vh * .5)); s.style.opacity = o.toFixed(3); s.style.pointerEvents = o < .5 ? 'none' : ''; } break; }
        case 'scale': { const g = f.el.querySelector('.four'); if (g && innerWidth > 767) g.style.transform = `scale(${(.85 + .15 * clamp(t / .55)).toFixed(4)})`; break; }
        case 'cards': { const cs = $$('.card', f.el), n = cs.length; if (innerWidth > 767) cs.forEach((c, i) => { c.style.opacity = i === 0 ? 1 : clamp(t * (n - 1) / .9 - (i - 1)).toFixed(3); }); break; }
        case 'triple': { if (innerWidth > 767) $$('.tover', f.el).forEach((o, i) => { o.style.opacity = clamp((t - .45 - i * .15) / .12).toFixed(3); }); break; }
        case 'proc': { const l = f.el.querySelector('.proc-line i'); if (l) l.style.transform = `scaleX(${clamp(t).toFixed(4)})`; if (t >= 1 && t < 1.6 && p) markRead(p.id, +f.el.dataset.sec); break; }
        case 'end': { if (r.top < vh * .5 && p) markRead(p.id, +f.el.dataset.sec); break; }
        case 'pend': { const l = f.el.querySelector('.proc-line i'); if (l) l.style.transform = `scaleX(${clamp(t).toFixed(4)})`; if (t >= .6) markRead('__pages', +f.el.dataset.page); break; }
        case 'pend-end': { if (r.top < vh && p) markRead('__pages', +f.el.dataset.page); break; }
      }
    }
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; tick(); }); } }

  /* ---------- 點擊 ---------- */
  function onClick(e) {
    const zc = !isEdit() && e.target.closest && !e.target.closest('.lbx') && e.target.closest('.sfig,.slide-img,.cimg,.plain-img');
    const zi = zc && zc.querySelector('img');
    if (zi) { openLbx(zi); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    switch (act) {
      case 'burger': navOpen = !navOpen; renderNav(); break;
      case 'nav-close': navOpen = false; renderNav(); break;
      case 'snav': snavOpen = true; renderSnav(); setTimeout(() => { const c = $('#snav .sn-card'); c && c.focus({ preventScroll: true }); }, 30); break;
      case 'snav-x': snavOpen = false; renderSnav(); setTimeout(() => { const t = $('#snav .snav-tog'); t && t.focus({ preventScroll: true }); }, 30); break;
      case 'goto': { e.preventDefault(); goSec(+a.dataset.sec); break; }
      case 'back': e.preventDefault(); if (history.length > 1) history.back(); else location.hash = ''; break;
      case 'vsound': { const vs = $$('video', a.closest('.four')); const on = a.getAttribute('aria-pressed') !== 'true'; vs.forEach(v => { v.muted = !on; if (on) v.play().catch(() => {}); }); a.setAttribute('aria-pressed', on); a.innerHTML = on ? ICON.soundOn : ICON.soundOff; break; }
      case 'audio': { const au = $('#audio audio'); const on = a.getAttribute('aria-pressed') !== 'true'; if (on) au.play().catch(() => {}); else au.pause(); a.setAttribute('aria-pressed', on); a.innerHTML = on ? ICON.soundOn : ICON.soundOff; break; }
      // 以下只在編輯畫面使用
      case 'up': case 'down': case 'del': {
        const box = a.closest('[data-list]'), list = getP(box.dataset.list), i = +box.dataset.i;
        if (act === 'del') { App.hooks.confirm('確定要刪除這一項嗎？刪除後可以按「復原」救回。', () => { App.hooks.snapshot(); list.splice(i, 1); App.changed(true); }); return; }
        const j = act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return;
        App.hooks.snapshot(); [list[i], list[j]] = [list[j], list[i]]; App.changed(true); break;
      }
      case 'add': { App.hooks.snapshot(); getP(a.dataset.list).push(blank[a.dataset.kind]()); App.changed(true); break; }
      case 'flip': App.hooks.snapshot(); setP(a.dataset.path, getP(a.dataset.path) === 'right' ? 'left' : 'right'); App.changed(true); break;
      case 'img-del': App.hooks.snapshot(); setP(a.dataset.path, ''); App.changed(true); break;
      case 'black': break;
      default: App.hooks.action(act, a, e);
    }
  }
  /* 點圖片放大 */
  function openLbx(img) {
    const box = img.closest('.slide,.card,.tcol,.split-text,.plain-in,.sec');
    let cap = '';
    if (box) {
      const c1 = box.querySelector('.lab,.sdesc'), c2 = box.querySelector('.hover-cap,.ssrc');
      const next = box.classList.contains('slide') ? box.nextElementSibling : null;
      const parts = [];
      if (next && next.classList.contains('slide-lab')) parts.push(next.innerText);
      if (next && next.classList.contains('slide-cap')) parts.push(next.innerText);
      if (c1 && box.classList.contains('slide')) parts.push(box.querySelector('.sdesc') ? box.querySelector('.sdesc').innerText : '');
      if (c2) parts.push(c2.innerText);
      cap = parts.map(x => x.trim()).filter(x => x && !/^［/.test(x)).join('　');
    }
    const el = document.createElement('div');
    el.className = 'lbx'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="lbx-stage"><img src="${esc(img.currentSrc || img.src)}" alt=""></div>${cap ? `<p class="lbx-cap">${esc(cap)}</p>` : ''}<button type="button" class="lbx-x" aria-label="${esc(ui('close'))}"></button>`;
    document.body.appendChild(el); document.body.classList.add('lbx-on');
    const close = () => { el.remove(); document.body.classList.remove('lbx-on'); img.focus && img.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { if (e.target.closest('.lbx-x') || e.target === el || e.target.classList.contains('lbx-stage')) close(); else if (e.target.tagName === 'IMG') el.classList.toggle('full'); });
    el._close = close;
    setTimeout(() => el.querySelector('.lbx-x').focus(), 30);
  }
  function goSec(i) {
    const p = curPage(); if (!p) return;
    const s = document.getElementById(secHash(p.id, i)); if (!s) return;
    const tg = s.querySelector('.title-group') || s;
    scrollTo(0, tg.getBoundingClientRect().top + scrollY);
    try { history.replaceState({ y: scrollY }, '', '#' + secHash(p.id, i)); } catch (_) {}
  }
  function onSubmit(e) {
    const f = e.target.closest('form[data-act="news"]'); if (!f) return;
    e.preventDefault();
    const msg = f.nextElementSibling, v = f.querySelector('input').value.trim(), url = App.data.site.formUrl;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { msg.textContent = '請輸入正確的 Email。'; return; }
    if (!url) { msg.textContent = '［尚未設定訂閱表單網址，可在編輯畫面的「網站設定」填寫］'; return; }
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    msg.textContent = '已開啟訂閱表單。';
  }

  /* ---------- 編輯畫面：輸入文字 ---------- */
  function onInput(e) {
    const el = e.target.closest && e.target.closest('.ed'); if (!el) return;
    setP(el.dataset.path, el.innerText.replace(/\n$/, ''));
    if (!el.textContent) el.innerHTML = '';
    App.changed(false);
    if (/^site\.brand$|\.navLabel$/.test(el.dataset.path)) renderNav();
  }
  function onFocus(e) { const el = e.target.closest && e.target.closest('.ed'); if (el && !el.dataset.snap) { el.dataset.snap = '1'; App.hooks.snapshot(); } }
  function onPaste(e) {
    const el = e.target.closest && e.target.closest('.ed'); if (!el) return;
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, el.classList.contains('ed-multi') ? t : t.replace(/\s*\n\s*/g, ' '));
  }
  App.changed = function (rerender) { App.hooks.changed(rerender); if (rerender) App.render(true); };

  /* ---------- 啟動 ---------- */
  App.start = function (opt) {
    App.mode = opt.mode || 'view';
    App.data = normalize(opt.data || {});
    if (opt.resolve) App.resolve = opt.resolve;
    document.body.insertAdjacentHTML('afterbegin', '<a class="skip" href="#main" data-act="skipmain">跳到主要內容</a>');
    $('#app').innerHTML = '<nav class="nav" id="nav" aria-label="主選單"></nav><main id="main" tabindex="-1"></main><div class="snav" id="snav"></div><div id="audio"></div>';
    document.addEventListener('click', e => { if (e.target.closest('[data-act="skipmain"]')) { e.preventDefault(); $('#main').focus(); } });
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', onInput);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('.ed,input,textarea,select')) { if (e.key === 'Enter' && e.target.closest('.ed') && !e.target.closest('.ed-multi')) { e.preventDefault(); e.target.blur(); } return; }
      if (e.key === 'Escape' && $('.lbx')) { $('.lbx')._close(); return; }
      if (e.key === 'Escape') { if (navOpen) { navOpen = false; renderNav(); } else if (snavOpen) { snavOpen = false; renderSnav(); } }
    });
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', () => tick(true));
    let st = 0;
    addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { try { history.replaceState(Object.assign({}, history.state, { y: scrollY }), ''); } catch (_) {} }, 150); }, { passive: true });
    addEventListener('hashchange', () => {
      const before = App.route.id;
      const r = parse();
      navOpen = false; snavOpen = false;
      if (r.id === before && r.sec != null) { renderNav(); goSec(r.sec); return; }
      App.render();
      const y = history.state && history.state.y;
      if (r.sec != null) goSec(r.sec); else scrollTo(0, y || 0);
      if (y) setTimeout(() => scrollTo(0, y), 200);
      App.hooks.routed();
    });
    App.render();
    const r = App.route;
    if (r.sec != null) setTimeout(() => goSec(r.sec), 60);
    else { const y = history.state && history.state.y; if (y) setTimeout(() => scrollTo(0, y), 60); }
  };
})();
