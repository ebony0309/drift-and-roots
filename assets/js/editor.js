/* =========================================================
   編輯畫面
   - 草稿存在「這台電腦、這個瀏覽器」裡（IndexedDB），不會傳到網路上。
   - 按「匯出網站」會下載一個 zip，裡面是完整網站（含圖片）。
   - 訪客要看到新內容，必須把 zip 解壓後的檔案上傳到 GitHub。
   ========================================================= */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = App.esc, uid = App.uid;
  const DBN = 'story-editor-v1';
  let db = null, dbOK = true;
  const blobs = {};             // 圖片編號 → { blob, url }
  let dirty = false, saveTimer = 0, lastSaved = 0;
  const undo = [];
  const inFrame = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();

  /* ---------- 瀏覽器內的儲存空間 ---------- */
  function openDB() {
    return new Promise((res, rej) => {
      let r; try { r = indexedDB.open(DBN, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('files'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    });
  }
  function req(store, mode, fn) {
    return new Promise((res, rej) => {
      if (!db) return rej(new Error('no db'));
      const t = db.transaction(store, mode), q = fn(t.objectStore(store));
      t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  const dbGet = (s, k) => req(s, 'readonly', o => o.get(k));
  const dbPut = (s, k, v) => req(s, 'readwrite', o => o.put(v, k));
  const dbDel = (s, k) => req(s, 'readwrite', o => o.delete(k));
  const dbKeys = s => req(s, 'readonly', o => o.getAllKeys());
  const draftKey = () => 'draft-' + (App.data.siteId || 'exhibit');

  function resolve(ref) {
    if (!ref) return '';
    if (ref.startsWith('file:')) { const b = blobs[ref.slice(5)]; return b ? b.url : ''; }
    return ref;
  }
  function refs(obj, out = []) {
    if (typeof obj === 'string') { if (obj.startsWith('file:') || obj.startsWith('images/') || obj.startsWith('audio/')) out.push(obj); }
    else if (obj && typeof obj === 'object') Object.values(obj).forEach(v => refs(v, out));
    return out;
  }
  async function loadBlobs(data) {
    for (const r of refs(data)) {
      if (!r.startsWith('file:')) continue;
      const id = r.slice(5); if (blobs[id]) continue;
      try { const rec = await dbGet('files', id); if (rec) blobs[id] = { blob: rec.blob, name: rec.name, url: URL.createObjectURL(rec.blob) }; } catch (_) {}
    }
  }

  /* ---------- 草稿 ---------- */
  async function save(manual) {
    clearTimeout(saveTimer);
    if (!db) { if (manual) toast('這個瀏覽器無法儲存草稿。請改用「匯出網站」保存。', 6000); return false; }
    try {
      lastSaved = Date.now();
      await dbPut('kv', draftKey(), { data: JSON.parse(JSON.stringify(App.data)), savedAt: lastSaved });
      dirty = false; status(); if (manual) toast('已儲存草稿（只存在這台電腦的這個瀏覽器）');
      return true;
    } catch (e) { toast('草稿儲存失敗：' + (e && e.message || e), 6000); return false; }
  }
  function markDirty() { dirty = true; status(); clearTimeout(saveTimer); saveTimer = setTimeout(() => save(false), 1200); }
  function status() {
    const el = $('#tb-status'); if (!el) return;
    const t = lastSaved ? new Date(lastSaved).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) : '';
    el.textContent = !db ? '無法存草稿' : dirty ? '有變更，正在儲存…' : lastSaved ? `草稿已存 ${t}` : '尚未修改';
  }
  function snapshot() { undo.push(JSON.stringify(App.data)); if (undo.length > 40) undo.shift(); }
  function doUndo() {
    if (!undo.length) return toast('沒有可以復原的步驟');
    App.data = App.normalize(JSON.parse(undo.pop()));
    App.render(true); markDirty(); refreshModal(); toast('已復原上一步');
  }

  /* ---------- 小視窗 ---------- */
  let modalRefresh = null;
  function modal(title, build, opt = {}) {
    closeModal();
    const m = document.createElement('div');
    m.className = 'ed-modal'; m.id = 'ed-modal';
    m.innerHTML = `<div class="ed-box${opt.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ed-box-hd"><b>${esc(title)}</b><button type="button" class="ed-x" data-ed="close" aria-label="關閉">✕</button></div><div class="ed-box-bd"></div></div>`;
    document.body.appendChild(m);
    const bd = $('.ed-box-bd', m);
    const draw = () => { const st = bd.scrollTop; bd.innerHTML = build(); bd.scrollTop = st; opt.mount && opt.mount(bd); };
    draw(); modalRefresh = opt.live ? draw : null;
    m.addEventListener('click', e => { if (e.target === m && !opt.sticky) closeModal(); });
    setTimeout(() => { const f = $('button,input', bd) || $('.ed-x', m); f && f.focus(); }, 30);
    return m;
  }
  function closeModal() { const m = $('#ed-modal'); if (m) { m.remove(); modalRefresh = null; App.render(true); } }
  function refreshModal() { modalRefresh && modalRefresh(); }
  function confirmBox(msg, yes, opt = {}) {
    const m = document.createElement('div'); m.className = 'ed-modal'; m.id = 'ed-confirm';
    m.innerHTML = `<div class="ed-box small" role="alertdialog" aria-modal="true"><div class="ed-box-bd"><p class="ed-msg">${esc(msg)}</p><div class="ed-btns">${opt.cancel === false ? '' : `<button type="button" class="ed-b ghost" data-c="no">${esc(opt.cancel || '取消')}</button>`}${opt.alt ? `<button type="button" class="ed-b ghost" data-c="alt">${esc(opt.alt)}</button>` : ''}<button type="button" class="ed-b" data-c="yes">${esc(opt.ok || '確定')}</button></div></div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => {
      const c = e.target.closest('[data-c]'); if (!c) return;
      m.remove();
      if (c.dataset.c === 'yes') yes && yes(); else if (c.dataset.c === 'alt') opt.onAlt && opt.onAlt(); else opt.onNo && opt.onNo();
    });
    setTimeout(() => $('[data-c="yes"]', m).focus(), 30);
  }
  let toastT = 0;
  function toast(msg, ms = 3200) {
    let t = $('#ed-toast'); if (!t) { t = document.createElement('div'); t.id = 'ed-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
  }

  /* ---------- 上傳圖片與影片 ---------- */
  let privacyOK = false;
  try { privacyOK = localStorage.getItem('ed-privacy') === '1'; } catch (_) {}
  function pickFile(accept, cb, multiple) {
    const go = () => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept; if (multiple) i.multiple = true;
      i.style.display = 'none'; document.body.appendChild(i);
      i.onchange = () => { const f = [...i.files]; i.remove(); if (f.length) cb(multiple ? f : f[0]); };
      i.click();
    };
    if (privacyOK || accept === '.zip') return go();
    confirmBox('上傳前請先確認：身分證字號、地址、電話等個人資料已經遮蔽；家書或私人文件已取得家人同意公開。GitHub Pages 的網站是公開的，任何人都看得到。', () => { privacyOK = true; try { localStorage.setItem('ed-privacy', '1'); } catch (_) {} go(); }, { ok: '我已確認，選擇檔案', cancel: '先不要' });
  }
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    let bmp; try { bmp = await createImageBitmap(file); } catch (_) { return file; }
    const MAX = 3200, big = Math.max(bmp.width, bmp.height);
    if (big <= MAX && file.size <= 8e6) return file;
    const k = Math.min(1, MAX / big), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const out = await new Promise(r => c.toBlob(r, type, 0.9));
    return out ? new File([out], file.name, { type }) : file;
  }
  async function storeFile(file) {
    const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    blobs[id] = { blob: file, name: file.name, url: URL.createObjectURL(file) };
    if (db) { try { await dbPut('files', id, { blob: file, name: file.name, type: file.type }); } catch (e) { toast('圖片無法存進草稿（瀏覽器空間可能不足）。匯出網站前請不要關閉這個分頁。', 7000); } }
    return 'file:' + id;
  }
  function sizeNote(f) {
    const mb = f.size / 1048576;
    if (mb > 24) toast(`這個檔案有 ${mb.toFixed(1)} MB，超過 GitHub 網頁上傳單一檔案 25 MB 的上限，之後會無法上傳。建議先壓縮。`, 9000);
  }
  function uploadImage(path) {
    pickFile('image/*', async f => {
      toast('處理圖片中…');
      const g = await shrink(f); sizeNote(g);
      const ref = await storeFile(g);
      snapshot(); App.setP(path, ref); if (/\.bg$/.test(path)) App.setP(path + 'Type', 'image'); App.changed(true);
      toast(g !== f ? '已放入圖片（原圖過大，已等比例縮到長邊 3200 像素）' : '已放入圖片');
    });
  }
  function uploadVideo(path) {
    pickFile('video/mp4,video/webm', async f => {
      sizeNote(f);
      const ref = await storeFile(f);
      snapshot(); App.setP(path, ref); if (/\.bg$/.test(path)) App.setP(path + 'Type', 'video'); App.changed(true);
      toast('已放入影片（影片會自動靜音循環播放）');
    });
  }

  /* ---------- 網站設定 ---------- */
  const inp = (path, label, opt = {}) => {
    const v = App.getP(path) || '';
    const f = opt.multi ? `<textarea data-bind="${path}" rows="${opt.rows || 3}" placeholder="${esc(opt.ph || '')}">${esc(v)}</textarea>` : `<input type="text" data-bind="${path}" value="${esc(v)}" placeholder="${esc(opt.ph || '')}">`;
    return `<div class="ed-f"><span class="ed-l">${esc(label)}</span>${f}${opt.note ? `<small class="ed-small">${esc(opt.note)}</small>` : ''}</div>`;
  };
  const ctl = (list, i) => `<span class="ed-ctl inline" data-list="${list}" data-i="${i}"><button type="button" data-act="up" title="往前移">↑</button><button type="button" data-act="down" title="往後移">↓</button><button type="button" data-act="del">刪除</button></span>`;
  const fileRow = (path, label, accept) => {
    const r = App.getP(path);
    return `<div class="ed-f ed-imgf"><span class="ed-l">${esc(label)}</span><span class="ed-thumb"><i>${r ? '已放入' : '未放入'}</i></span><button type="button" class="ed-b ghost" data-act="${accept}" data-path="${path}">${r ? '更換' : '上傳'}</button>${r ? `<button type="button" class="ed-b ghost" data-act="img-del" data-path="${path}">移除</button>` : ''}</div>`;
  };
  let setTab = 'basic';
  function settings() {
    modal('網站設定', () => {
      const D = App.data, s = D.site, U = App.UI_DEFAULT;
      const tabs = [['basic', '基本資料'], ['pages', '頁面與選單'], ['foot', '頁尾與訂閱'], ['ui', '介面文字']];
      let h = `<div class="ed-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" data-ed="tab" data-k="${k}" aria-selected="${setTab === k}">${n}</button>`).join('')}</div>`;
      if (setTab === 'basic') h += inp('site.brand', '網站名稱（左上角）')
        + fileRow('site.audio', '背景聲音（選用，訪客按左下角按鈕才會播放）', 'audio-up')
        + inp('site.audioCredit', '背景聲音的出處', { ph: '例如：曲名 by 作者 - CC BY 4.0', note: '滑鼠停在聲音按鈕上時會顯示。使用 CC BY 授權的音樂時，記得也寫在參考資料頁。' });
      if (setTab === 'pages') h += `<p class="ed-help">上方選單依照這裡的順序排列。「狀態」選「即將推出」時，選單會顯示淡色數字和 coming soon，訪客不能點進去。每一頁的標題、小節與內容，請回到該頁直接修改。</p>`
        + D.pages.map((p, i) => `<div class="ed-card"><div class="ed-card-hd"><b>${p.kind === 'intro' ? '導言頁' : '章節頁'} ${i + 1}</b>${ctl('pages', i)}</div>
          <div class="ed-row">${inp(`pages.${i}.navLabel`, '選單上顯示的文字', { ph: p.kind === 'intro' ? '例如：導言' : '例如：01' })}
          <div class="ed-f"><span class="ed-l">狀態</span><select data-act="status" data-path="pages.${i}.status"><option value="open"${p.status !== 'soon' ? ' selected' : ''}>已開放</option><option value="soon"${p.status === 'soon' ? ' selected' : ''}>即將推出</option></select></div>
          <div class="ed-f"><span class="ed-l">樣式</span><select data-act="status" data-path="pages.${i}.kind"><option value="intro"${p.kind === 'intro' ? ' selected' : ''}>文字（像導言）</option><option value="chapter"${p.kind !== 'intro' ? ' selected' : ''}>斜體數字（像章節）</option></select></div>
          <div class="ed-f"><span class="ed-l">開場下方的目錄</span><select data-act="status" data-path="pages.${i}.index"><option value=""${!p.index ? ' selected' : ''}>自動（兩節以上才顯示）</option><option value="sections"${p.index === 'sections' ? ' selected' : ''}>這一頁的小節</option><option value="pages"${p.index === 'pages' ? ' selected' : ''}>其他各章</option><option value="none"${p.index === 'none' ? ' selected' : ''}>不顯示</option></select></div>
          <a class="ed-go" href="#${p.id}" data-ed="go">前往這一頁</a></div></div>`).join('')
        + `<button type="button" class="ed-add" data-act="add-page">＋ 新增章節頁</button>
          <div class="ed-sub"><span class="ed-l">選單右邊的其他頁（例如團隊、感謝）</span>${D.extras.map((x, i) => `<div class="ed-row">${inp(`extras.${i}.navLabel`, '選單上顯示的文字')}${ctl('extras', i)}<a class="ed-go" href="#${x.id}" data-ed="go">前往</a></div>`).join('')}
          <button type="button" class="ed-add" data-act="add-extra">＋ 新增其他頁</button></div>`;
      if (setTab === 'foot') h += `<div class="ed-f"><label class="ed-chk"><input type="checkbox" data-bind-check="site.newsShow"${s.newsShow ? ' checked' : ''}> 每一頁最後顯示訂閱區</label></div><div class="ed-f"><label class="ed-chk"><input type="checkbox" data-bind-check="site.footShow"${s.footShow !== false ? ' checked' : ''}> 顯示最下方的頁尾</label></div>`
        + inp('site.formUrl', '訂閱表單網址（例如 Google 表單）', { ph: 'https://…', note: '訪客按「訂閱」時會開啟這個網址。靜態網站沒辦法自己收 Email，所以需要外部表單。沒有可留空。' })
        + inp('site.newsTitle', '訂閱區標題') + inp('site.newsText', '訂閱區說明', { multi: true, rows: 2 })
        + inp('site.footBig', '頁尾大字（英文斜體）') + inp('site.footZh', '頁尾中文名稱')
        + `<div class="ed-sub"><span class="ed-l">頁尾連結（例如社群網站）</span>${s.links.map((l, i) => `<div class="ed-row">${inp(`site.links.${i}.label`, '名稱')}${inp(`site.links.${i}.url`, '網址', { ph: 'https://…' })}${ctl('site.links', i)}</div>`).join('')}<button type="button" class="ed-add" data-act="add" data-list="site.links" data-kind="link">＋ 新增連結</button></div>`
        + inp('site.copyright', '版權文字') + inp('site.contact', '聯絡資訊') + inp('site.updated', '最後更新');
      if (setTab === 'ui') h += `<p class="ed-help">這些是按鈕和提示上的固定文字。留空會使用預設值（顯示在框內的淡色字）。</p>`
        + [['sections', '目錄標題'], ['next', '下一節提示'], ['scrollHint', '捲動提示'], ['read', '讀完的標記'], ['sectionNav', '左側小節列表按鈕'], ['srcLabel', '圖片出處前的字'], ['soon', '尚未開放的提示'], ['emailPh', 'Email 欄位提示'], ['subscribe', '訂閱按鈕'], ['back', '其他頁的返回連結']]
          .map(([k, n]) => inp(`site.ui.${k}`, n, { ph: U[k] })).join('');
      return h;
    }, { live: true, wide: true, sticky: true });
  }

  /* ---------- 匯出網站 ---------- */
  const extOf = (b, name) => {
    const m = /\.([a-z0-9]{2,5})$/i.exec(name || ''); if (m) return m[1].toLowerCase();
    return ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav' })[b.type] || 'bin';
  };
  function pickFolder() {
    return new Promise(res => {
      confirmBox('編輯器需要讀取網站資料夾裡原有的圖片（images 資料夾）。請在下一步選擇「網站資料夾」本身，也就是有 index.html 的那一層。瀏覽器可能會問是否允許上傳這些檔案，檔案只會在你的電腦裡讀取，不會傳到網路上。', () => {
        const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true; i.style.display = 'none'; document.body.appendChild(i);
        i.onchange = () => { const f = [...i.files]; i.remove(); res(f); }; i.click();
      }, { ok: '選擇資料夾', onNo: () => res([]) });
    });
  }
  async function exportSite() {
    if (!window.JSZip || !window.SITE_FILES) return toast('找不到匯出需要的檔案（assets/js/files.js 或 assets/vendor/jszip.min.js）。', 7000);
    await save(false);
    toast('正在打包網站…', 20000);
    const zip = new JSZip(), files = window.SITE_FILES;
    Object.entries(files).forEach(([p, c]) => zip.file(p, c));
    zip.file('assets/js/files.js', '/* 匯出時使用的網站程式備份，請勿修改。 */\nwindow.SITE_FILES = ' + JSON.stringify(files) + ';\n');
    const data = JSON.parse(JSON.stringify(App.data));
    const map = {}, missing = [];
    for (const r of new Set(refs(data))) {
      if (r.startsWith('file:')) {
        const b = blobs[r.slice(5)];
        if (!b) { missing.push(r); continue; }
        const p = `images/${r.slice(5)}.${extOf(b.blob, b.name)}`; map[r] = p;
        zip.file(p, b.blob, { compression: 'STORE' });
      } else {
        try { if (location.protocol === 'file:') throw 0; const resp = await fetch(r); if (!resp.ok) throw 0; zip.file(r, await resp.blob(), { compression: 'STORE' }); map[r] = r; }
        catch (_) { missing.push(r); }
      }
    }
    // 字型等二進位檔（不在 files.js 裡）
    for (const r of (window.SITE_BINARY || [])) {
      try { if (location.protocol === 'file:') throw 0; const resp = await fetch(r); if (!resp.ok) throw 0; zip.file(r, await resp.blob(), { compression: 'STORE' }); }
      catch (_) { missing.push(r); }
    }
    const pathMiss = missing.filter(r => r.startsWith('images/') || r.startsWith('audio/') || r.startsWith('assets/fonts/'));
    if (pathMiss.length) {
      const picked = await pickFolder();
      for (const r of pathMiss) {
        const f = picked.find(x => x.webkitRelativePath && x.webkitRelativePath.split('/').slice(1).join('/') === r);
        if (f) { zip.file(r, f, { compression: 'STORE' }); map[r] = r; missing.splice(missing.indexOf(r), 1); }
      }
    }
    const fix = o => { if (typeof o === 'string') return Object.prototype.hasOwnProperty.call(map, o) ? map[o] : (o.startsWith('file:') ? '' : o); if (Array.isArray(o)) return o.map(fix); if (o && typeof o === 'object') { const n = {}; for (const k in o) n[k] = fix(o[k]); return n; } return o; };
    const out = fix(data); out.exportedAt = Date.now();
    zip.file('content/site-data.js', '/* 網站內容。這個檔案由編輯畫面「匯出網站」自動產生，一般不需要手動修改。 */\nwindow.SITE_DATA = ' + JSON.stringify(out, null, 1) + ';\n');
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const name = `敘事網站_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.zip`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
    // 讓草稿和匯出的網站視為同一版
    if (db) { try { lastSaved = out.exportedAt; await dbPut('kv', draftKey(), { data: JSON.parse(JSON.stringify(App.data)), savedAt: lastSaved }); dirty = false; status(); } catch (_) {} }
    const mb = (blob.size / 1048576).toFixed(1);
    confirmBox(`已產生「${name}」（${mb} MB），請到瀏覽器的下載項目查看。` + (missing.some(r => r.startsWith('audio/')) ? '\n\n背景音樂檔沒有找到，匯出的網站裡不會有音樂。' : '') + (missing.filter(r => !r.startsWith('audio/')).length ? `\n\n有 ${missing.filter(r => !r.startsWith('audio/')).length} 個圖片找不到，匯出的網站裡這些位置會變回空框。` : '') + (inFrame ? '\n\n如果沒有出現下載，表示你正在線上預覽裡操作，預覽不允許下載。請改用下載到電腦的版本。' : '') + '\n\n下一步：解壓縮這個 zip，把裡面的檔案上傳到 GitHub，訪客才會看到更新。', null, { ok: '知道了', cancel: false });
  }

  /* ---------- 匯入之前匯出的 zip ---------- */
  function importZip() {
    pickFile('.zip', async f => {
      let zip; try { zip = await JSZip.loadAsync(f); } catch (_) { return toast('這個檔案不是 zip，或已經損壞。', 6000); }
      const dj = zip.file('content/site-data.js');
      if (!dj) return toast('這個 zip 裡找不到 content/site-data.js，可能不是這個網站匯出的檔案。', 7000);
      const t = await dj.async('string');
      let data; try { data = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (_) { return toast('讀不懂這個 zip 裡的內容檔。', 6000); }
      confirmBox('匯入後，目前畫面上的內容會換成 zip 裡的內容（可以按「復原」救回）。確定要匯入嗎？', async () => {
        const map = {};
        for (const r of new Set(refs(data))) {
          if (!r.startsWith('images/') && !r.startsWith('audio/')) continue;
          const zf = zip.file(r); if (!zf) continue;
          const b = await zf.async('blob');
          const type = ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav' })[(r.split('.').pop() || '').toLowerCase()] || '';
          map[r] = await storeFile(new File([b], r.split('/').pop(), { type }));
        }
        const fix = o => { if (typeof o === 'string') return map[o] || o; if (Array.isArray(o)) return o.map(fix); if (o && typeof o === 'object') { const n = {}; for (const k in o) n[k] = fix(o[k]); return n; } return o; };
        snapshot(); App.data = App.normalize(fix(data)); App.render(true); await save(false); toast('已匯入，並存成草稿');
      }, { ok: '匯入' });
    });
  }

  /* ---------- 工具列 ---------- */
  function toolbar() {
    const t = document.createElement('div'); t.className = 'ed-tb'; t.id = 'ed-tb';
    t.innerHTML = `<b class="ed-brand">編輯畫面</b><span id="tb-status" class="ed-status"></span>
      <span class="ed-tb-btns">
      <button type="button" data-ed="undo" title="Ctrl+Z 也可以">↶ 復原</button>
      <button type="button" data-ed="save">儲存草稿</button>
      <button type="button" data-ed="settings">網站設定</button>
      <button type="button" data-ed="preview" id="tb-preview">預覽訪客畫面</button>
      <button type="button" data-ed="export" class="hot">匯出網站</button>
      <button type="button" data-ed="more" aria-haspopup="true">更多 ▾</button>
      </span>
      <div class="ed-more" id="ed-more" hidden>
        <button type="button" data-ed="import">匯入之前匯出的網站 zip</button>
        <button type="button" data-ed="revert">放棄草稿，回到網站檔的內容</button>
        <a href="tutorial.html" target="_blank" rel="noopener">開啟使用教學</a>
        <a href="index.html" target="_blank" rel="noopener">開啟訪客畫面（目前網站檔的版本）</a>
      </div>`;
    document.body.prepend(t);
  }
  function togglePreview() {
    App.mode = App.mode === 'edit' ? 'view' : 'edit';
    document.body.classList.toggle('previewing', App.mode === 'view');
    $('#tb-preview').textContent = App.mode === 'view' ? '回到編輯' : '預覽訪客畫面';
    App.render(true);
    toast(App.mode === 'view' ? '這是訪客會看到的樣子（尚未上傳前，訪客還看不到）' : '回到編輯');
  }

  function onEd(e) {
    const b = e.target.closest('[data-ed]'); if (!b) return;
    const k = b.dataset.ed;
    if (k !== 'more') $('#ed-more').hidden = true;
    if (k === 'undo') doUndo();
    else if (k === 'save') save(true);
    else if (k === 'settings') { if (App.mode === 'view') togglePreview(); settings(); }
    else if (k === 'preview') togglePreview();
    else if (k === 'export') exportSite();
    else if (k === 'more') { const m = $('#ed-more'); m.hidden = !m.hidden; }
    else if (k === 'import') importZip();
    else if (k === 'revert') confirmBox('要放棄目前的草稿，回到網站檔（content/site-data.js）的內容嗎？可以按「復原」救回。', () => { snapshot(); App.data = App.normalize(JSON.parse(JSON.stringify(window.SITE_DATA))); App.render(true); save(false); toast('已回到網站檔的內容'); });
    else if (k === 'close') closeModal();
    else if (k === 'tab') { setTab = b.dataset.k; refreshModal(); }
    else if (k === 'go') { closeModal(); }
  }

  /* 只在編輯畫面出現的動作 */
  App.hooks.action = (act, a) => {
    const D = App.data;
    if (act === 'img') uploadImage(a.dataset.path);
    else if (act === 'vid') uploadVideo(a.dataset.path);
    else if (act === 'audio-up') pickFile('audio/*', async f => { sizeNote(f); const ref = await storeFile(f); snapshot(); App.setP(a.dataset.path, ref); App.changed(true); toast('已放入聲音檔'); });
    else if (act === 'add-page') { snapshot(); const p = App.blank.page(); p.navLabel = String(D.pages.filter(x => x.kind !== 'intro').length + 1).padStart(2, '0'); D.pages.push(p); App.changed(true); }
    else if (act === 'add-extra') { snapshot(); D.extras.push(App.blank.extra()); App.changed(true); }
  };
  App.hooks.changed = rerender => { markDirty(); if (rerender) refreshModal(); };
  App.hooks.snapshot = snapshot;
  App.hooks.confirm = (msg, yes) => confirmBox(msg, yes, { ok: '刪除' });
  App.hooks.routed = () => { $('#ed-more') && ($('#ed-more').hidden = true); };

  function onBind(e) {
    const el = e.target;
    if (el.dataset && el.dataset.bind) {
      if (!el.dataset.snap) { el.dataset.snap = '1'; snapshot(); }
      App.setP(el.dataset.bind, el.tagName === 'TEXTAREA' ? el.value : el.value.trim());
      markDirty(); App.renderNav();
    }
  }
  function onChange(e) {
    const el = e.target;
    if (el.dataset.bindCheck) { snapshot(); App.setP(el.dataset.bindCheck, el.checked); markDirty(); }
    else if (el.dataset.act === 'black') { snapshot(); App.setP(el.dataset.path, el.checked); App.changed(true); }
    else if (el.dataset.act === 'status') { snapshot(); App.setP(el.dataset.path, el.value); App.changed(true); }
  }

  /* ---------- 啟動 ---------- */
  async function boot() {
    const base = JSON.parse(JSON.stringify(window.SITE_DATA || {}));
    let data = base, msg = '';
    try { db = await openDB(); } catch (_) { db = null; dbOK = false; }
    let draft = null;
    if (db) { try { draft = await dbGet('kv', 'draft-' + (base.siteId || 'exhibit')); } catch (_) { draft = null; } }
    const start = d => {
      App.start({ mode: 'edit', data: d, resolve });
      document.body.classList.add('editing');
      toolbar(); status();
      document.addEventListener('click', onEd);
      document.addEventListener('input', onBind);
      document.addEventListener('change', onChange);
      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(true); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !(e.target.closest && e.target.closest('.ed,input,textarea'))) { e.preventDefault(); doUndo(); }
        if (e.key === 'Escape' && $('#ed-modal') && !$('#ed-confirm')) closeModal();
      });
      addEventListener('beforeunload', e => { if (dirty) { save(false); e.preventDefault(); e.returnValue = ''; } });
      if (!db) toast('這個瀏覽器不能存草稿（可能是無痕視窗或線上預覽）。編輯完請用「匯出網站」保存。', 9000);
      else if (msg) toast(msg, 5000);
      if (inFrame) setTimeout(() => toast('提醒：線上預覽只能試用。草稿只存在這個瀏覽器，「匯出網站」在預覽裡無法下載。', 8000), 5200);
      cleanup();
    };
    if (draft && draft.data) {
      lastSaved = draft.savedAt || 0;
      const when = new Date(lastSaved).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      await loadBlobs(draft.data);
      if ((base.exportedAt || 0) > lastSaved + 2000) {
        const ew = new Date(base.exportedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        confirmBox(`這台電腦裡有 ${when} 的草稿，但這個資料夾的網站檔是 ${ew} 匯出的，比草稿新。要用哪一個繼續編輯？`, () => start(base), { ok: '用網站檔（較新）', cancel: '用草稿', onNo: () => start(draft.data) });
        return;
      }
      msg = `已打開 ${when} 儲存的草稿`;
      start(draft.data);
    } else start(data);
  }
  async function cleanup() {
    if (!db) return;
    try {
      const used = new Set(refs(App.data).filter(r => r.startsWith('file:')).map(r => r.slice(5)));
      const keys = await dbKeys('files');
      for (const k of keys) if (!used.has(k) && !blobs[k]) await dbDel('files', k);
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
