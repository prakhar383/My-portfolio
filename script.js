document.documentElement.classList.add('js');

(function () {
  'use strict';

  /* ---------- Basics ---------- */

  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  // Query helpers. Passing a null context returns nothing instead of searching the whole page.
  function $(sel, ctx) {
    const c = arguments.length > 1 ? ctx : document;
    return c ? c.querySelector(sel) : null;
  }
  function $$(sel, ctx) {
    const c = arguments.length > 1 ? ctx : document;
    return c ? Array.prototype.slice.call(c.querySelectorAll(sel)) : [];
  }
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }
  function setText(el, text) {
    if (el) el.textContent = text;
  }
  function focusQuiet(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }
  function safe(fn) {
    try { fn(); } catch (err) { try { console.error(err); } catch (e) { /* no console */ } }
  }
  function readSession(key) {
    try { return window.sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function writeSession(key, value) {
    try { window.sessionStorage.setItem(key, value); } catch (e) { /* storage blocked */ }
  }
  function segOf(el) {
    const n = parseInt(el.getAttribute('data-seg'), 10);
    return isNaN(n) ? -1 : n;
  }

  // A group of timeouts that can be cancelled together.
  function makeTimers() {
    let ids = [];
    return {
      set(fn, ms) {
        const id = setTimeout(function () {
          ids = ids.filter(function (x) { return x !== id; });
          fn();
        }, ms);
        ids.push(id);
        return id;
      },
      clear() {
        ids.forEach(function (id) { clearTimeout(id); });
        ids = [];
      }
    };
  }

  // Disabling a focused button drops focus to <body>. Put it back afterwards.
  function disableBtn(btn) {
    const hadFocus = document.activeElement === btn;
    btn.disabled = true;
    return hadFocus;
  }
  function enableBtn(btn, hadFocus) {
    btn.disabled = false;
    const active = document.activeElement;
    if (hadFocus && (!active || active === document.body)) focusQuiet(btn);
  }

  /* ---------- One rAF-throttled scroll loop: all reads first, then all writes ---------- */

  const frameJobs = [];
  let ticking = false;

  function onFrame() {
    ticking = false;
    const reads = frameJobs.map(function (job) {
      try { return job.read(); } catch (e) { return null; }
    });
    frameJobs.forEach(function (job, i) {
      try { job.write(reads[i]); } catch (e) { /* keep the other jobs running */ }
    });
  }
  function requestTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onFrame);
  }

  /* ---------- 1. Fonts ready ---------- */

  function initFonts() {
    let done = false;
    function ready() {
      if (done) return;
      done = true;
      root.classList.add('ready');
    }
    setTimeout(ready, 1500);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(ready, ready);
    }
  }

  /* ---------- 2. Glow: page scroll progress as --p ---------- */

  function initGlow() {
    let last = -1;
    frameJobs.push({
      read() {
        const max = root.scrollHeight - window.innerHeight;
        const y = window.pageYOffset || root.scrollTop || 0;
        return max > 0 ? clamp(y / max, 0, 1) : 0;
      },
      write(p) {
        const v = Math.round((p || 0) * 1000) / 1000;
        if (v === last) return;
        last = v;
        root.style.setProperty('--p', String(v));
      }
    });
  }

  /* ---------- 3. Router ---------- */

  const ROUTES = {
    hire: { text: 'Going to the work. The contact form is at the end.', target: '#work', topic: 'Hiring' },
    build: { text: 'Going to what I can build for you.', target: '#services', topic: 'A project' },
    look: { text: "Starting with what I'm working on now.", target: '#s-njdp', topic: null }
  };

  function setTopic(value) {
    const select = $('#topic');
    if (!select || !value) return;
    const known = Array.prototype.some.call(select.options, function (o) { return o.value === value; });
    if (known) select.value = value;
  }

  function initRouter() {
    const buttons = $$('.router-btns button[data-route]');
    const out = $('#router-out');

    function press(btn) {
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    }

    buttons.forEach(function (btn) {
      if (!btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-route');
        const route = ROUTES[key];
        if (!route) return;
        press(btn);
        setText(out, route.text);
        if (route.topic) setTopic(route.topic);
        writeSession('route', key);
        const target = $(route.target);
        if (!target) return;
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        focusQuiet(target);
        target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
    });

    // Restore the remembered choice (pressed state and topic only, no scrolling).
    const saved = readSession('route');
    if (saved && ROUTES[saved]) {
      const btn = buttons.find(function (b) { return b.getAttribute('data-route') === saved; });
      if (btn) {
        press(btn);
        if (ROUTES[saved].topic) setTopic(ROUTES[saved].topic);
      }
    }

    // Any [data-topic] element sets the contact topic.
    document.addEventListener('click', function (e) {
      const el = e.target && e.target.closest ? e.target.closest('[data-topic]') : null;
      if (el) setTopic(el.getAttribute('data-topic'));
    });
  }

  /* ---------- 4. Skill belt pause ---------- */

  function initBelt() {
    const btn = $('.belt-pause');
    if (!btn) return;
    const belt = btn.closest('.belt') || $('.belt');
    btn.addEventListener('click', function () {
      const paused = btn.getAttribute('aria-pressed') !== 'true';
      if (belt) belt.classList.toggle('is-paused', paused);
      btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      btn.textContent = paused ? 'Play' : 'Pause';
      btn.setAttribute('aria-label', paused ? 'Play the moving skills' : 'Pause the moving skills');
    });
  }

  /* ---------- 7. Tool belt ---------- */

  function initToolbelt(steps) {
    const belt = $('#toolbelt');
    const noop = { show: function () {}, reach: function () {}, maxStep: -1 };
    if (!belt) return noop;

    const count = $('#tb-count');
    const last = $('#tb-last');
    const list = $('#tb-list');
    const toggle = $('#tb-toggle');
    const sheet = $('#tb-sheet');

    const bySeg = steps
      .map(function (s) {
        return {
          seg: segOf(s),
          tools: (s.getAttribute('data-tools') || '').split('|')
            .map(function (t) { return t.trim(); })
            .filter(Boolean)
        };
      })
      .filter(function (s) { return s.seg >= 0; })
      .sort(function (a, b) { return a.seg - b.seg; });

    const loaded = [];
    let maxSeg = -1;
    let bumpTimer = 0;

    function setOpen(open) {
      if (!sheet || !toggle) return;
      sheet.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    if (toggle && sheet) {
      toggle.addEventListener('click', function () { setOpen(sheet.hidden); });
      document.addEventListener('keydown', function (e) {
        if ((e.key === 'Escape' || e.key === 'Esc') && !sheet.hidden) {
          const inside = belt.contains(document.activeElement);
          setOpen(false);
          if (inside) toggle.focus();
        }
      });
      document.addEventListener('click', function (e) {
        if (!sheet.hidden && !belt.contains(e.target)) setOpen(false);
      });
    }

    function render(added) {
      if (count) {
        count.textContent = String(loaded.length);
        count.classList.remove('bump');
        void count.offsetWidth; // restart the bump animation
        count.classList.add('bump');
        clearTimeout(bumpTimer);
        bumpTimer = setTimeout(function () { count.classList.remove('bump'); }, 400);
      }
      setText(last, loaded.slice(-2).join(', '));
      if (list) {
        const frag = document.createDocumentFragment();
        const items = added.map(function (name) {
          const li = document.createElement('li');
          li.className = 'is-new';
          li.textContent = name;
          frag.appendChild(li);
          return li;
        });
        list.appendChild(frag);
        setTimeout(function () {
          items.forEach(function (li) { li.classList.remove('is-new'); });
        }, 1200);
      }
    }

    return {
      show(on) {
        belt.classList.toggle('is-shown', on);
        if (!on) setOpen(false);
      },
      reach(seg) {
        if (seg <= maxSeg) return;
        maxSeg = seg;
        const added = [];
        bySeg.forEach(function (s) {
          if (s.seg > seg) return;
          s.tools.forEach(function (t) {
            if (loaded.indexOf(t) === -1) {
              loaded.push(t);
              added.push(t);
            }
          });
        });
        if (added.length) render(added);
      },
      maxStep: bySeg.length ? bySeg[bySeg.length - 1].seg : -1
    };
  }

  /* ---------- 5 and 6. Strip, current step, step headings ---------- */

  const SECTION_LABELS = {
    hero: 'The work so far',
    work: 'The work so far',
    projects: 'Projects',
    services: 'Need something built?',
    contact: 'Get in touch'
  };

  function initSections() {
    const strip = $('#strip');
    const hero = $('.hero');
    const label = $('#strip-label');
    const stripLinks = $$('.strip-steps a[data-seg]');
    const traceSpans = $$('.trace .span[data-seg]');
    const steps = $$('.step');
    const tb = initToolbelt(steps);

    if (!hasIO) {
      if (strip) strip.classList.add('is-shown');
      steps.forEach(function (s) { s.classList.add('is-in'); });
      return;
    }

    // The strip shows once the opening screen has gone up under where the strip sits
    // (the top 80px don't count), so a jump to #work shows it straight away.
    if (strip) {
      if (hero) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { strip.classList.toggle('is-shown', !e.isIntersecting); });
        }, { rootMargin: '-80px 0px 0px 0px' }).observe(hero);
      } else {
        strip.classList.add('is-shown');
      }
    }

    // Step headings: once 15% is visible (or half a screen of a very tall step).
    const inObs = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        const vh = e.rootBounds ? e.rootBounds.height : window.innerHeight;
        if (e.intersectionRatio >= 0.15 || e.intersectionRect.height >= vh * 0.5) {
          e.target.classList.add('is-in');
          obs.unobserve(e.target);
        }
      });
    }, { threshold: [0, 0.05, 0.1, 0.15] });
    steps.forEach(function (s) { inObs.observe(s); });

    // Current section: whatever crosses a line 40% down the viewport.
    let current = null;

    function apply(el) {
      if (el === current) return;
      current = el;

      let kind;
      let seg = -1;
      if (el.classList.contains('step')) {
        kind = 'step';
        seg = segOf(el);
      } else if (el === hero) {
        kind = 'hero';
      } else {
        kind = el.id;
      }
      const allDone = kind === 'projects' || kind === 'services' || kind === 'contact';

      stripLinks.forEach(function (a) {
        const i = segOf(a);
        const done = allDone || (kind === 'step' && i < seg);
        const now = kind === 'step' && i === seg;
        a.classList.toggle('is-done', done);
        a.classList.toggle('is-now', now);
        if (now) a.setAttribute('aria-current', 'step');
        else a.removeAttribute('aria-current');
      });
      traceSpans.forEach(function (s) {
        s.classList.toggle('is-now', kind === 'step' && segOf(s) === seg);
      });

      if (label) {
        const title = kind === 'step' ? $('.step-title', el) : null;
        label.textContent = title
          ? title.textContent.replace(/\s+/g, ' ').trim()
          : (SECTION_LABELS[kind] || SECTION_LABELS.work);
      }

      tb.show(kind === 'step' || kind === 'projects' || kind === 'services');
      if (kind === 'step') tb.reach(seg);
      else if (allDone) tb.reach(tb.maxStep);
    }

    const lineObs = new IntersectionObserver(function (entries) {
      let hit = null;
      entries.forEach(function (e) { if (e.isIntersecting) hit = e.target; });
      if (hit) apply(hit);
    }, { rootMargin: '-40% 0px -59% 0px', threshold: 0 });

    [hero, $('#work')]
      .concat(steps, [$('#projects'), $('#services'), $('#contact')])
      .forEach(function (el) { if (el) lineObs.observe(el); });
  }

  /* ---------- 8. Dataset grid ---------- */

  function initDataGrid() {
    const el = $('#s-iiit .vis-data[data-progress]') || $('.vis-data[data-progress]');
    if (!el) return;
    const images = $('.js-images', el);
    const acc = $('.js-acc', el);

    let near = !hasIO;
    let force = true;
    let lastFilled = -1;
    let lastAcc = -1;

    if (hasIO) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { near = e.isIntersecting; });
        force = true; // one last pass when it leaves, so it settles at 0 or full
        requestTick();
      }, { rootMargin: '25% 0px 25% 0px' }).observe(el);
    }

    frameJobs.push({
      read() {
        if (!near && !force) return null;
        force = false;
        const r = el.getBoundingClientRect();
        return { top: r.top, h: r.height, vh: window.innerHeight };
      },
      write(m) {
        if (!m) return;
        const p = clamp((m.vh - m.top) / (m.vh * 0.6 + m.h * 0.5), 0, 1);
        const filled = Math.round(p * 400);
        if (filled !== lastFilled) {
          lastFilled = filled;
          el.style.setProperty('--rows', String(Math.floor(filled / 20)));
          el.style.setProperty('--cols', String(filled % 20));
          setText(images, (filled * 50).toLocaleString('en-US'));
        }
        const a = clamp((p - 0.6) / 0.4, 0, 1) * 93;
        const aKey = Math.round(a * 100) / 100;
        if (aKey !== lastAcc) {
          lastAcc = aKey;
          el.style.setProperty('--acc', String(aKey));
          setText(acc, Math.round(a) + '%');
        }
      }
    });
  }

  /* ---------- 9. CRM demo ---------- */

  function initCrm() {
    const vis = $('.vis-crm');
    if (!vis) return;
    const btn = $('.js-crm', vis);
    if (!btn) return;
    const row = $('.js-crm-row', vis);
    const note = $('.js-crm-note', vis);
    const timers = makeTimers();
    const NOTE_EMPTY = 'The table is empty until the agent saves something.';
    const NOTE_SAVED = "Saved through the agent's save tool. Ask it to find or edit the row next.";

    function send() {
      vis.classList.add('is-sent');
      timers.set(function () {
        if (row) row.classList.add('is-shown');
        setText(note, NOTE_SAVED);
        btn.textContent = 'Send it again';
      }, reduce ? 100 : 700);
    }

    btn.addEventListener('click', function () {
      timers.clear();
      if (vis.classList.contains('is-sent')) {
        vis.classList.remove('is-sent');
        if (row) row.classList.remove('is-shown');
        setText(note, NOTE_EMPTY);
        timers.set(send, 300);
      } else {
        send();
      }
    });
  }

  /* ---------- 10. Merge demo ---------- */

  const MERGE_MSGS = [
    {
      lane: 0, src: 'Gmail', text: 'Can we move the launch to March?',
      field: 'timeline', value: 'March launch',
      change: 'Changed: timeline. Everything else stays as it was.'
    },
    {
      lane: 1, src: 'Slack', text: 'Their finance head signs off now, not the CTO.',
      field: 'decider', value: 'Finance head',
      change: 'Changed: who decides. Everything else stays as it was.'
    },
    {
      lane: 2, src: 'WhatsApp', text: 'Budget approved for phase one.',
      field: 'budget', value: 'Phase one approved',
      change: 'Changed: budget. Everything else stays as it was.'
    }
  ];
  const MERGE_START = { timeline: 'Not set', decider: 'The CTO', budget: 'Waiting on approval' };

  function initMerge() {
    const vis = $('.vis-merge');
    if (!vis) return;
    const btn = $('.js-merge', vis);
    if (!btn) return;
    const feed = $('.js-feed', vis);
    const change = $('.js-change', vis);
    const lanes = $$('.lane', vis);
    const fields = $$('[data-field]', vis);
    const feedStart = feed && feed.firstElementChild ? feed.firstElementChild.cloneNode(true) : null;
    const timers = makeTimers();
    let index = 0;
    let busy = false;

    function land(m) {
      if (feed) {
        $$('li.is-new', feed).forEach(function (li) { li.classList.remove('is-new'); });
        const li = document.createElement('li');
        li.className = 'is-new';
        const span = document.createElement('span');
        span.textContent = m.src;
        li.appendChild(span);
        li.appendChild(document.createTextNode(m.text));
        feed.insertBefore(li, feed.firstChild);
        while (feed.children.length > 4) feed.removeChild(feed.lastElementChild);
      }
      fields.forEach(function (f) {
        const on = f.getAttribute('data-field') === m.field;
        f.classList.toggle('is-changed', on);
        if (on) setText($('dd', f), m.value);
      });
      setText(change, m.change);
    }

    function reset() {
      timers.clear();
      index = 0;
      busy = false;
      lanes.forEach(function (l) { l.classList.remove('is-sending'); });
      fields.forEach(function (f) {
        f.classList.remove('is-changed');
        const key = f.getAttribute('data-field');
        if (Object.prototype.hasOwnProperty.call(MERGE_START, key)) setText($('dd', f), MERGE_START[key]);
      });
      if (feed && feedStart) {
        while (feed.firstChild) feed.removeChild(feed.firstChild);
        feed.appendChild(feedStart.cloneNode(true));
      }
      setText(change, 'Nothing changed yet.');
      btn.textContent = 'Bring in a new message';
    }

    btn.addEventListener('click', function () {
      if (busy) return;
      if (index >= MERGE_MSGS.length) {
        reset();
        return;
      }
      const m = MERGE_MSGS[index];
      busy = true;
      const lane = $('.lane[data-lane="' + m.lane + '"]', vis);
      if (lane) {
        lane.classList.add('is-sending');
        timers.set(function () { lane.classList.remove('is-sending'); }, 900);
      }
      timers.set(function () {
        land(m);
        index += 1;
        busy = false;
        if (index >= MERGE_MSGS.length) btn.textContent = 'Start over';
      }, reduce ? 100 : 500);
    });
  }

  /* ---------- Shared tabs (Ava seats and dashboards) ---------- */

  function initTabs(tabs, onSelect) {
    if (!tabs.length) return null;

    function panelOf(t) {
      const id = t.getAttribute('aria-controls');
      return id ? document.getElementById(id) : null;
    }

    let current = tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; });
    if (current < 0) current = 0;

    function paint(i) {
      tabs.forEach(function (t, j) {
        const on = j === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1');
        const p = panelOf(t);
        if (p) p.hidden = !on;
      });
    }

    function select(i, focus) {
      if (i < 0 || i >= tabs.length) return;
      const changed = i !== current;
      current = i;
      paint(i);
      if (focus) focusQuiet(tabs[i]);
      if (onSelect) onSelect(i, changed);
    }

    paint(current);

    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(i, false); });
      t.addEventListener('keydown', function (e) {
        const lastI = tabs.length - 1;
        let next;
        switch (e.key) {
          case 'ArrowRight': case 'Right': next = i >= lastI ? 0 : i + 1; break;
          case 'ArrowLeft': case 'Left': next = i <= 0 ? lastI : i - 1; break;
          case 'Home': next = 0; break;
          case 'End': next = lastI; break;
          default: return;
        }
        e.preventDefault();
        select(next, true);
      });
    });

    return {
      select: select,
      index: function () { return current; },
      size: tabs.length
    };
  }

  /* ---------- 11. Ava pipeline ---------- */

  const AVA = {
    'ava-client': {
      example: 'Example question: "When is my next call?"',
      lines: [
        'Gate: the seat comes from the profile, and the client is within limits.',
        'Eyes: nothing is attached, so this step is skipped.',
        'Pick: the scoring model rates 20 data areas in one call. The calls area scores highest.',
        'Plan: code reads the top 3 areas and adds the FAQ.',
        'Read: four reads run at once, each as the client.',
        'Writer: the answer is written from the numbered findings.',
        'Reply: no request in this answer, so there is no card to confirm.',
        'After: the judge marks the answer in the background. Done.'
      ]
    },
    'ava-staff': {
      example: 'Example question: "Which jobs are overdue this week?"',
      lines: [
        'Small talk check: a real question, so the full pipeline runs.',
        'Lane: this needs tools, not the knowledge base.',
        'Pick the groups: jobs and tickets score highest.',
        'Pick the tools: one call per group, side by side.',
        'Researcher: runs the lookups inside the merged tools.',
        'Writer: drafts the answer from what came back.',
        'After: the team judge marks it. Done.'
      ]
    }
  };

  function initAva() {
    const vis = $('.vis-ava');
    if (!vis) return;
    const tabs = $$('.seat-switch [role="tab"]', vis);
    const btn = $('.js-ava', vis);
    const log = $('.ava-log', vis);
    const timers = makeTimers();
    const panels = tabs
      .map(function (t) { return document.getElementById(t.getAttribute('aria-controls') || ''); })
      .filter(Boolean);
    if (!panels.length) {
      const c = $('#ava-client');
      const s = $('#ava-staff');
      if (c) panels.push(c);
      if (s) panels.push(s);
    }

    function visiblePanel() {
      return panels.find(function (p) { return !p.hidden; }) || panels[0] || null;
    }
    function clearStages() {
      $$('li.stage', vis).forEach(function (s) { s.classList.remove('is-lit', 'is-done'); });
    }
    function resetSeat() {
      timers.clear();
      clearStages();
      const panel = visiblePanel();
      const cfg = panel ? AVA[panel.id] : null;
      if (cfg) setText(log, cfg.example);
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Send a test question';
      }
    }

    initTabs(tabs, function (i, changed) {
      if (changed) resetSeat();
    });

    if (!btn) return;
    btn.addEventListener('click', function () {
      const panel = visiblePanel();
      if (!panel) return;
      const stages = $$('li.stage', panel);
      const cfg = AVA[panel.id];
      const lines = cfg ? cfg.lines : [];
      const stepMs = reduce ? 250 : 900;

      timers.clear();
      clearStages();
      const hadFocus = disableBtn(btn);

      stages.forEach(function (stage, k) {
        timers.set(function () {
          for (let j = 0; j < k; j += 1) {
            stages[j].classList.remove('is-lit');
            stages[j].classList.add('is-done');
          }
          stage.classList.add('is-lit');
          if (lines[k]) setText(log, lines[k]);
        }, k * stepMs);
      });

      timers.set(function () {
        stages.forEach(function (s) {
          s.classList.remove('is-lit');
          s.classList.add('is-done');
        });
        btn.textContent = 'Send it again';
        enableBtn(btn, hadFocus);
      }, stages.length * stepMs);
    });
  }

  /* ---------- 12. Dashboard tabs ---------- */

  function scrollRowTo(row, tab) {
    const max = row.scrollWidth - row.clientWidth;
    if (max <= 0) return;
    const rowRect = row.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const target = row.scrollLeft + (tabRect.left - rowRect.left) - (row.clientWidth - tabRect.width) / 2;
    row.scrollLeft = clamp(Math.round(target), 0, max);
  }

  function initDash() {
    const vis = $('.vis-dash');
    if (!vis) return;
    const row = $('.dash-tabs', vis);
    const tabs = $$('.dash-tabs [role="tab"]', vis);
    const ctl = initTabs(tabs, function (i, changed) {
      if (changed && row) scrollRowTo(row, tabs[i]);
    });
    const panels = $('.dash-panels', vis);
    if (!ctl || !panels) return;

    let sx = 0;
    let sy = 0;
    let tracking = false;

    panels.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) {
        tracking = false;
        return;
      }
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    panels.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
        const next = ctl.index() + (dx < 0 ? 1 : -1);
        if (next >= 0 && next < ctl.size) ctl.select(next, false);
      }
    }, { passive: true });

    panels.addEventListener('touchcancel', function () { tracking = false; }, { passive: true });
  }

  /* ---------- 13. Factory loop ---------- */

  function initFactory() {
    const vis = $('.vis-factory');
    if (!vis) return;
    const btn = $('.js-loop', vis);
    const items = $$('.loop li', vis);
    if (!btn || !items.length) return;
    const timers = makeTimers();

    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      const stepMs = reduce ? 200 : 700;
      const holdMs = reduce ? 300 : 900;
      timers.clear();
      items.forEach(function (li) { li.classList.remove('is-lit', 'is-done'); });
      const hadFocus = disableBtn(btn);

      items.forEach(function (li, k) {
        timers.set(function () {
          for (let j = 0; j < k; j += 1) {
            items[j].classList.remove('is-lit');
            items[j].classList.add('is-done');
          }
          li.classList.add('is-lit');
        }, k * stepMs);
      });

      // Last one finishes, then everything clears after a short hold.
      timers.set(function () {
        items.forEach(function (li) {
          li.classList.remove('is-lit');
          li.classList.add('is-done');
        });
      }, items.length * stepMs);

      timers.set(function () {
        items.forEach(function (li) { li.classList.remove('is-lit', 'is-done'); });
        enableBtn(btn, hadFocus);
      }, items.length * stepMs + holdMs);
    });
  }

  /* ---------- 14. Contact form ---------- */

  function initForm() {
    const form = $('#contact-form');
    if (!form) return;
    const status = $('#form-status');
    const btn = $('#submit-btn');
    const ENDPOINT = 'https://formsubmit.co/ajax/prakhar3823@gmail.com';
    const OK_TEXT = "Sent. It's in my inbox now.";
    // Built from char codes so no dash characters appear in this file.
    const EN_DASH = String.fromCharCode(8211);
    const EM_DASH = String.fromCharCode(8212);
    let sending = false;

    function setStatus(text, cls) {
      if (!status) return;
      status.textContent = text;
      status.classList.remove('is-ok', 'is-error');
      if (cls) status.classList.add(cls);
    }

    function fail(message) {
      let m = typeof message === 'string' && message.trim() ? message.trim() : 'the connection failed';
      m = m.split(EN_DASH).join('-').split(EM_DASH).join('-').replace(/[.\s]+$/, '');
      setStatus('Not sent: ' + m + '. Try again, or email prakhar3823@gmail.com.', 'is-error');
    }

    function done() {
      sending = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Send message';
      }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) return;

      if (!form.checkValidity()) {
        setStatus('Fill in your name, a valid email and a message.', 'is-error');
        const bad = Array.prototype.find.call(form.elements, function (el) {
          return el.willValidate && el.validity && !el.validity.valid;
        });
        if (bad) bad.focus();
        return;
      }

      const honey = form.querySelector('[name="_honey"]');
      if (honey && honey.value) {
        setStatus(OK_TEXT, 'is-ok');
        return;
      }

      const data = {};
      new FormData(form).forEach(function (value, key) {
        if (key !== '_honey') data[key] = value;
      });

      sending = true;
      setStatus('', null);
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Sending...';
      }

      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (res) {
          return res.json()
            .catch(function () { return {}; })
            .then(function (json) { return { res: res, json: json || {} }; });
        })
        .then(function (r) {
          if (r.res.ok && String(r.json.success) !== 'false') {
            setStatus(OK_TEXT, 'is-ok');
            form.reset();
          } else {
            fail(r.json.message);
          }
        })
        .catch(function () { fail(null); })
        .then(done, done);
    });
  }

  /* ---------- Start ---------- */

  safe(initFonts);
  safe(initGlow);
  safe(initRouter);
  safe(initBelt);
  safe(initSections);
  safe(initDataGrid);
  safe(initCrm);
  safe(initMerge);
  safe(initAva);
  safe(initDash);
  safe(initFactory);
  safe(initForm);

  window.addEventListener('scroll', requestTick, { passive: true });
  window.addEventListener('resize', requestTick, { passive: true });
  window.addEventListener('load', requestTick);
  requestTick();
})();
