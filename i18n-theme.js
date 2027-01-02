(function initZiweiI18nAndTheme() {
  const THEMES = [
    { id: 'crimson', label: '🌺 紫檀緋紅' },
    { id: 'black',   label: '🤍 玄鐵純黑' }
  ];
  const LANGS = [
    { code: 'zh-TW', label: '🌐 繁體中文', name: 'Traditional Chinese (Taiwan)' },
    { code: 'zh-CN', label: '🌐 简体中文', name: 'Simplified Chinese' },
    { code: 'en',    label: '🌐 English',    name: 'English' },
    { code: 'ja',    label: '🌐 日本語',     name: 'Japanese' },
    { code: 'ko',    label: '🌐 한국어',     name: 'Korean' },
    { code: 'th',    label: '🌐 ภาษาไทย',    name: 'Thai' },
    { code: 'vi',    label: '🌐 Tiếng Việt', name: 'Vietnamese' },
    { code: 'id',    label: '🌐 Indonesia',  name: 'Indonesian' }
  ];

  const FAST_DICT = {
    '紫微玄機命理手札': { 'zh-CN':'紫微玄机命理手札', en:'Ziwei Oracle AI', ja:'紫微玄機 AI占い', ko:'자미두수 AI 운세', th:'หมอดู AI จื่อเวย', vi:'Tử Vi Huyền Cơ AI', id:'Peramal AI Ziwei' },
    '今日運勢': { 'zh-CN':'今日运势', en:'Daily Fortune', ja:'今日の運勢', ko:'오늘의 운세', th:'ดวงวันนี้', vi:'Vận Hạn Hôm Nay', id:'Ramalan Hari Ini' },
    '全星命盤': { 'zh-CN':'全星命盘', en:'Star Chart', ja:'全星命盤', ko:'전체 명반', th:'ผังดวงชะตา', vi:'Lá Số Tử Vi', id:'Peta Bintang' },
    '飛星精解': { 'zh-CN':'飞星精解', en:'Flying Stars', ja:'飛星精解', ko:'비행성 해설', th:'เจาะลึกดาวบิน', vi:'Giải Phi Tinh', id:'Bintang Terbang' },
    'AI 問事': { 'zh-CN':'AI 问事', en:'Ask AI', ja:'AI占い相談', ko:'AI 상담', th:'ถามหมอดู AI', vi:'Hỏi Thầy AI', id:'Tanya AI' },
    '發問': { 'zh-CN':'发问', en:'Send', ja:'質問する', ko:'질문하기', th:'ส่งคำถาม', vi:'Gửi Câu Hỏi', id:'Kirim' },
    '斗數全書': { 'zh-CN':'斗数全书', en:'ZIWEI', ja:'斗数全書', ko:'두수전서', th:'จื่อเวย', vi:'Tử Vi', id:'ZIWEI' }
  };

  const WORKER_API = 'https://' + 'still-fire-e6bd.u29036237' + '.workers.dev';
  let curLang = localStorage.getItem('ziwei_ai_lang') || 'zh-TW';
  let curTheme = localStorage.getItem('ziwei_theme') || 'crimson';
  const aiCache = JSON.parse(localStorage.getItem('zw_ai_i18n_v4') || '{}');
  let timer = null, domTimer = null, isBusy = false;

  function applyTheme(t) {
    curTheme = t;
    localStorage.setItem('ziwei_theme', t);
    if (t === 'crimson') document.body.removeAttribute('data-theme');
    else document.body.setAttribute('data-theme', t);
  }

  function translatePage(code) {
    curLang = code;
    localStorage.setItem('ziwei_ai_lang', code);
    if (!aiCache[code]) aiCache[code] = {};
    const dict = aiCache[code];
    const missing = new Set();

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (!p || ['SCRIPT', 'STYLE'].includes(p.tagName) || p.closest('#ziwei-native-lang') || p.closest('#ziwei-mystic-compass')) continue;
      if (p.closest('.msg-ai') || p.closest('.msg-user')) continue;
      if (!n._origZh) n._origZh = n.nodeValue;
      const raw = n._origZh, key = raw.trim();
      if (!key) continue;

      if (code === 'zh-TW') n.nodeValue = raw;
      else if (FAST_DICT[key] && FAST_DICT[key][code]) n.nodeValue = raw.replace(key, FAST_DICT[key][code]);
      else if (dict[key]) n.nodeValue = raw.replace(key, dict[key]);
      else if (/[\u4e00-\u9fa5]/.test(key)) missing.add(key);
    }

    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(el => {
      if (!el.dataset.origPh) el.dataset.origPh = el.placeholder;
      const k = el.dataset.origPh.trim();
      if (!k) return;
      if (code === 'zh-TW') el.placeholder = el.dataset.origPh;
      else if (dict[k]) el.placeholder = dict[k];
      else if (/[\u4e00-\u9fa5]/.test(k)) missing.add(k);
    });

    if (code !== 'zh-TW' && missing.size > 0 && !isBusy) {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const langObj = LANGS.find(l => l.code === code);
        if (!langObj) return;
        isBusy = true;
        const list = Array.from(missing);
        const s = (window.appState && window.appState.aiSettings) || {};
        const key = (s.apiKey || 'ziwei').trim();
        const model = s.model || 'gemini-3.5-flash-lite';
        const base = (s.customEndpoint || WORKER_API).replace(/\/+\$/, '');
        const url = base.includes(':generateContent')
          ? base
          : `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

        for (let i = 0; i < list.length; i += 15) {
          if (curLang !== code) break;
          const batch = list.slice(i, i + 15);
          try {
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: `Translate every string in this Traditional Chinese JSON array into natural ${langObj.name}. Return ONLY a JSON array of strings in exact order:\n${JSON.stringify(batch)}` }] }],
                generationConfig: { temperature: 0.2, maxOutputTokens: 8192 }
              })
            });
            if (res.ok && curLang === code) {
              const data = await res.json();
              const cand = data && data.candidates && data.candidates.at(0);
              const parts = cand && cand.content && cand.content.parts;
              let txt = Array.isArray(parts) ? parts.map(x => x.text || '').join('').trim() : '';
              txt = txt.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
              const arr = JSON.parse(txt);
              if (Array.isArray(arr)) {
                batch.forEach((k, idx) => { if (arr.at(idx)) dict[k] = String(arr.at(idx)); });
                localStorage.setItem('zw_ai_i18n_v4', JSON.stringify(aiCache));
                translatePage(code);
              }
            }
          } catch (e) {}
        }
        isBusy = false;
      }, 200);
    }
  }

  function mountControls() {
    applyTheme(curTheme);
    if (!document.getElementById('zw-i18n-font-fix')) {
      const st = document.createElement('style');
      st.id = 'zw-i18n-font-fix';
      st.textContent = `
        .header-kicker { font-size: 0.9rem !important; }
        .header-title { font-size: 2.15rem !important; line-height: 1.2 !important; }
        .header-subtitle { font-size: 1.05rem !important; }
        .field-label { font-size: 0.96rem !important; }
        .zw-wiz-ymd-row span { font-size: 0.95rem !important; white-space: nowrap !important; }

        /* 手機版專屬排版修復：防止標題被右上角選單擠扁 */
        @media (max-width: 768px) {
          header, .site-header, .app-header {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 12px !important;
          }
          .header-actions {
            width: 100% !important;
            display: flex !important;
            flex-wrap: wrap !important;
            justify-content: flex-start !important;
            gap: 8px !important;
          }
          #ziwei-native-lang, #zw-theme-select {
            flex: 1 1 auto !important;
            min-width: 135px !important;
            font-size: 0.92rem !important;
            padding: 6px 8px !important;
          }
          .header-title {
            font-size: 1.75rem !important;
            white-space: normal !important;
          }
        }
      `;
      document.head.appendChild(st);
    }
    const actions = document.querySelector('.header-actions');
    if (!actions || document.getElementById('ziwei-native-lang')) return;
    const style = 'min-height:44px; padding:6px 12px; border-radius:8px; border:1.5px solid #FBBF24; background:#2B0D24; color:#FDE047; font-size:1rem; font-weight:700; cursor:pointer; outline:none;';

    const tSel = document.createElement('select');
    tSel.id = 'zw-theme-select';
    tSel.style.cssText = style;
    tSel.innerHTML = THEMES.map(t => `<option value="${t.id}" ${t.id === curTheme ? 'selected' : ''}>${t.label}</option>`).join('');
    tSel.onchange = e => applyTheme(e.target.value);
    actions.insertBefore(tSel, actions.firstChild);

    const lSel = document.createElement('select');
    lSel.id = 'ziwei-native-lang';
    lSel.style.cssText = style;
    lSel.innerHTML = LANGS.map(l => `<option value="${l.code}" ${l.code === curLang ? 'selected' : ''}>${l.label}</option>`).join('');
    lSel.onchange = e => { isBusy = false; translatePage(e.target.value); };
    actions.insertBefore(lSel, actions.firstChild);

    if (curLang !== 'zh-TW') translatePage(curLang);
  }

  new MutationObserver(() => {
    if (curLang === 'zh-TW') return;
    clearTimeout(domTimer);
    domTimer = setTimeout(() => translatePage(curLang), 150);
  }).observe(document.body, { childList: true, subtree: true });

  const origFetch = window.fetch;
  window.fetch = async function(url, options) {
    const langObj = LANGS.find(l => l.code === curLang);
    if (langObj && curLang !== 'zh-TW' && options && typeof options.body === 'string' && options.body.includes('systemInstruction')) {
      try {
        const parsed = JSON.parse(options.body);
        const firstPart = parsed.systemInstruction && Array.isArray(parsed.systemInstruction.parts) && parsed.systemInstruction.parts.at(0);
        if (firstPart) {
          firstPart.text += `\n\n【CRITICAL LANGUAGE INSTRUCTION】\nYou MUST write your entire response strictly in ${langObj.name}. Do NOT reply in Traditional Chinese.`;
          options = { ...options, body: JSON.stringify(parsed) };
        }
      } catch (e) {}
    }
    return origFetch.call(this, url, options);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountControls);
  else mountControls();
})();
