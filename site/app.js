(function () {
  'use strict';

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wideQuery = window.matchMedia('(min-width: 981px)');
  var reduced = motionQuery.matches;
  var siteLang = window.ArusSiteLang;
  var fmt = new Intl.NumberFormat(siteLang ? siteLang.locale : 'id-ID');
  var REPO = 'arielbudinex-oss/Arus-Download-Manager';
  var CACHE_KEY = 'arus.site.stats.v4';
  var CACHE_TTL = 5 * 60 * 1000;
  var STATS_REFRESH_MS = 5 * 60 * 1000;

  function tr(value) { return siteLang ? siteLang.t(value) : value; }
  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function clamp01(value) { return Math.min(1, Math.max(0, value)); }
  function smoothstep(from, to, value) {
    var t = clamp01((value - from) / (to - from));
    return t * t * (3 - 2 * t);
  }
  function currentLang() { return siteLang && siteLang.current === 'en' ? 'en' : 'id'; }

  /* ---------------------------------------------------------------- nav */

  var nav = $('.nav');
  var menuBtn = $('#menu-btn');
  var menu = $('#mobile-menu');
  var lastScrollFlag = null;

  function setMenu(open) {
    if (!menu || !menuBtn) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  }

  function syncNav() {
    if (!nav) return;
    var scrolled = window.scrollY > 8;
    if (scrolled !== lastScrollFlag) {
      nav.classList.toggle('is-scrolled', scrolled);
      lastScrollFlag = scrolled;
    }
  }

  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { setMenu(menu.hidden); });
    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', function (event) {
      if (!menu.hidden && !event.target.closest('.nav')) setMenu(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.hidden) {
        setMenu(false);
        menuBtn.focus();
      }
    });
  }

  /* ------------------------------------------------------------- reveal */

  var revealEls = $$('.reveal');
  var revealObserver = null;
  if (revealEls.length) {
    if (reduced || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('in'); });
    } else {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in');
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -36px' });
      revealEls.forEach(function (el) { revealObserver.observe(el); });
    }
  }

  /* ------------------------------------------------------ laptop keyboards */

  var keyRows = [
    ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', '◉'],
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'delete'],
    ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
    ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'return'],
    ['shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'shift'],
    ['fn', 'ctrl', 'alt', 'cmd', '', 'cmd', 'alt', '◄', '▼', '►']
  ];
  var wideKeys = { esc: 1.1, delete: 1.5, tab: 1.5, '\\': 1.2, caps: 1.75, return: 1.75, shift: 2.2, cmd: 1.25, alt: 1.1, ctrl: 1.1, fn: 1.1, '◄': 1, '▼': 1, '►': 1 };

  $$('[data-laptop-keys]').forEach(function (container) {
    keyRows.forEach(function (row) {
      var rowEl = document.createElement('div');
      rowEl.className = 'deck-row';
      row.forEach(function (label) {
        var key = document.createElement('span');
        key.className = 'deck-key';
        if (label === '') {
          key.classList.add('deck-key--space');
        } else {
          key.textContent = label;
          if (wideKeys[label]) key.style.flexGrow = wideKeys[label];
        }
        rowEl.appendChild(key);
      });
      container.appendChild(rowEl);
    });
  });

  /* -------------------------------------------------------- scroll scenes */

  var stage = $('[data-stage]');
  var finalStage = $('[data-final]');
  var finalCopy = finalStage ? $('.final-copy', finalStage) : null;
  var story = $('[data-story]');
  var layers = $('[data-layers]');
  var stageCopy = stage ? $('.stage-copy', stage) : null;
  var stageEnd = stage ? $('.stage-end', stage) : null;
  var storySteps = $$('.story-step');
  var storyMocks = $$('.mock');
  var layerItems = $$('.layers-list li');
  var plates = $('.plates');
  var scenesOn = null;
  var heroState = {};
  var finalState = {};
  var storyIndex = -1;
  var layerIndex = -1;

  function scenesEnabled() { return !reduced && wideQuery.matches; }

  function setActive(list, index) {
    list.forEach(function (el, i) { el.classList.toggle('is-active', i === index); });
  }

  function setHeroVar(name, value) {
    if (!stage) return;
    var rounded = Math.round(value * 1000) / 1000;
    if (heroState[name] === rounded) return;
    heroState[name] = rounded;
    stage.style.setProperty(name, String(rounded));
  }

  function setFinalVar(name, value) {
    if (!finalStage) return;
    var rounded = Math.round(value * 1000) / 1000;
    if (finalState[name] === rounded) return;
    finalState[name] = rounded;
    finalStage.style.setProperty(name, String(rounded));
  }

  function clearSceneState() {
    if (stage) {
      ['--copy', '--cue', '--end', '--word', '--word-sink', '--fade', '--p', '--lift', '--open', '--flare'].forEach(function (name) {
        stage.style.removeProperty(name);
      });
      stage.removeAttribute('data-open');
    }
    if (finalStage) {
      ['--open', '--word', '--word-sink', '--fade', '--copy', '--p', '--flare'].forEach(function (name) {
        finalStage.style.removeProperty(name);
      });
      finalStage.removeAttribute('data-copy-shown');
    }
    heroState = {};
    finalState = {};
    if (stageCopy) stageCopy.inert = false;
    if (stageEnd) stageEnd.inert = false;
    if (finalCopy) finalCopy.inert = false;
    if (plates) plates.style.removeProperty('--split');
    storyIndex = 0;
    layerIndex = 0;
    setActive(storySteps, 0);
    setActive(storyMocks, 0);
    setActive(layerItems, 0);
  }

  function sectionProgress(el) {
    var rect = el.getBoundingClientRect();
    var span = el.offsetHeight - window.innerHeight;
    if (span <= 0) return clamp01(-rect.top / Math.max(1, el.offsetHeight));
    return clamp01(-rect.top / span);
  }

  var heroD = 0;
  var finalD = 0;
  var heroTarget = 0;
  var finalTarget = 0;
  var smoothRaf = 0;
  var lastTick = 0;

  function heroVars(d) {
    var spanVh = Math.max(1, stage.offsetHeight - window.innerHeight) / Math.max(1, window.innerHeight);
    var offset = d * spanVh;
    var s = smoothstep(0, 0.68, d);
    setHeroVar('--p', d);
    setHeroVar('--open', s);
    setHeroVar('--lift', 1 - s);
    setHeroVar('--copy', 1 - smoothstep(0.08, 0.44, offset));
    setHeroVar('--cue', 1 - smoothstep(0, 0.07, offset));
    setHeroVar('--word', smoothstep(0.06, 0.52, s));
    setHeroVar('--word-sink', 0.46 + (0.235 - 0.46) * s);
    setHeroVar('--fade', smoothstep(0.18, 0.62, s));
    setHeroVar('--end', smoothstep(0.66, 0.8, d));
    setHeroVar('--flare', 0.4 + 0.6 * s);
    if (stageCopy) stageCopy.inert = d > 0.36;
    if (stageEnd) stageEnd.inert = d < 0.7;
    if (d > 0.66 !== stage.hasAttribute('data-open')) stage.toggleAttribute('data-open', d > 0.66);
    return s;
  }

  function finalVars(d) {
    var s = 1 - smoothstep(0.06, 0.8, d);
    setFinalVar('--p', d);
    setFinalVar('--open', s);
    setFinalVar('--word', smoothstep(0.06, 0.52, s));
    setFinalVar('--word-sink', 0.46 + (0.235 - 0.46) * s);
    setFinalVar('--fade', smoothstep(0.18, 0.62, s));
    setFinalVar('--copy', smoothstep(0.56, 0.86, d));
    setFinalVar('--flare', 0.4 + 0.6 * s);
    if (finalCopy) finalCopy.inert = d < 0.5;
    if (d > 0.5 !== finalStage.hasAttribute('data-copy-shown')) finalStage.toggleAttribute('data-copy-shown', d > 0.5);
    return s;
  }

  function stepScenes(now) {
    var dt = Math.min(now - (lastTick || now), 50);
    lastTick = now;
    var k = 1 - Math.exp(-dt / 80);
    var moving = false;
    var heroOpen = null;
    var finalOpen = null;

    if (stage) {
      var dh = heroTarget - heroD;
      if (window.__ARUS_TEST_INSTANT__) { heroD = heroTarget; }
      else if (Math.abs(dh) > 0.00015) { heroD += dh * k; moving = true; }
      else heroD = heroTarget;
      heroOpen = heroVars(heroD);
    }
    if (finalStage) {
      var df = finalTarget - finalD;
      if (window.__ARUS_TEST_INSTANT__) { finalD = finalTarget; }
      else if (Math.abs(df) > 0.00015) { finalD += df * k; moving = true; }
      else finalD = finalTarget;
      finalOpen = finalVars(finalD);
    }

    if (window.ArusLaptopUpdate) {
      window.ArusLaptopUpdate({
        hero: heroOpen === null ? null : { open: heroOpen },
        final: finalOpen === null ? null : { open: finalOpen }
      });
    }

    if (moving && scenesEnabled()) {
      smoothRaf = requestAnimationFrame(stepScenes);
    } else {
      smoothRaf = 0;
      lastTick = 0;
    }
  }

  function kickScenes() {
    if (!smoothRaf) smoothRaf = requestAnimationFrame(stepScenes);
  }

  function updateScenes() {
    syncNav();
    paintQuote();
    var on = scenesEnabled();
    if (on !== scenesOn) {
      scenesOn = on;
      if (!on) {
        if (smoothRaf) cancelAnimationFrame(smoothRaf);
        smoothRaf = 0;
        lastTick = 0;
        clearSceneState();
      }
    }
    if (!on) return;

    if (stage) heroTarget = sectionProgress(stage);
    if (finalStage) finalTarget = sectionProgress(finalStage);
    kickScenes();

    if (story && storySteps.length) {
      var sp = sectionProgress(story);
      var si = Math.min(storySteps.length - 1, Math.floor(sp * storySteps.length + 0.0001));
      if (si !== storyIndex) {
        storyIndex = si;
        setActive(storySteps, si);
        setActive(storyMocks, si);
      }
    }

    if (layers) {
      var lp = sectionProgress(layers);
      if (plates) {
        var split = Math.round(smoothstep(0.06, 0.82, lp) * 1000) / 1000;
        if (plates.style.getPropertyValue('--split') !== String(split)) {
          plates.style.setProperty('--split', String(split));
        }
      }
      var li = lp < 0.24 ? 0 : (lp < 0.72 ? 1 : 2);
      if (li !== layerIndex) {
        layerIndex = li;
        setActive(layerItems, li);
      }
    }
  }

  var frameQueued = false;
  function queueScenes() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(function () {
      frameQueued = false;
      updateScenes();
    });
  }

  window.addEventListener('scroll', queueScenes, { passive: true });
  window.addEventListener('resize', queueScenes);
  window.addEventListener('orientationchange', queueScenes);
  motionQuery.addEventListener('change', function () {
    reduced = motionQuery.matches;
    scenesOn = null;
    updateScenes();
  });
  wideQuery.addEventListener('change', function () {
    scenesOn = null;
    updateScenes();
  });
  updateScenes();

  /* ---------------------------------------------------------------- quote reveal */

  var quoteP = document.querySelector('.trust-quote p');
  var quoteSpans = [];

  function quoteSource() {
    if (!quoteP) return '';
    var base = quoteP.getAttribute('data-quote-id');
    if (!base) return quoteP.textContent.trim();
    return siteLang && siteLang.current === 'en' ? siteLang.translate(base) : base;
  }

  function clearQuote() {
    for (var i = 0; i < quoteSpans.length; i++) quoteSpans[i].style.opacity = '';
  }

  function paintQuote() {
    if (!quoteP || !quoteSpans.length) return;
    if (!scenesEnabled()) { clearQuote(); return; }
    var rect = quoteP.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    var p = clamp01((vh * 0.9 - rect.top) / (vh * 0.52));
    var n = quoteSpans.length;
    for (var i = 0; i < n; i++) {
      var lit = clamp01((p * (n + 6) - i) / 3);
      quoteSpans[i].style.opacity = String(0.16 + 0.84 * lit);
    }
  }

  function buildQuote() {
    if (!quoteP) return;
    var words = quoteSource().split(' ').filter(Boolean);
    if (!words.length) return;
    quoteP.textContent = '';
    quoteSpans = words.map(function (word, i) {
      var span = document.createElement('span');
      span.textContent = word;
      quoteP.appendChild(span);
      if (i < words.length - 1) quoteP.appendChild(document.createTextNode(' '));
      return span;
    });
    paintQuote();
  }

  buildQuote();
  document.addEventListener('arus:languagechange', buildQuote);

  /* ---------------------------------------------------------------- stats */

  var statEls = $$('.stat [data-count]');
  var statsPlayed = false;

  function formatNumber(value, decimals) {
    var digits = Number(decimals) || 0;
    return new Intl.NumberFormat(siteLang ? siteLang.locale : 'id-ID', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value);
  }

  function runCount(el) {
    var target = Number(el.getAttribute('data-count')) || 0;
    var decimals = Number(el.getAttribute('data-decimals')) || 0;
    if (reduced || target === 0) {
      el.textContent = formatNumber(target, decimals);
      return;
    }
    var start = performance.now();
    var duration = 1300;
    function frame(now) {
      var t = clamp01((now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatNumber(target * eased, decimals);
      if (t < 1) requestAnimationFrame(frame);
      else el.textContent = formatNumber(target, decimals);
    }
    requestAnimationFrame(frame);
  }

  function playStats() {
    if (statsPlayed) return;
    statsPlayed = true;
    statEls.forEach(runCount);
  }

  if (statEls.length) {
    var statsHost = $('.stats');
    if (reduced || !('IntersectionObserver' in window) || !statsHost) {
      playStats();
    } else {
      var statsObserver = new IntersectionObserver(function (entries) {
        if (!entries[entries.length - 1].isIntersecting) return;
        statsObserver.disconnect();
        playStats();
      }, { threshold: 0.35 });
      statsObserver.observe(statsHost);
    }
  }

  function reformatStats() {
    statEls.forEach(function (el) {
      var decimals = Number(el.getAttribute('data-decimals')) || 0;
      el.textContent = formatNumber(Number(el.getAttribute('data-count')) || 0, decimals);
    });
  }

  /* ----------------------------------------------------- download totals */

  var downloadTotal = null;

  function renderDownloadTotal() {
    $$('[data-download-total]').forEach(function (el) {
      el.textContent = downloadTotal === null ? '—' : fmt.format(downloadTotal);
    });
  }

  function readCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var cached = JSON.parse(raw);
      if (!cached || Date.now() - cached.at > CACHE_TTL) return null;
      if (typeof cached.downloads !== 'number') return null;
      return cached;
    } catch (error) {
      return null;
    }
  }

  function writeCache(downloads) {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), downloads: downloads }));
    } catch (error) {
      /* local storage may be unavailable */
    }
  }

  function fetchJson(url, ms) {
    var controller = 'AbortController' in window ? new AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, ms) : null;
    var options = { headers: { Accept: 'application/json' } };
    if (controller) options.signal = controller.signal;
    return fetch(url, options).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).finally(function () {
      if (timer) window.clearTimeout(timer);
    });
  }

  function applyDownloads(value) {
    var downloads = Number(value);
    if (!Number.isFinite(downloads) || downloads < 0) return;
    downloadTotal = downloads;
    renderDownloadTotal();
    writeCache(downloads);
  }

  function loadFromGitHub() {
    fetchJson('https://api.github.com/repos/' + REPO + '/releases?per_page=100', 9000)
      .then(function (releases) {
        var downloads = 0;
        (Array.isArray(releases) ? releases : []).forEach(function (release) {
          (release.assets || []).forEach(function (asset) {
            if (!/\.(exe|msi)$/i.test(asset.name || '')) return;
            downloads += Number(asset.download_count) || 0;
          });
        });
        applyDownloads(downloads);
      })
      .catch(function () {
        renderDownloadTotal();
      });
  }

  function refreshStats() {
    fetchJson('/api/stats', 7000)
      .then(function (data) {
        if (!data || typeof data.downloads !== 'number') throw new Error('stats');
        applyDownloads(data.downloads);
      })
      .catch(loadFromGitHub);
  }

  (function initStats() {
    var cached = readCache();
    if (cached) {
      downloadTotal = cached.downloads;
      renderDownloadTotal();
    }
    refreshStats();
    window.setInterval(function () {
      if (document.visibilityState === 'visible') refreshStats();
    }, STATS_REFRESH_MS);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') refreshStats();
    });
  })();

  /* ----------------------------------------------------------------- FAQ */

  var FAQ_DATA = [
    {
      q: { id: 'Apakah Arus benar-benar gratis?', en: 'Is Arus really free?' },
      a: {
        id: 'Ya. Lisensinya MIT. Tidak ada iklan, tidak ada fitur berbayar, dan dukungan QRIS sifatnya opsional.',
        en: 'Yes. It is MIT licensed. There are no ads, no paid features, and QRIS support is optional.'
      }
    },
    {
      q: { id: 'Apakah ekstensi browser otomatis terpasang?', en: 'Does the browser extension install automatically?' },
      a: {
        id: 'Tidak. Chrome dan Edge tidak mengizinkan pemasangan senyap. Arus menampilkan panduan sekali: aktifkan Developer mode, pilih Load unpacked, lalu arahkan ke folder ekstensi. Langkah ini opsional; clipboard tetap menangkap tautan.',
        en: 'No. Chrome and Edge do not allow silent installs. Arus shows a guide once: turn on Developer mode, choose Load unpacked, then point it at the extension folder. This step is optional; the clipboard still catches links.'
      }
    },
    {
      q: { id: 'Apakah unduhan bisa dilanjutkan?', en: 'Can downloads be resumed?' },
      a: {
        id: 'Bisa, selama server mendukung range request. Progres tiap bagian disimpan, jadi Arus melanjutkan dari byte terakhir, bukan dari nol.',
        en: 'Yes, as long as the server supports range requests. Progress for each part is saved, so Arus continues from the last byte instead of starting over.'
      }
    },
    {
      q: { id: 'Kenapa YouTube tidak didukung?', en: 'Why is YouTube not supported?' },
      a: {
        id: 'Arus tidak mengambil stream dari situs yang memproteksi kontennya. Fitur seperti itu melanggar ketentuan platform, jadi tidak akan ditambahkan. Gunakan Arus untuk file yang memang boleh kamu unduh.',
        en: 'Arus does not capture streams from sites that protect their content. That kind of feature violates platform terms, so it will not be added. Use Arus for files you are allowed to download.'
      }
    },
    {
      q: { id: 'Apakah perlu memasang ffmpeg?', en: 'Do I need to install ffmpeg?' },
      a: {
        id: 'Hanya untuk HLS dan DASH. Arus mendeteksi ffmpeg yang sudah terpasang dan memakainya untuk menggabungkan segmen. Unduhan file biasa tidak memerlukan ffmpeg.',
        en: 'Only for HLS and DASH. Arus detects an installed ffmpeg and uses it to join the segments. Regular file downloads do not need ffmpeg.'
      }
    },
    {
      q: { id: 'Data saya dikirim ke mana?', en: 'Where is my data sent?' },
      a: {
        id: 'Tidak ada telemetri otomatis. Riwayat unduhan dan pengaturan tersimpan lokal di PC-mu. Arus terhubung keluar hanya saat mengunduh, memindai halaman, mengecek rilis, atau saat kamu sendiri mengirim laporan.',
        en: 'There is no automatic telemetry. Download history and settings stay local on your PC. Arus only connects out when downloading, scanning a page, checking releases, or when you send a report yourself.'
      }
    }
  ];

  var faqButtons = $$('.faq-pill');
  var faqGroup = $('.faq-pills');
  var chatQ = $('#chat-q');
  var chatAEl = $('#chat-a');
  var chatBox = $('.chat-a');
  var chatSrc = $('.chat-src');
  var activeFaq = 0;
  var faqToken = 0;
  var faqTimer = 0;

  function faqLabel(key) {
    var lang = currentLang();
    if (key === 'src') return lang === 'en' ? 'Help center' : 'Pusat bantuan';
    return lang === 'en' ? 'Choose a question' : 'Pilih pertanyaan';
  }

  function renderFaqPills() {
    var lang = currentLang();
    faqButtons.forEach(function (button, index) {
      var data = FAQ_DATA[index];
      if (!data) return;
      button.textContent = data.q[lang];
      button.setAttribute('aria-pressed', String(index === activeFaq));
      button.classList.toggle('is-active', index === activeFaq);
    });
    if (faqGroup) faqGroup.setAttribute('aria-label', faqLabel('group'));
    if (chatSrc) {
      Array.prototype.slice.call(chatSrc.childNodes).forEach(function (node) {
        if (node.nodeType === 3) node.nodeValue = ' ' + faqLabel('src');
      });
    }
  }

  function typeAnswer(text) {
    if (!chatAEl) return;
    faqToken += 1;
    var token = faqToken;
    if (faqTimer) { window.clearInterval(faqTimer); faqTimer = 0; }
    chatAEl.textContent = '';
    if (chatBox) chatBox.classList.add('is-typing');
    if (reduced) {
      chatAEl.textContent = text;
      if (chatBox) chatBox.classList.remove('is-typing');
      return;
    }
    var index = 0;
    faqTimer = window.setInterval(function () {
      if (token !== faqToken) {
        window.clearInterval(faqTimer);
        faqTimer = 0;
        return;
      }
      index = Math.min(text.length, index + 2);
      chatAEl.textContent = text.slice(0, index);
      if (index >= text.length) {
        window.clearInterval(faqTimer);
        faqTimer = 0;
        if (chatBox) chatBox.classList.remove('is-typing');
      }
    }, 14);
  }

  function selectFaq(index, instant) {
    if (!FAQ_DATA[index]) return;
    activeFaq = index;
    var lang = currentLang();
    faqButtons.forEach(function (button, i) {
      var active = i === index;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.textContent = FAQ_DATA[i] ? FAQ_DATA[i].q[lang] : button.textContent;
    });
    if (chatQ) chatQ.textContent = FAQ_DATA[index].q[lang];
    var answer = FAQ_DATA[index].a[lang];
    if (instant) {
      faqToken += 1;
      if (faqTimer) { window.clearInterval(faqTimer); faqTimer = 0; }
      if (chatAEl) chatAEl.textContent = answer;
      if (chatBox) chatBox.classList.remove('is-typing');
    } else {
      typeAnswer(answer);
    }
  }

  if (faqButtons.length) {
    faqButtons.forEach(function (button, index) {
      button.addEventListener('click', function () { selectFaq(index, false); });
    });
    renderFaqPills();
    selectFaq(0, true);
  }

  /* --------------------------------------------------------------- QRIS */

  var dialog = $('#support-dialog');
  var amountInput = $('#support-amount');
  var amountHint = $('#amount-hint');
  var qrHost = $('#support-qr');
  var qrLabel = $('#qr-amount-label');
  var supportState = { lastValid: 25000 };
  var lastTrigger = null;

  function renderQr(amount) {
    if (!qrHost) return;
    try {
      window.ArusQris.render(qrHost, amount);
    } catch (error) {
      qrHost.textContent = tr('QR tidak tersedia');
    }
  }

  function markPresets(amount) {
    if (!dialog) return;
    $$('.preset', dialog).forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.getAttribute('data-amount')) === amount));
    });
  }

  function setAmount(value, options) {
    options = options || {};
    var amount = Math.round(Number(value) || 0);
    if (options.write !== false && amountInput) {
      amountInput.value = amount > 0 ? fmt.format(amount) : '';
    }
    markPresets(amount);
    if (!amountHint || !window.ArusQris) return;
    if (amount < window.ArusQris.min) {
      amountHint.textContent = tr('Minimal Rp 1.000.');
      amountHint.classList.add('is-error');
      return;
    }
    if (amount > window.ArusQris.max) {
      amountHint.textContent = tr('Maksimal Rp 50.000.000.');
      amountHint.classList.add('is-error');
      return;
    }
    amountHint.textContent = tr('Nominal bebas, minimal Rp 1.000.');
    amountHint.classList.remove('is-error');
    supportState.lastValid = amount;
    if (qrLabel) qrLabel.textContent = 'Rp ' + fmt.format(amount);
    renderQr(amount);
  }

  function showStep(step) {
    var value = step === 'qris' ? 'qris' : 'thanks';
    $$('[data-support-step]').forEach(function (el) {
      el.hidden = el.getAttribute('data-support-step') !== value;
    });
    if (dialog) {
      dialog.setAttribute('aria-labelledby', value === 'qris' ? 'qris-title' : 'support-title');
    }
    if (value === 'qris') setAmount(supportState.lastValid);
  }

  function focusAmount() {
    if (!amountInput) return;
    window.setTimeout(function () {
      amountInput.focus({ preventScroll: true });
      amountInput.select();
    }, 50);
  }

  function focusThanks() {
    if (!dialog) return;
    window.setTimeout(function () {
      var next = $('[data-support-next]', dialog);
      if (next) next.focus({ preventScroll: true });
    }, 50);
  }

  function openSupport(trigger, step) {
    if (!dialog) return;
    lastTrigger = trigger || document.activeElement;
    if (dialog.open) {
      showStep(step);
      return;
    }
    showStep(step);
    dialog.showModal();
    document.documentElement.classList.add('dialog-open');
    if (step === 'qris') focusAmount();
    else focusThanks();
  }

  function closeSupport() {
    if (dialog && dialog.open) dialog.close();
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  if (dialog && amountInput) {
    $$('.preset', dialog).forEach(function (button) {
      button.addEventListener('click', function () {
        setAmount(Number(button.getAttribute('data-amount')));
      });
    });

    amountInput.addEventListener('input', function () {
      var digits = Number(amountInput.value.replace(/\D+/g, '')) || 0;
      if (digits > 0) {
        setAmount(digits, { write: false });
        amountInput.value = fmt.format(digits);
      } else {
        amountInput.value = '';
        if (amountHint) {
          amountHint.textContent = tr('Minimal Rp 1.000.');
          amountHint.classList.add('is-error');
        }
        markPresets(0);
      }
    });
    amountInput.addEventListener('focus', function () { amountInput.select(); });
    amountInput.addEventListener('blur', function () {
      setAmount(supportState.lastValid);
      amountInput.value = fmt.format(supportState.lastValid);
    });

    $$('[data-open-support]').forEach(function (button) {
      button.addEventListener('click', function () { openSupport(button, 'qris'); });
    });
    $$('[data-support-next]').forEach(function (button) {
      button.addEventListener('click', function () {
        showStep('qris');
        focusAmount();
      });
    });
    $$('[data-support-back]').forEach(function (button) {
      button.addEventListener('click', function () {
        showStep('thanks');
        focusThanks();
      });
    });
    $$('[data-close-support]').forEach(function (button) {
      button.addEventListener('click', closeSupport);
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeSupport();
    });
    dialog.addEventListener('close', function () {
      document.documentElement.classList.remove('dialog-open');
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus({ preventScroll: true });
      }
    });

    /* Support offer appears after a download link starts. */
    $$('[data-download]').forEach(function (link) {
      link.addEventListener('click', function () {
        window.setTimeout(function () { openSupport(link, 'thanks'); }, 700);
      });
    });

    var saveQr = $('#save-qr');
    if (saveQr) {
      saveQr.addEventListener('click', function () {
        var svg = qrHost ? qrHost.querySelector('svg') : null;
        if (!svg) return;
        var source = new XMLSerializer().serializeToString(svg);
        var svgBlob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + source], { type: 'image/svg+xml;charset=utf-8' });
        var svgUrl = URL.createObjectURL(svgBlob);
        var filename = 'arus-qris-' + supportState.lastValid;
        var image = new Image();
        image.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = 1024;
          canvas.height = 1024;
          var context = canvas.getContext('2d');
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, 1024, 1024);
          context.drawImage(image, 0, 0, 1024, 1024);
          URL.revokeObjectURL(svgUrl);
          canvas.toBlob(function (blob) {
            if (blob) downloadBlob(blob, filename + '.png');
          }, 'image/png');
        };
        image.onerror = function () {
          URL.revokeObjectURL(svgUrl);
          downloadBlob(svgBlob, filename + '.svg');
        };
        image.src = svgUrl;
      });
    }
  }

  /* ------------------------------------------------------- language sync */

  document.addEventListener('arus:languagechange', function () {
    fmt = new Intl.NumberFormat(siteLang ? siteLang.locale : 'id-ID');
    renderDownloadTotal();
    if (statsPlayed) reformatStats();
    renderFaqPills();
    selectFaq(activeFaq, true);
    if (amountInput) amountInput.value = fmt.format(supportState.lastValid);
    if (dialog && dialog.open) setAmount(supportState.lastValid);
    updateScenes();
  });
})();
