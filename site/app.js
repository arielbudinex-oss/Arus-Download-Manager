(function () {
  'use strict';

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  var reduced = motionQuery.matches;
  var motionControllers = [];
  var siteLang = window.ArusSiteLang;
  var fmt = new Intl.NumberFormat(siteLang ? siteLang.locale : 'id-ID');
  var REPO = 'arielbudinex-oss/Arus-Download-Manager';
  var CACHE_KEY = 'arus.site.stats.v3';
  var CACHE_TTL = 5 * 60 * 1000;
  var STATS_REFRESH_MS = 60 * 1000;

  function tr(value) { return siteLang ? siteLang.t(value) : value; }

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  /* ---------------------------------------------------------------- nav */

  var nav = $('.nav');
  function onScroll() {
    if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  var menuBtn = $('#menu-btn');
  var menu = $('#mobile-menu');
  function setMenu(open) {
    if (!menu || !menuBtn) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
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
      if (event.key === 'Escape' && !menu.hidden) setMenu(false);
    });
  }

  /* ------------------------------------------------------------- ticker */

  var ticker = $('.ticker');
  var tickerToggle = $('#ticker-toggle');
  if (ticker && tickerToggle) {
    tickerToggle.addEventListener('click', function () {
      var paused = ticker.classList.toggle('is-paused');
      var label = tr(paused ? 'Lanjut' : 'Jeda');
      tickerToggle.setAttribute('aria-label', label);
      tickerToggle.querySelector('span').textContent = label;
    });
  }

  /* Scroll velocity: the marquee leans into the scroll, then settles. */
  var tickerTrack = ticker ? $('.ticker-track', ticker) : null;
  if (ticker && tickerTrack && typeof tickerTrack.getAnimations === 'function') {
    var tickerVisible = true;
    if ('IntersectionObserver' in window) {
      tickerVisible = false;
      new IntersectionObserver(function (entries) {
        tickerVisible = entries[entries.length - 1].isIntersecting;
      }).observe(ticker);
    }
    var tickerRate = 1, tickerRaf = 0;
    var tickerLastY = window.scrollY, tickerLastT = 0;

    function setTickerRate(rate) {
      tickerRate = rate;
      tickerTrack.getAnimations().forEach(function (anim) {
        if (anim.playbackRate !== rate) anim.playbackRate = rate;
      });
    }
    function tickerDecay(now) {
      tickerRaf = 0;
      var dt = Math.min((now - (tickerDecay.last || now)) / 1000, 0.05);
      tickerDecay.last = now;
      var next = tickerRate + (1 - tickerRate) * (1 - Math.exp(-dt / 0.38));
      if (next < 1.03) { setTickerRate(1); return; }
      setTickerRate(next);
      tickerRaf = requestAnimationFrame(tickerDecay);
    }
    window.addEventListener('scroll', function () {
      if (reduced || !tickerVisible) return;
      var now = performance.now();
      if (!tickerLastT) { tickerLastY = window.scrollY; tickerLastT = now; return; }
      var dy = Math.abs(window.scrollY - tickerLastY);
      var dt = Math.max((now - tickerLastT) / 1000, 0.016);
      tickerLastY = window.scrollY;
      tickerLastT = now;
      var next = Math.min(4.5, 1 + (dy / dt) / 1500);
      if (next <= tickerRate + 0.04) return;
      setTickerRate(next);
      if (!tickerRaf) {
        tickerDecay.last = now;
        tickerRaf = requestAnimationFrame(tickerDecay);
      }
    }, { passive: true });
  }

  /* ------------------------------------------------------------- reveal */

  var revealEls = $$('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px' });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  var guideSteps = $$('.guide-step');
  var guideLinks = $$('.guide-nav > a');
  if (guideSteps.length && guideLinks.length && 'IntersectionObserver' in window) {
    var guideSpy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        guideLinks.forEach(function (link) {
          var active = link.getAttribute('href') === '#' + entry.target.id;
          link.classList.toggle('is-active', active);
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-24% 0px -62% 0px', threshold: 0 });
    guideSteps.forEach(function (step) { guideSpy.observe(step); });
  }

  /* ------------------------------------------------------- motion lifecycle */

  // One timestamp-driven RAF per figure. No work while hidden, offscreen or settled.
  function motionFor(element, draw, calm, suspend) {
    var raf = 0, last = 0, visible = !('IntersectionObserver' in window);
    function stop() { cancelAnimationFrame(raf); raf = 0; last = 0; }
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 1 / 30) : 0;
      last = now;
      if (draw(dt)) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function wake() {
      if (!raf && visible && !document.hidden && !reduced) raf = requestAnimationFrame(frame);
    }
    function sync() {
      stop();
      if (reduced) calm();
      else if (visible && !document.hidden) wake();
      else if (suspend) suspend();
    }
    var observer = visible ? null : new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].isIntersecting;
      sync();
    });
    if (observer) observer.observe(element);
    var controller = {
      wake: wake, stop: stop, sync: sync,
      destroy: function () {
        stop();
        if (observer) observer.disconnect();
        motionControllers = motionControllers.filter(function (item) { return item !== controller; });
      }
    };
    motionControllers.push(controller);
    return controller;
  }
  function syncMotion() { motionControllers.slice().forEach(function (item) { item.sync(); }); }
  motionQuery.addEventListener('change', function () {
    reduced = motionQuery.matches;
    if (reduced) {
      revealEls.forEach(function (el) { el.classList.add('in'); });
      if (revealObserver) revealObserver.disconnect();
    }
    syncMotion();
    renderDemo();
  });
  document.addEventListener('visibilitychange', syncMotion);

  /* Adapted from React Bits SpotlightCard and Magnet, pinned at
     9d9c687dc4f55b23539aa5417b703078047efa74. Copyright (c) 2026 David Haz.
     MIT + Commons Clause; full notice and source paths in THIRD_PARTY_NOTICES.md.
     Site-specific only: no proximity field, grain, tilt, flare or ambient loops. */

  var pointerResets = [];
  pointerQuery.addEventListener('change', function () { pointerResets.forEach(function (reset) { reset(); }); });
  window.addEventListener('blur', function () { pointerResets.forEach(function (reset) { reset(); }); });

  $$('.magnetic').forEach(function (button) {
    var inner = $('.magnetic-inner', button);
    if (!inner) return;
    var x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0;
    function reset() {
      x = y = vx = vy = tx = ty = 0;
      inner.style.transform = '';
      motion.stop();
    }
    var motion = motionFor(button, function (dt) {
      // Magnet's damped spring, sub-stepped for stable high-refresh rendering.
      var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (var i = 0; i < steps; i++) {
        var step = dt / steps;
        vx += (170 * (tx - x) - 26 * vx) * step;
        vy += (170 * (ty - y) - 26 * vy) * step;
        x += vx * step; y += vy * step;
      }
      var settled = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) < 0.05;
      if (settled) { x = tx; y = ty; vx = vy = 0; }
      inner.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
      return !settled;
    }, reset, reset);
    pointerResets.push(reset);
    button.addEventListener('pointermove', function (event) {
      if (reduced || !pointerQuery.matches || event.pointerType === 'touch') return;
      var rect = button.getBoundingClientRect();
      tx = (event.clientX - rect.left - rect.width / 2) / 12;
      ty = (event.clientY - rect.top - rect.height / 2) / 12;
      var length = Math.hypot(tx, ty);
      if (length > 4) { tx *= 4 / length; ty *= 4 / length; }
      motion.wake();
    });
    button.addEventListener('pointerleave', function () { tx = ty = 0; motion.wake(); });
    button.addEventListener('pointercancel', reset);
    button.addEventListener('focus', reset);
  });

  var shot = $('.spotlight');
  if (shot) {
    var sx = 0, sy = 0, px = 0, py = 0, presence = 0, targetPresence = 0;
    function resetSpotlight() {
      presence = targetPresence = 0;
      shot.style.setProperty('--spot-presence', '0');
      spotlightMotion.stop();
    }
    var spotlightMotion = motionFor(shot, function (dt) {
      var follow = 1 - Math.exp(-dt / 0.08);
      sx += (px - sx) * follow; sy += (py - sy) * follow;
      presence += (targetPresence - presence) * (1 - Math.exp(-dt / 0.14));
      var settled = Math.abs(px - sx) + Math.abs(py - sy) < 0.1 && Math.abs(targetPresence - presence) < 0.002;
      if (settled) { sx = px; sy = py; presence = targetPresence; }
      shot.style.setProperty('--spot-x', sx.toFixed(1) + 'px');
      shot.style.setProperty('--spot-y', sy.toFixed(1) + 'px');
      shot.style.setProperty('--spot-presence', presence.toFixed(3));
      return !settled;
    }, resetSpotlight, resetSpotlight);
    pointerResets.push(resetSpotlight);
    shot.addEventListener('pointermove', function (event) {
      if (reduced || !pointerQuery.matches || event.pointerType === 'touch') return;
      var rect = shot.getBoundingClientRect();
      px = event.clientX - rect.left; py = event.clientY - rect.top;
      if (presence < 0.02) { sx = px; sy = py; }
      targetPresence = 1;
      spotlightMotion.wake();
    });
    shot.addEventListener('pointerleave', function () { targetPresence = 0; spotlightMotion.wake(); });
    shot.addEventListener('pointercancel', resetSpotlight);
    shot.addEventListener('focus', function () {
      if (reduced || !shot.matches(':focus-visible')) return;
      px = shot.clientWidth / 2; py = 0; sx = px; sy = py;
      targetPresence = 1; spotlightMotion.wake();
    });
    shot.addEventListener('blur', resetSpotlight);

    /* Depth tilt: pointer drives a small 3D rotation plus a moving glare. */
    if (pointerQuery.matches) {
      var tiltX = 0, tiltY = 0, tiltTargetX = 0, tiltTargetY = 0;
      var glare = 0, glareTarget = 0;
      var glareX = 50, glareY = 40, glareTargetX = 50, glareTargetY = 40;

      function resetTilt() {
        tiltTargetX = tiltTargetY = 0;
        glareTarget = 0;
        tiltMotion.stop();
        shot.style.transform = '';
        shot.classList.remove('is-tilting');
      }
      var tiltMotion = motionFor(shot, function (dt) {
        var ease = 1 - Math.exp(-dt / 0.08);
        tiltX += (tiltTargetX - tiltX) * ease;
        tiltY += (tiltTargetY - tiltY) * ease;
        glareX += (glareTargetX - glareX) * ease;
        glareY += (glareTargetY - glareY) * ease;
        glare += (glareTarget - glare) * (1 - Math.exp(-dt / 0.15));
        var settled = Math.abs(tiltTargetX - tiltX) + Math.abs(tiltTargetY - tiltY) < 0.02 &&
          Math.abs(glareTarget - glare) < 0.004;
        if (settled) { tiltX = tiltTargetX; tiltY = tiltTargetY; glare = glareTarget; }
        if (settled && glare < 0.01) {
          shot.style.transform = '';
          shot.classList.remove('is-tilting');
          return false;
        }
        shot.style.transform = 'perspective(1200px) rotateX(' + tiltX.toFixed(2) + 'deg) rotateY(' + tiltY.toFixed(2) + 'deg) translate3d(0, -2px, 0)';
        shot.style.setProperty('--glare-x', glareX.toFixed(1) + '%');
        shot.style.setProperty('--glare-y', glareY.toFixed(1) + '%');
        shot.classList.toggle('is-tilting', glare > 0.01);
        return true;
      }, resetTilt, resetTilt);
      pointerResets.push(resetTilt);

      shot.addEventListener('pointermove', function (event) {
        if (reduced || !pointerQuery.matches || event.pointerType === 'touch') return;
        var rect = shot.getBoundingClientRect();
        var nx = (event.clientX - rect.left) / rect.width - 0.5;
        var ny = (event.clientY - rect.top) / rect.height - 0.5;
        tiltTargetY = nx * 6;
        tiltTargetX = -ny * 4.5;
        glareTargetX = (nx + 0.5) * 100;
        glareTargetY = (ny + 0.5) * 100;
        glareTarget = 1;
        tiltMotion.wake();
      });
      shot.addEventListener('pointerleave', function () {
        tiltTargetX = tiltTargetY = 0;
        glareTarget = 0;
        tiltMotion.wake();
      });
      shot.addEventListener('pointercancel', resetTilt);
      shot.addEventListener('blur', resetTilt);
    }
  }

  /* ------------------------------------------------------ hero filaments */

  var heroCanvas = $('#hero-threads');
  var heroSection = $('.hero');
  if (heroCanvas && heroSection && heroCanvas.getContext) {
    var heroCtx = heroCanvas.getContext('2d');
    var heroThreads = [];
    var heroPackets = [];
    var heroSize = { w: 0, h: 0, dpr: 1 };
    var heroClock = 0;
    var heroMouse = { x: 0, y: 0, active: false };

    function heroThreadY(thread, x, time) {
      var y = thread.y + Math.sin(x * thread.freq + time * thread.speed + thread.phase) * thread.amp;
      if (heroMouse.active) {
        var dx = x - heroMouse.x;
        var dy = thread.y - heroMouse.y;
        y -= 18 * Math.exp(-(dx * dx + dy * dy) / 46000);
      }
      return y;
    }

    function sizeHeroCanvas() {
      var rect = heroCanvas.getBoundingClientRect();
      var w = Math.max(1, rect.width);
      var h = Math.max(1, rect.height);
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (w === heroSize.w && h === heroSize.h && dpr === heroSize.dpr) return;
      heroSize = { w: w, h: h, dpr: dpr };
      heroCanvas.width = Math.round(w * dpr);
      heroCanvas.height = Math.round(h * dpr);
      heroCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.max(22, Math.min(64, Math.round(w * h / 24000)));
      heroThreads = [];
      heroPackets = [];
      for (var i = 0; i < count; i++) {
        heroThreads.push({
          y: (i + 0.5) / count * (h + 80) - 40 + (Math.random() - 0.5) * 18,
          amp: 7 + Math.random() * 26,
          freq: 0.0016 + Math.random() * 0.0026,
          speed: 0.35 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.045 + Math.random() * 0.08,
          width: 0.6 + Math.random() * 0.9,
          tone: Math.random() < 0.85 ? 0 : 1
        });
      }
      [0.2, 0.42, 0.63, 0.82].forEach(function (position, index) {
        heroPackets.push({
          lane: Math.min(count - 1, Math.floor(position * count)),
          offset: index * 173,
          speed: 54 + Math.random() * 46
        });
      });
    }

    function drawHero(time) {
      var w = heroSize.w, h = heroSize.h;
      heroCtx.clearRect(0, 0, w, h);
      for (var i = 0; i < heroThreads.length; i++) {
        var thread = heroThreads[i];
        heroCtx.beginPath();
        for (var x = -48; x <= w + 48; x += 26) {
          var y = heroThreadY(thread, x, time);
          if (x === -48) heroCtx.moveTo(x, y);
          else heroCtx.lineTo(x, y);
        }
        heroCtx.strokeStyle = thread.tone === 1
          ? 'rgba(232, 193, 138, ' + thread.alpha.toFixed(3) + ')'
          : 'rgba(178, 210, 246, ' + thread.alpha.toFixed(3) + ')';
        heroCtx.lineWidth = thread.width;
        heroCtx.stroke();
      }
      for (var p = 0; p < heroPackets.length; p++) {
        var packet = heroPackets[p];
        var lane = heroThreads[packet.lane];
        if (!lane) continue;
        var px = -60 + ((packet.offset + time * packet.speed) % (w + 140));
        var py = heroThreadY(lane, px, time);
        heroCtx.beginPath();
        heroCtx.arc(px, py, 8, 0, Math.PI * 2);
        heroCtx.fillStyle = 'rgba(99, 182, 255, 0.12)';
        heroCtx.fill();
        heroCtx.beginPath();
        heroCtx.arc(px, py, 1.8, 0, Math.PI * 2);
        heroCtx.fillStyle = 'rgba(198, 229, 255, 0.9)';
        heroCtx.fill();
      }
    }

    function calmHero() {
      sizeHeroCanvas();
      drawHero(12.5);
    }

    var heroMotion = motionFor(heroCanvas, function (dt) {
      heroClock += dt;
      drawHero(heroClock);
      return true;
    }, calmHero);

    heroSection.addEventListener('pointermove', function (event) {
      if (reduced || event.pointerType === 'touch') return;
      var rect = heroCanvas.getBoundingClientRect();
      heroMouse.x = event.clientX - rect.left;
      heroMouse.y = event.clientY - rect.top;
      heroMouse.active = true;
    }, { passive: true });
    heroSection.addEventListener('pointerleave', function () { heroMouse.active = false; });
    pointerResets.push(function () { heroMouse.active = false; });

    var heroResize = 0;
    window.addEventListener('resize', function () {
      window.clearTimeout(heroResize);
      heroResize = window.setTimeout(function () {
        sizeHeroCanvas();
        if (reduced) drawHero(12.5);
      }, 160);
    });

    sizeHeroCanvas();
    heroMotion.sync();
  }

  /* ------------------------------------------------------ parallel download */

  var demo = $('#cara-kerja');
  var demoPlay = $('#transfer-play');
  var demoSlow = $('#transfer-slow');
  var demoValues = [0, 0, 0, 0];
  var demoRunning = false, demoStarted = false, demoSlowOn = false;
  var demoStatus = 'Siap. Coba perlambat satu koneksi.';
  var demoMotion;

  function sayDemo(text) {
    demoStatus = text;
    var status = $('#transfer-status');
    if (status && status.textContent !== tr(text)) status.textContent = tr(text);
  }
  function demoDone() { return demoValues.every(function (value) { return value === 64; }); }
  function renderDemo() {
    if (!demo) return;
    var total = 0;
    $$('.transfer-lane', demo).forEach(function (lane, index) {
      var value = Math.floor(demoValues[index]);
      total += value;
      $('.lane-track i', lane).style.transform = 'scaleX(' + demoValues[index] / 64 + ')';
      var label = value + ' / 64 MB';
      if ($('.lane-amount', lane).textContent !== label) $('.lane-amount', lane).textContent = label;
    });
    $$('.disk-parts i', demo).forEach(function (part, index) { part.style.transform = 'scaleX(' + demoValues[index] / 64 + ')'; });
    var totalLabel = total + ' / 256 MB';
    if ($('#transfer-total').textContent !== totalLabel) $('#transfer-total').textContent = totalLabel;
    var action = reduced ? 'Tampilkan hasil' : demoRunning ? 'Jeda simulasi' : demoDone() ? 'Ulangi simulasi' : demoStarted ? 'Lanjutkan simulasi' : 'Jalankan simulasi';
    if (demoPlay.textContent !== tr(action)) demoPlay.textContent = tr(action);
    sayDemo(demoStatus);
  }
  function finishDemo() {
    if (demoStarted) {
      demoValues = [64, 64, 64, 64]; demoRunning = false;
      sayDemo('Selesai. Semua bagian sudah ditulis ke disk.');
    }
    renderDemo();
  }
  if (demo && demoPlay && demoSlow) {
    $('.transfer-controls', demo).hidden = false;
    demoPlay.setAttribute('data-no-i18n', '');
    demoMotion = motionFor(demo, function (dt) {
      if (!demoRunning) return false;
      demoValues = demoValues.map(function (value, index) {
        var seconds = index === 1 && demoSlowOn ? 7 : [4, 2.7, 3.4, 3][index];
        return Math.min(64, value + dt * 64 / seconds);
      });
      if (demoDone()) finishDemo();
      else if (demoSlowOn && demoValues[0] === 64 && demoValues[2] === 64 && demoValues[3] === 64) sayDemo('01, 03, 04 selesai. Hanya koneksi 02 yang masih berjalan.');
      renderDemo();
      return demoRunning;
    }, finishDemo);
    demoPlay.addEventListener('click', function () {
      if (reduced) {
        demoStarted = true;
        demoValues = demoSlowOn ? [64, 32, 64, 64] : [64, 64, 64, 64];
        sayDemo(demoSlowOn ? 'Cuplikan: 01, 03, 04 selesai; 02 masih setengah jalan.' : 'Selesai. Semua bagian sudah ditulis ke disk.');
      } else if (demoRunning) {
        demoRunning = false; demoMotion.stop(); sayDemo('Dijeda. Progres setiap bagian tetap tersimpan.');
      } else {
        if (demoDone()) demoValues = [0, 0, 0, 0];
        demoStarted = demoRunning = true;
        sayDemo('Empat bagian diunduh dan ditulis bersamaan.');
        demoMotion.wake();
      }
      renderDemo();
    });
    demoSlow.addEventListener('click', function () {
      demoSlowOn = !demoSlowOn;
      demoSlow.setAttribute('aria-pressed', String(demoSlowOn));
      demo.classList.toggle('is-slow', demoSlowOn);
      if (demoDone() || reduced) { demoValues = [0, 0, 0, 0]; demoStarted = false; }
      sayDemo(demoSlowOn ? 'Koneksi 02 diperlambat. Tiga bagian lain tidak terpengaruh.' : 'Keempat koneksi berjalan tanpa perlambatan tambahan.');
      renderDemo();
    });
    renderDemo();
  }

  /* ------------------------------------------- transfer entrance and sound */

  var study = $('#cara-kerja');
  if (study) {
    var studySound = $('#transfer-sound');
    var studyP = 0;
    var studyLive = false;
    var studyLatched = false;
    var studyEntered = false;
    var soundOn = true;
    var audioCtx = null;
    var audioMaster = null;
    var audioAir = null;
    var audioFilter = null;
    var audioReady = false;

    try {
      soundOn = window.localStorage.getItem('arus.site.sound') !== 'off';
    } catch (error) { /* local storage can be blocked */ }

    if (studySound) {
      studySound.setAttribute('aria-pressed', String(soundOn));
      studySound.addEventListener('click', function () {
        soundOn = !soundOn;
        studySound.setAttribute('aria-pressed', String(soundOn));
        try {
          window.localStorage.setItem('arus.site.sound', soundOn ? 'on' : 'off');
        } catch (error) { /* ignore */ }
        if (soundOn) ensureAudio();
        else fadeAir(0.06);
      });
    }

    // offsetTop ignores the section's own entrance transform, so the progress
    // curve cannot feed back into itself while the panel moves.
    function layoutTop(element) {
      var y = 0;
      while (element) { y += element.offsetTop; element = element.offsetParent; }
      return y;
    }

    function ensureAudio() {
      if (!soundOn || reduced) return null;
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) {
        audioCtx = new Ctx();
        audioMaster = audioCtx.createGain();
        audioMaster.gain.value = 0;
        audioMaster.connect(audioCtx.destination);
        var frames = Math.floor(audioCtx.sampleRate * 2);
        var buffer = audioCtx.createBuffer(1, frames, audioCtx.sampleRate);
        var data = buffer.getChannelData(0);
        var last = 0;
        for (var i = 0; i < frames; i++) {
          var white = Math.random() * 2 - 1;
          last = (last + 0.03 * white) / 1.03;
          data[i] = Math.max(-1, Math.min(1, last * 3.2));
        }
        audioAir = audioCtx.createBufferSource();
        audioAir.buffer = buffer;
        audioAir.loop = true;
        audioFilter = audioCtx.createBiquadFilter();
        audioFilter.type = 'bandpass';
        audioFilter.frequency.value = 420;
        audioFilter.Q.value = 0.85;
        audioAir.connect(audioFilter);
        audioFilter.connect(audioMaster);
        audioAir.start();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().then(function () {
          audioReady = audioCtx.state === 'running';
        }).catch(function () { /* waits for a real gesture */ });
      } else {
        audioReady = audioCtx.state === 'running';
      }
      return audioCtx;
    }

    function soundReady() {
      return Boolean(soundOn && !reduced && audioReady && audioCtx && audioCtx.state === 'running');
    }

    function fadeAir(tc) {
      if (!audioReady || !audioCtx || !audioMaster) return;
      audioMaster.gain.setTargetAtTime(0, audioCtx.currentTime, tc || 0.12);
    }

    // Air noise level follows scroll velocity, cutoff follows progress.
    function setAir(level, p, velocity) {
      if (!audioReady || !audioCtx || !audioMaster || !audioFilter) return;
      var now = audioCtx.currentTime;
      audioMaster.gain.setTargetAtTime(Math.max(0, Math.min(0.24, level)), now, 0.09);
      audioFilter.frequency.setTargetAtTime(320 + p * 1500 + Math.min(velocity, 3.2) * 260, now, 0.12);
    }

    function playRiser() {
      if (!soundReady()) return;
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(196, t);
      osc.frequency.exponentialRampToValueAtTime(73, t + 0.85);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.045, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    }

    function playTicks() {
      if (!soundReady()) return;
      var t = audioCtx.currentTime;
      [660, 784, 932, 1046].forEach(function (freq, index) {
        var at = t + index * 0.085;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.02, at + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(at);
        osc.stop(at + 0.12);
      });
    }

    function playLatch() {
      if (!soundReady()) return;
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(126, t);
      osc.frequency.exponentialRampToValueAtTime(54, t + 0.26);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    }

    if (!reduced) study.style.setProperty('--enter', '0');

    function targetProgress() {
      var vh = window.innerHeight || 1;
      var top = layoutTop(study) - window.scrollY;
      var start = vh * 0.98;
      var end = vh * 0.44;
      return Math.max(0, Math.min(1, (start - top) / (start - end)));
    }

    function applyStudy(p, velocity) {
      study.style.setProperty('--enter', p.toFixed(4));
      var gate = p > 0.002 && p < 0.998 ? Math.sin(Math.PI * p) : 0;
      setAir(gate * Math.min(0.24, velocity * 0.15), p, velocity);

      if (p > 0.16 && !studyEntered) {
        studyEntered = true;
        playRiser();
      } else if (p < 0.04) {
        studyEntered = false;
      }

      if (p > 0.42 && !studyLive) {
        studyLive = true;
        study.classList.add('is-live');
        playTicks();
      } else if (p < 0.18 && studyLive) {
        studyLive = false;
        study.classList.remove('is-live');
      }

      if (p > 0.96 && !studyLatched) {
        studyLatched = true;
        study.classList.add('is-latched');
        playLatch();
      } else if (p < 0.62 && studyLatched) {
        studyLatched = false;
        study.classList.remove('is-latched');
      }
    }

    function resetStudy() {
      studyP = 0;
      studyEntered = false;
      studyLive = false;
      studyLatched = false;
      study.classList.remove('is-live', 'is-latched');
      study.style.setProperty('--enter', '0');
      fadeAir(0.05);
    }

    var studyMotion = motionFor(study, function (dt) {
      var target = targetProgress();
      var k = dt ? 1 - Math.exp(-dt / 0.14) : 0;
      var previous = studyP;
      studyP += (target - studyP) * k;
      if (Math.abs(target - studyP) < 0.0006) studyP = target;
      var velocity = dt ? Math.abs(studyP - previous) / dt : 0;
      applyStudy(studyP, velocity);
      return Math.abs(target - studyP) > 0.0006;
    }, function () {
      applyStudy(1, 0);
    }, function () {
      fadeAir();
    });

    window.addEventListener('scroll', function () {
      if (!reduced && (studyP > 0 || studyLive || studyLatched) &&
          layoutTop(study) - window.scrollY >= window.innerHeight) {
        resetStudy();
      }
      studyMotion.wake();
    }, { passive: true });
    window.addEventListener('resize', function () { studyMotion.wake(); });

    function unlockAudio() { ensureAudio(); }
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (type) {
      window.addEventListener(type, unlockAudio, { passive: true });
    });

    motionQuery.addEventListener('change', function () {
      if (reduced) fadeAir(0.05);
    });
  }

  /* ---------------------------------------------------------- GitHub stats */

  function readCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var cached = JSON.parse(raw);
      if (!cached || Date.now() - cached.at > CACHE_TTL) return null;
      return cached;
    } catch (error) {
      return null;
    }
  }

  function writeCache(data) {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({
        at: Date.now(),
        downloads: data.downloads,
        stars: data.stars,
        forks: data.forks
      }));
    } catch (error) {
      /* penyimpanan lokal bisa diblokir, abaikan */
    }
  }

  var lastStats = null;
  var statsFallback = false;
  var downloadShown = null;

  var countMotion = null;
  function countUp(el, target) {
    var elapsed = 0;
    function finish() {
      el.textContent = fmt.format(target);
      if (countMotion) countMotion.destroy();
      countMotion = null;
    }
    if (reduced) { finish(); return; }
    countMotion = motionFor(el, function (dt) {
      elapsed += dt;
      var progress = Math.min(1, elapsed / 0.9);
      el.textContent = fmt.format(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress === 1) finish();
      return progress < 1;
    }, finish);
    countMotion.sync();
  }

  function renderStats() {
    if (countMotion) { countMotion.destroy(); countMotion = null; }
    if (statsFallback) {
      $$('[data-download-total]').forEach(function (el) { el.textContent = '—'; });
      $$('[data-stars], [data-forks]').forEach(function (el) { el.textContent = '-'; });
      return;
    }
    if (!lastStats) return;
    var downloads = Number(lastStats.downloads) || 0;
    $$('[data-download-total]').forEach(function (el) {
      if (downloadShown === null) countUp(el, downloads);
      else el.textContent = fmt.format(downloads);
    });
    downloadShown = downloads;
    $$('[data-stars]').forEach(function (el) { el.textContent = fmt.format(Number(lastStats.stars) || 0); });
    $$('[data-forks]').forEach(function (el) { el.textContent = fmt.format(Number(lastStats.forks) || 0); });
  }

  function applyStats(data) {
    lastStats = data;
    statsFallback = false;
    renderStats();
  }

  function showStatsFallback() {
    statsFallback = true;
    renderStats();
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

  function loadStatsFromGitHub() {
    fetchJson('https://api.github.com/repos/' + REPO + '/releases?per_page=100', 9000)
      .then(function (releases) {
        return fetchJson('https://api.github.com/repos/' + REPO, 9000)
          .then(function (repo) { return [releases, repo]; });
      })
      .then(function (payload) {
        var releases = payload[0];
        var repo = payload[1];
        var downloads = 0;
        (Array.isArray(releases) ? releases : []).forEach(function (release) {
          (release.assets || []).forEach(function (asset) {
            if (!/\.(exe|msi)$/i.test(asset.name || '')) return;
            downloads += Number(asset.download_count) || 0;
          });
        });
        var data = {
          downloads: downloads,
          stars: Number(repo.stargazers_count) || 0,
          forks: Number(repo.forks_count) || 0
        };
        applyStats(data);
        writeCache(data);
      })
      .catch(function () {
        showStatsFallback();
      });
  }

  var lastStatsFetch = 0;

  function refreshStats() {
    if (Date.now() - lastStatsFetch < STATS_REFRESH_MS / 2) return;
    lastStatsFetch = Date.now();
    fetchJson('/api/stats', 7000)
      .then(function (data) {
        if (!data || typeof data.downloads !== 'number') throw new Error('stats');
        var fresh = {
          downloads: data.downloads,
          stars: Number(data.stars) || 0,
          forks: Number(data.forks) || 0
        };
        applyStats(fresh);
        writeCache(fresh);
      })
      .catch(loadStatsFromGitHub);
  }

  function loadStats() {
    var cached = readCache();
    if (cached) applyStats(cached);
    refreshStats();
  }
  loadStats();
  window.setInterval(function () {
    if (document.visibilityState === 'visible') refreshStats();
  }, STATS_REFRESH_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshStats();
  });

  /* --------------------------------------------------------------- QRIS */

  var dialog = $('#support-dialog');
  var amountInput = $('#support-amount');
  var amountHint = $('#amount-hint');
  var qrHost = $('#support-qr');
  var qrLabel = $('#qr-amount-label');
  var preview = $('#support-qr-preview');
  var supportState = { lastValid: 25000 };
  var lastTrigger = null;

  function renderQr(amount) {
    try {
      window.ArusQris.render(qrHost, amount);
    } catch (error) {
      if (qrHost) qrHost.textContent = tr('QR tidak tersedia');
    }
  }

  function markPresets(amount) {
    $$('#support-dialog .preset').forEach(function (button) {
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

  if (preview && window.ArusQris) {
    try { window.ArusQris.render(preview, 25000); } catch (error) { preview.textContent = 'QRIS'; }
  }

  if (dialog && amountInput) {
    $$('#support-dialog .preset').forEach(function (button) {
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
        amountHint.textContent = tr('Minimal Rp 1.000.');
        amountHint.classList.add('is-error');
        markPresets(0);
      }
    });
    amountInput.addEventListener('focus', function () { amountInput.select(); });
    amountInput.addEventListener('blur', function () {
      setAmount(supportState.lastValid);
      amountInput.value = fmt.format(supportState.lastValid);
    });

    function showStep(step) {
      var value = step === 'qris' ? 'qris' : 'thanks';
      $$('[data-support-step]').forEach(function (el) {
        el.hidden = el.getAttribute('data-support-step') !== value;
      });
      dialog.setAttribute('aria-labelledby', value === 'qris' ? 'qris-title' : 'support-title');
      if (value === 'qris') setAmount(supportState.lastValid);
    }

    function focusAmount() {
      window.setTimeout(function () {
        amountInput.focus({ preventScroll: true });
        amountInput.select();
      }, 50);
    }

    function openSupport(trigger, step) {
      lastTrigger = trigger || document.activeElement;
      if (dialog.open) return;
      showStep(step);
      dialog.showModal();
      document.documentElement.classList.add('dialog-open');
      if (step === 'qris') {
        focusAmount();
      } else {
        window.setTimeout(function () {
          var next = dialog.querySelector('[data-support-next]');
          if (next) next.focus({ preventScroll: true });
        }, 50);
      }
    }

    function closeSupport() {
      if (dialog.open) dialog.close();
    }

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
        window.setTimeout(function () {
          var next = dialog.querySelector('[data-support-next]');
          if (next) next.focus({ preventScroll: true });
        }, 50);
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

    /* Popup dukungan muncul setelah tautan unduhan diklik. */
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

  /* --------------------------------------------------------- click sparks */
  var sparkCanvas = null, sparkCtx = null, sparkRaf = 0, sparkLast = 0, sparks = [];

  function sizeSparkCanvas() {
    if (!sparkCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    sparkCanvas.width = Math.round(w * dpr);
    sparkCanvas.height = Math.round(h * dpr);
    sparkCanvas.style.width = w + 'px';
    sparkCanvas.style.height = h + 'px';
    sparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function sparkFrame(now) {
    sparkRaf = 0;
    var dt = Math.min((now - (sparkLast || now)) / 1000, 0.05);
    sparkLast = now;
    var w = window.innerWidth, h = window.innerHeight;
    sparkCtx.clearRect(0, 0, w, h);
    var alive = 0;
    sparks = sparks.filter(function (spark) {
      spark.life -= dt;
      if (spark.life <= 0) return false;
      alive++;
      var t = 1 - spark.life / spark.max;
      var reach = spark.speed * (1 - Math.pow(1 - t, 2.2));
      var inner = reach * 0.45;
      var alpha = Math.pow(spark.life / spark.max, 1.5) * 0.85;
      sparkCtx.beginPath();
      sparkCtx.moveTo(spark.x + Math.cos(spark.angle) * inner, spark.y + Math.sin(spark.angle) * inner);
      sparkCtx.lineTo(spark.x + Math.cos(spark.angle) * reach, spark.y + Math.sin(spark.angle) * reach);
      sparkCtx.strokeStyle = spark.brand
        ? 'rgba(99, 182, 255, ' + alpha.toFixed(3) + ')'
        : 'rgba(232, 241, 252, ' + alpha.toFixed(3) + ')';
      sparkCtx.lineWidth = spark.width;
      sparkCtx.lineCap = 'round';
      sparkCtx.stroke();
      return true;
    });
    if (alive) {
      sparkRaf = requestAnimationFrame(sparkFrame);
    } else {
      sparkCtx.clearRect(0, 0, w, h);
      sparkLast = 0;
    }
  }
  document.addEventListener('pointerdown', function (event) {
    if (reduced) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!event.target.closest('a[href*="setup.exe"]')) return;
    if (!sparkCanvas) {
      sparkCanvas = document.createElement('canvas');
      sparkCanvas.className = 'spark-canvas';
      sparkCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(sparkCanvas);
      sparkCtx = sparkCanvas.getContext('2d');
      sizeSparkCanvas();
      window.addEventListener('resize', sizeSparkCanvas);
    }
    var count = 16;
    for (var i = 0; i < count; i++) {
      sparks.push({
        x: event.clientX,
        y: event.clientY,
        angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.24,
        speed: 74 + Math.random() * 120,
        life: 0.52,
        max: 0.52,
        width: 1 + Math.random() * 1.3,
        brand: i % 3 === 0
      });
    }
    if (!sparkRaf) {
      sparkLast = performance.now();
      sparkRaf = requestAnimationFrame(sparkFrame);
    }
  }, { passive: true });
  motionQuery.addEventListener('change', function () {
    if (!reduced || !sparkCanvas) return;
    sparks = [];
    if (sparkRaf) cancelAnimationFrame(sparkRaf);
    sparkRaf = 0;
    sparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  });

  /* -------------------------------------------------- pointer spotlight */
  if (pointerQuery.matches && !reduced) {
    $$('.page-home .feature, .page-home .case, .page-home .community-card').forEach(function (card) {
      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', (event.clientX - rect.left).toFixed(0) + 'px');
        card.style.setProperty('--my', (event.clientY - rect.top).toFixed(0) + 'px');
      }, { passive: true });
    });
  }

  document.addEventListener('arus:languagechange', function () {
    fmt = new Intl.NumberFormat(siteLang ? siteLang.locale : 'id-ID');
    renderStats();
    renderDemo();
    if (amountInput) amountInput.value = fmt.format(supportState.lastValid);
    if (dialog && dialog.open) setAmount(supportState.lastValid);
  });
})();
