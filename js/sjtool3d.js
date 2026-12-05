/*!
 * sjtool.kr — Three.js 3D (세진무역상사) · v16
 *
 *  1) Hero showcase : two procedural ISHIHASHI cobalt taps, modelled from the
 *     catalogue pairs — 60° ground thread with a flat crest, a short 45° lead
 *     chamfer cut square so the tip ends on a flat face, brushed shank with
 *     laser marking and a square drive milled out of the shank end in
 *     heat-blued steel.
 *       · COBALT 스파이럴탭  : deep, wide 38° spiral flutes that run out into a
 *         teardrop at the neck — the crest is almost fully cut away.
 *       · JET 포인트 코발트탭: the same helix but a much shallower, narrower
 *         screw groove, so the thread stays full and solid; over the lead
 *         3–4 threads a wide, gently slanted JET chip pocket opens up, and the
 *         narrow groove above it eases out at the neck.
 *     Proportions follow the photos: thread ≈ 45% of the overall length,
 *     shank ≈ 34%, square drive ≈ 14%.
 *  2) LNJET section : interactive long-neck principle viewer — transparent
 *     workpiece with a narrow upper hole and a deep lower hole, comparing the
 *     plain long-shank tap (interference) with the thin-neck LNJET tap
 *     (passes through, taps deep, chips fall out of the bottom).
 *
 * Loaded as an ES module. Three.js is resolved through the page's import map
 * (jsDelivr) and only imported when a viewer actually approaches the viewport.
 * Every viewer keeps its static fallback (poster image / comparison GIF) when
 * WebGL or the CDN is unavailable.
 */
(function () {
  'use strict';

  var diag = (window.__sjt3d = window.__sjt3d || {
    hero: false,
    lnjet: false,
    ucod: false,
    errors: [],
    frames: { hero: 0, lnjet: 0, ucod: 0 },
    mode: null
  });
  if (!diag.errors) diag.errors = [];
  if (!diag.frames) diag.frames = { hero: 0, lnjet: 0, ucod: 0 };
  if (diag.ucod === undefined) diag.ucod = false;

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2;

  window.addEventListener('error', function (e) {
    diag.errors.push('window: ' + (e && e.message ? e.message : e));
  });

  function webglOK() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  if (!webglOK()) {
    document.documentElement.classList.add('no-webgl');
    return;
  }

  /* ------------------------------------------------------------------ *
   * shared plumbing
   * ------------------------------------------------------------------ */

  var threePromise = null;
  function loadThree() {
    if (!threePromise) threePromise = import('three');
    return threePromise;
  }

  var ticks = new Set();
  var rafId = 0;
  var lastT = 0;

  function frame(t) {
    var dt = Math.min(0.1, (t - lastT) / 1000 || 0.016);
    lastT = t;
    ticks.forEach(function (fn) {
      try {
        fn(dt, t);
      } catch (e) {
        diag.errors.push('tick: ' + (e && e.message ? e.message : e));
        ticks.delete(fn);
      }
    });
    rafId = requestAnimationFrame(frame);
  }

  function addTick(fn) {
    ticks.add(fn);
    if (!rafId) {
      lastT = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (ticks.size && !rafId) {
      lastT = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  });

  function onceVisible(el, cb, margin) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      cb();
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            io.disconnect();
            cb();
            return;
          }
        }
      },
      { rootMargin: margin || '260px 0px' }
    );
    io.observe(el);
  }

  function watchVisible(el, cb) {
    if (!el || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(
      function (entries) {
        for (var i = 0; i < entries.length; i++) cb(entries[i].isIntersecting);
      },
      { rootMargin: '80px 0px' }
    );
    io.observe(el);
  }

  var FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Pretendard",sans-serif';

  /* Studio environment drawn into a canvas — softboxes, no external HDR. */
  function studioEnv(THREE, opts) {
    var o = opts || {};
    var W = 2048;
    var H = 1024;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');

    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, o.top || '#9aa0a8');
    sky.addColorStop(0.3, o.mid || '#615c58');
    sky.addColorStop(0.6, o.low || '#2b2724');
    sky.addColorStop(1, o.bottom || '#0d0b0a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    g.globalCompositeOperation = 'lighter';

    /* soft rectangular softbox: bright in the middle, feathered edges */
    function box(x, y, w, h, color, strength) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      var cx = x + w / 2;
      var cy = y + h / 2;
      var rg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.72);
      rg.addColorStop(0, color);
      rg.addColorStop(0.6, color.replace(/,\s*([\d.]+)\)$/, ', $1)'));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = strength === undefined ? 1 : strength;
      g.fillStyle = rg;
      g.fillRect(x, y, w, h);
      g.restore();
      g.globalAlpha = 1;
    }

    /* big white key softbox, upper left */
    box(120, 40, 520, 560, 'rgba(255,255,255,0.98)', 1);
    /* cool fill on the right */
    box(1420, 80, 300, 560, 'rgba(226,238,255,0.85)', 0.9);
    /* overhead light card */
    box(680, 0, 620, 220, 'rgba(255,246,232,0.9)', 0.95);
    /* the studio wall: a bright band that wraps the horizon */
    box(0, 300, W, 260, 'rgba(240,240,244,0.30)', 0.9);
    /* warm accents kept from the page palette */
    box(240, 660, 460, 300, 'rgba(239,67,35,0.5)', 0.85);
    box(1560, 620, 360, 320, 'rgba(255,140,80,0.38)', 0.8);
    /* floor bounce */
    box(0, 900, W, 124, 'rgba(255,240,222,0.32)', 0.9);

    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function radialTexture(THREE, stops) {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (var i = 0; i < stops.length; i++) rg.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 256);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* Small readable label drawn on a canvas, used as a 3D sprite. */
  function labelSprite(THREE, text, accent) {
    var W = 512;
    var H = 128;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    var x = 8;
    var y = 30;
    var w = W - 16;
    var h = 68;
    var r = 30;
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
    g.fillStyle = 'rgba(9,6,6,0.86)';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = accent;
    g.stroke();
    g.fillStyle = '#f7e9e4';
    g.font = '700 44px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, W / 2, y + h / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    var sp = new THREE.Sprite(mat);
    sp.scale.set(18, 4.5, 1);
    sp.renderOrder = 30;
    return sp;
  }

  /* ------------------------------------------------------------------ *
   * metal textures
   * ------------------------------------------------------------------ */

  /* Long thin grind lines, used as a roughness map on shanks and drives. */
  function streakTexture(THREE, o) {
    o = o || {};
    var W = o.w || 128;
    var H = o.h || 512;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = o.base || '#9b9b9b';
    g.fillRect(0, 0, W, H);
    var n = o.lines || 220;
    for (var i = 0; i < n; i++) {
      var x = Math.random() * W;
      var w = 0.4 + Math.random() * 1.5;
      var a = 0.05 + Math.random() * 0.16;
      g.fillStyle = (Math.random() < 0.5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + a + ')';
      g.fillRect(x, 0, w, H);
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  /* Shank colour: brushed steel, or a TiN coat that fades to steel. */
  function shankMap(THREE, tint) {
    var W = 64;
    var H = 512;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    if (tint === 'titan') {
      var grd = g.createLinearGradient(0, H, 0, 0);
      grd.addColorStop(0, '#c1912a');
      grd.addColorStop(0.34, '#b8933a');
      grd.addColorStop(0.52, '#a8a89e');
      grd.addColorStop(1, '#b9c3cd');
      g.fillStyle = grd;
    } else if (tint === 'steelgold') {
      var grd2 = g.createLinearGradient(0, H, 0, 0);
      grd2.addColorStop(0, '#c9c2ac');
      grd2.addColorStop(0.18, '#dfe3e6');
      grd2.addColorStop(1, '#cfd7df');
      g.fillStyle = grd2;
    } else {
      var grd3 = g.createLinearGradient(0, H, 0, 0);
      grd3.addColorStop(0, '#8d99a5');
      grd3.addColorStop(0.45, '#b4bfc9');
      grd3.addColorStop(1, '#939fa9');
      g.fillStyle = grd3;
    }
    g.fillRect(0, 0, W, H);

    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /* Laser marking wrapped around the shank, reading along the axis. */
  function markTexture(THREE, lines, o) {
    o = o || {};
    var W = 1024;
    var H = 512;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var fs = o.font || 62;
    var gap = o.gap || 66;
    for (var i = 0; i < lines.length; i++) {
      g.save();
      g.translate(W / 2 + i * gap - gap * 0.5, H / 2);
      g.rotate(-Math.PI / 2);
      g.font = '700 ' + fs + 'px "Arial Narrow","Helvetica Neue",Arial,sans-serif';
      g.fillStyle = 'rgba(10,12,16,0.95)';
      g.fillText(lines[i], 0, 0);
      g.restore();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(2, 1);
    tex.anisotropy = 4;
    return tex;
  }

  /* ------------------------------------------------------------------ *
   * tap geometry
   * ------------------------------------------------------------------ */

  var FINISH = {
    bronze: { color: 0x8b8148, rough: 0.46, metal: 0.35, clear: 0.06, env: 1.0 },
    /* cobalt HSS-E: an olive-bronze cutting body, a touch greener and darker
       than a TiN coat, with the ground flutes reading a little brighter */
    cobalt: { color: 0x6f6b2e, rough: 0.44, metal: 0.42, clear: 0.05, env: 0.98 },
    cobaltJet: { color: 0x9b8438, rough: 0.42, metal: 0.44, clear: 0.05, env: 1.0 },
    gold: { color: 0xc2932a, rough: 0.4, metal: 0.38, clear: 0.08, env: 1.0 },
    oxide: { color: 0x3a4048, rough: 0.48, metal: 0.5, clear: 0.08, env: 0.95 },
    steel: { color: 0xa9b6c2, rough: 0.3, metal: 0.9, clear: 0.12, env: 1.15 }
  };

  var TAP_DEFAULTS = {
    threadR: 8,
    coreR: 6.88,
    pitch: 2,
    threadLen: 44,
    runoutLen: 5,
    tipLen: 6.4,
    runout: 1.6,
    flutes: 3,
    fluteHalf: 0.6,
    fluteTwist: 0.098,
    fluteDepth: 1.0,
    fluteOffset: 0.9,
    pocketLen: 0,
    pocketHalf: 1,
    pocketDepth: 1,
    pocketSlant: 0,
    pocketPhase: 0,
    shankR: 6.25,
    shankLen: 33,
    neckLen: 1.2,
    /* length over which the neck flares out into the shank; a longer value
       gives the gentle bottle-neck the long-neck taps really have */
    taperLen: 0.9,
    driveHalf: 4.5,
    driveLen: 13.5,
    driveTrans: 2.6,
    rowsPerTurn: 30,
    segA: 128,
    finish: 'bronze',
    shankTint: 'steel',
    mark: null,
    markLen: 15,
    /* long-neck taps: the neck itself flares out to the shank diameter, so the
       black body reaches full width and the bright shank starts on a sharp
       shoulder — the real LNJET has no silver funnel above the neck */
    neckFlare: false,
    spin: 0
  };

  /* Radius of the thread at phase t (0..1 of one pitch): a 60° ground form
     with a thin flat crest and a small root fillet. */
  function threadRadiusAt(t, rootR, crestR, crestHalf) {
    var h = crestR - rootR;
    var d = Math.abs(t - 0.5);
    if (d <= crestHalf) return crestR;
    /* ISO basic profile: flat crest, straight flanks, a flat root land */
    var rootHalf = crestHalf * 1.9;
    if (d >= 0.5 - rootHalf) return rootR;
    var k = (d - crestHalf) / (0.5 - rootHalf - crestHalf);
    if (k < 0) k = 0;
    if (k > 1) k = 1;
    return crestR - h * k;
  }

  /* Flute cross-section: u is the signed position across the groove, -1..1.
     A smooth scoop most of the way, but the wall on the cutting side (u < 0)
     is compressed so the land falls away in a sharp lip, like a ground flute. */
  function fluteSection(u) {
    var a = u < 0 ? u / 0.82 : u;
    var q = a < 0 ? -a : a;
    if (q >= 1) return 0;
    return Math.pow(Math.cos(q * Math.PI * 0.5), 0.72);
  }

  function threadGeometry(THREE, o) {
    var P = o.pitch;
    var rootR = o.coreR;
    var crestR = o.threadR;
    var tlen = o.threadLen;
    var rollen = o.runoutLen || 0;
    var bodyLen = tlen + rollen;
    var tipLen = Math.min(o.tipLen, tlen * 0.5);
    /* the lead chamfer runs at 45 degrees: the crest drops by the same amount
       it runs axially, in well under one thread */
    var leadLen = Math.max(0.45, P * 0.45);
    var crestHalf = 0.085;
    var flutes = o.flutes | 0;
    var rowsPerTurn = o.rowsPerTurn || 24;
    var rows = Math.max(40, Math.round((bodyLen / P) * rowsPerTurn));
    var segA = o.segA || 128;
    var runout = o.runout || 0.8;

    var pos = new Float32Array((rows + 1) * (segA + 1) * 3);
    var uv = new Float32Array((rows + 1) * (segA + 1) * 2);
    var idx = [];
    var k3 = 0;
    var k2 = 0;
    var i;
    var j;
    var tipRing = new Float32Array(segA + 1);

    for (i = 0; i <= rows; i++) {
      var y = (bodyLen * i) / rows;

      /* past the last thread the body keeps the flutes, but they narrow and
         lift out until each one ends in a point: the teardrop runout */
      var inRun = rollen > 0 && y > tlen;
      var runT = inRun ? (y - tlen) / rollen : 0;
      var runFade = inRun ? Math.pow(1 - runT, 0.85) : 1;

      /* lead: a short 45-degree chamfer grinds the crests down, and the end
         is then cut square, so the thread stops at a flat face instead of
         closing in a rounded dome */
      var taper = 1;
      if (!inRun && y < leadLen) taper = 1 - (leadLen - y) / crestR;

      /* the thread crest runs out into the body just before the neck */
      var runK = 1;
      if (!inRun) {
        var remain = tlen - y;
        if (remain < runout) runK = 0.06 + 0.94 * (remain / runout);
      }

      /* flutes are deepest through the thread and lift out across the runout */
      var depth = o.fluteDepth;
      if (inRun) depth *= runFade;
      else depth *= 0.94 + 0.16 * (1 - y / tlen);
      if (!inRun && y < tipLen) depth *= 0.5 + 0.5 * Math.min(1, y / (tipLen * 0.8));
      var half = o.fluteHalf * (inRun ? Math.pow(1 - runT, 0.6) : 1);
      /* the JET point chip pocket: over the lead threads the groove opens up and
         smooths out, its upper edge slanting round the body, before the narrow
         screw groove takes over — so the pocket reads as a shallow ramp rather
         than a slot */
      var pocket = !inRun && o.pocketLen > 0 ? o.pocketLen : 0;

      for (j = 0; j <= segA; j++) {
        var phi = (TAU * j) / segA;
        var r;

        if (inRun) {
          /* the neck eases down towards the shank as the flutes lift out */
          var ease = runT * runT * (3 - 2 * runT);
          r = rootR * (1 - 0.05 * ease);
        } else {
          var t = y / P + phi / TAU;
          t = t - Math.floor(t);
          r = threadRadiusAt(t, rootR, crestR, crestHalf);
          r = rootR + (r - rootR) * runK;
          r = r * taper;
        }

        if (flutes > 0 && half > 0.004) {
          var hf = half;
          var fluteBottom = rootR - (crestR - rootR) * depth;
          if (pocket > 0) {
            var py = y - o.pocketSlant * Math.sin(phi - o.pocketPhase);
            var pq = 1 - py / pocket;
            if (pq > 0) {
              if (pq > 1) pq = 1;
              pq = pq * pq * (3 - 2 * pq);
              hf = half * (1 + (o.pocketHalf - 1) * pq);
              fluteBottom =
                rootR - (crestR - rootR) * (depth * (1 - pq) + o.pocketDepth * pq);
            }
          }
          if (hf > 0.004) {
            for (var f = 0; f < flutes; f++) {
              var ang = o.fluteOffset + (TAU * f) / flutes + y * o.fluteTwist;
              var sd = phi - ang;
              sd -= Math.round(sd / TAU) * TAU;
              var bump = fluteSection(sd / hf);
              if (bump > 0) {
                var cut = r - (r - fluteBottom) * bump;
                if (cut < r) r = cut;
              }
            }
          }
        }

        if (r < 0.06) r = 0.06;
        if (i === 0) tipRing[j] = r;

        pos[k3++] = Math.cos(phi) * r;
        pos[k3++] = y;
        pos[k3++] = Math.sin(phi) * r;
        uv[k2++] = j / segA;
        uv[k2++] = y / bodyLen;
      }
    }

    var row = segA + 1;
    for (var a = 0; a < rows; a++) {
      for (var b = 0; b < segA; b++) {
        var p0 = a * row + b;
        var p1 = p0 + 1;
        var p2 = p0 + row;
        var p3 = p2 + 1;
        idx.push(p0, p2, p1, p1, p2, p3);
      }
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    /* the radii of the bottom ring, so the flat end face follows the same
       outline (flute openings included) and meets it edge to edge */
    geo.userData.tipRing = tipRing;
    return geo;
  }

  /* Tip face: a flat disc cut square across the lead, with only the small
     centre hole (and the recess behind it) taken out of it. */
  function tipParts(THREE, o, mat) {
    var grp = new THREE.Group();
    var darkMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e12,
      metalness: 0.4,
      roughness: 0.72,
      envMapIntensity: 0.5,
      side: THREE.DoubleSide
    });
    var ring = new Float32Array([1]);
    var radii = o.tipRing || ring;
    var segA = radii.length - 1;
    var faceR = 0;
    for (var q = 0; q <= segA; q++) if (radii[q] > faceR) faceR = radii[q];
    var holeR = Math.max(0.3, (o.threadR || 8) * 0.075);

    /* flat end face: an annulus from the centre hole out to the ring the
       thread stops on, built with its own vertices so it stays dead flat */
    var n = (segA + 1) * 2;
    var pos = new Float32Array(n * 3);
    var idx = [];
    for (var i = 0; i <= segA; i++) {
      var phi = (TAU * i) / segA;
      var ro = radii[i] || faceR;
      pos[i * 6] = Math.cos(phi) * ro;
      pos[i * 6 + 1] = 0;
      pos[i * 6 + 2] = Math.sin(phi) * ro;
      pos[i * 6 + 3] = Math.cos(phi) * holeR;
      pos[i * 6 + 4] = 0;
      pos[i * 6 + 5] = Math.sin(phi) * holeR;
    }
    for (i = 0; i < segA; i++) {
      var a0 = i * 2;
      var b0 = a0 + 1;
      var a1 = a0 + 2;
      var b1 = a0 + 3;
      idx.push(a0, a1, b1, a0, b1, b0);
    }
    var faceGeo = new THREE.BufferGeometry();
    faceGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    faceGeo.setIndex(idx);
    faceGeo.computeVertexNormals();
    faceGeo.computeBoundingSphere();
    var faceMat = mat.clone();
    faceMat.side = THREE.DoubleSide;
    var face = new THREE.Mesh(faceGeo, faceMat);
    face.name = 'tipFace';
    grp.add(face);

    var hole = new THREE.Mesh(new THREE.ConeGeometry(holeR, holeR * 3, 20, 1, true), darkMat);
    hole.position.y = holeR * 1.5;
    grp.add(hole);

    var bottom = new THREE.Mesh(new THREE.CircleGeometry(holeR, 20), darkMat);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = holeR * 3;
    grp.add(bottom);
    return grp;
  }

  /* Heat-blued steel for the milled square: bright where it grows out of the
     shank, mottled blue-black across the flats. */
  function bluedTexture(THREE) {
    var W = 256;
    var H = 512;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, H, 0, 0);
    grd.addColorStop(0, '#bcc5cf');
    grd.addColorStop(0.15, '#8b97a6');
    grd.addColorStop(0.33, '#4b5c72');
    grd.addColorStop(1, '#2b3a4d');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    for (var i = 0; i < 120; i++) {
      g.globalAlpha = 0.05 + Math.random() * 0.12;
      g.fillStyle = Math.random() < 0.5 ? '#5c6b45' : '#33496b';
      g.beginPath();
      g.ellipse(
        Math.random() * W,
        H * 0.1 + Math.random() * H * 0.9,
        12 + Math.random() * 46,
        14 + Math.random() * 70,
        Math.random() * Math.PI,
        0,
        TAU
      );
      g.fill();
    }

    for (var s = 0; s < 240; s++) {
      g.globalAlpha = 0.04 + Math.random() * 0.1;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)';
      g.fillRect(Math.random() * W, 0, 0.6 + Math.random() * 1.6, H);
    }
    g.globalAlpha = 1;

    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  /* Oxide-finished square drive: the flats are near-black like the rest of the
     black-oxide body, and only the milled end face and its chamfer come up
     bright, exactly as the real taps photograph. */
  function oxideDriveTexture(THREE) {
    var W = 64;
    var H = 256;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, H, 0, 0);
    grd.addColorStop(0, '#1b1f24');
    grd.addColorStop(0.55, '#23272d');
    grd.addColorStop(0.9, '#2b3037');
    grd.addColorStop(0.915, '#9ea8b4');
    grd.addColorStop(1, '#b9c2cc');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    for (var i = 0; i < 140; i++) {
      g.globalAlpha = 0.04 + Math.random() * 0.08;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)';
      g.fillRect(Math.random() * W, 0, 0.6 + Math.random() * 1.4, H);
    }
    g.globalAlpha = 1;

    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  /* The square drive is milled out of the end of the round shank: over a short
     sweep the full circle becomes a rounded square whose corners still sit on
     the shank diameter, then the flats run out to a chamfered end. No shoulder
     ring, no block sitting on top — the flats simply grow out of the shank. */
  function driveGeometry(THREE, o) {
    var half = o.driveHalf;
    var startR = o.driveStartR || o.shankR || half * 1.414;
    var len = o.driveLen;
    var trans = Math.min(o.driveTrans || len * 0.22, len * 0.5);
    var cham = Math.min(0.95, len * 0.1);
    var rows = 40;
    var segA = 96;
    var pos = new Float32Array((rows + 2) * (segA + 1) * 3);
    var uv = new Float32Array((rows + 2) * (segA + 1) * 2);
    var idx = [];
    var k3 = 0;
    var k2 = 0;
    var i;
    var j;

    for (i = 0; i <= rows; i++) {
      var y = (len * i) / rows;
      var t = trans > 0 ? Math.min(1, y / trans) : 1;
      var s = t * t * (3 - 2 * t);
      var h = startR + (half - startR) * s;
      var n = 2 + 4.5 * s;
      var k = 1;
      if (y > len - cham) k = 1 - 0.13 * ((y - (len - cham)) / cham);

      for (j = 0; j <= segA; j++) {
        var phi = (TAU * j) / segA;
        var cs = Math.abs(Math.cos(phi));
        var sn = Math.abs(Math.sin(phi));
        var rr = h * Math.pow(Math.pow(cs, n) + Math.pow(sn, n), -1 / n) * k;
        pos[k3++] = Math.cos(phi) * rr;
        pos[k3++] = y;
        pos[k3++] = Math.sin(phi) * rr;
        uv[k2++] = j / segA;
        uv[k2++] = y / len;
      }
    }

    var row = segA + 1;
    for (var a = 0; a < rows; a++) {
      for (var b = 0; b < segA; b++) {
        var p0 = a * row + b;
        var p1 = p0 + 1;
        var p2 = p0 + row;
        var p3 = p2 + 1;
        idx.push(p0, p2, p1, p1, p2, p3);
      }
    }

    /* flat end face */
    var centre = rows + 1;
    pos[k3++] = 0;
    pos[k3++] = len;
    pos[k3++] = 0;
    uv[k2++] = 0.5;
    uv[k2++] = 1;
    var ring = rows * row;
    for (var e = 0; e < segA; e++) {
      idx.push(centre, ring + e + 1, ring + e);
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  function buildTap(THREE, cfgIn) {
    var o = {};
    var k;
    for (k in TAP_DEFAULTS) o[k] = TAP_DEFAULTS[k];
    if (cfgIn) for (k in cfgIn) o[k] = cfgIn[k];

    var group = new THREE.Group();
    group.name = o.name || 'tap';

    var f = FINISH[o.finish] || FINISH.bronze;
    if (!o.grindMap && !o.cutMat) {
      o.grindMap = streakTexture(THREE, { w: 128, h: 256, base: '#d0d0d0', lines: 180 });
      o.grindMap.repeat.set(9, 1.5);
    }
    var cutMat =
      o.cutMat ||
      new THREE.MeshPhysicalMaterial({
        color: f.color,
        metalness: f.metal,
        roughness: f.rough,
        clearcoat: f.clear,
        clearcoatRoughness: 0.32,
        envMapIntensity: f.env,
        roughnessMap: o.grindMap || null
      });
    var darkMat =
      o.darkMat ||
      new THREE.MeshStandardMaterial({
        color: 0x14181e,
        metalness: 0.35,
        roughness: 0.62,
        envMapIntensity: 0.6
      });

    var thread = new THREE.Mesh(threadGeometry(THREE, o), cutMat);
    thread.name = 'thread';
    group.add(thread);

    o.tipRing = thread.geometry.userData.tipRing;
    var tip = tipParts(THREE, o, cutMat);
    tip.position.y = 0;
    group.add(tip);

    var y0 = o.threadLen + (o.runoutLen || 0);
    var pts = [];
    function P(r, y) {
      pts.push(new THREE.Vector2(Math.max(r, 0.001), y));
    }

    var neckR = o.neckR || o.coreR * 0.97;
    var neckLen = Math.max(1.8, o.neckLen);
    var shankTop = y0 + neckLen + o.shankLen;
    var taper = Math.max(0.4, Math.min(o.taperLen || 0.9, neckLen * 0.9));

    P(o.coreR * 0.95, y0);
    P(o.coreR * 0.95, y0 + 0.1);
    P(neckR * 1.03, y0 + 0.55);
    P(neckR, y0 + 1.0);
    P(neckR, y0 + neckLen - taper + 0.03);

    /* the long-neck body carries the flare in its own (black) metal: a short,
       gentle taper from the thin neck up to the full shank diameter */
    if (o.neckFlare) {
      var flareN = 22;
      var flareTo = o.shankR * 0.999;
      for (var fn = 1; fn <= flareN; fn++) {
        var fp = fn / flareN;
        var fe = fp * fp * (3 - 2 * fp);
        P(neckR + (flareTo - neckR) * fe, y0 + neckLen - taper + taper * fp);
      }
    }

    var neck = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), cutMat);
    neck.name = 'neck';
    group.add(neck);

    /* brushed shank, mapped so the grind lines run along the axis */
    var grain = o.grainMap || null;
    var shankMat =
      o.shankMat ||
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: shankMap(THREE, o.shankTint),
        metalness: 0.85,
        roughness: 0.28,
        clearcoat: 0.35,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.2,
        roughnessMap: grain
      });
    shankMat.map.wrapS = THREE.RepeatWrapping;

    /* the shank is a lathe too, so the same metal can open out of the neck on a
       smooth S-curve: vertical where it leaves the neck, vertical again where
       it becomes the straight shank wall, i.e. a filleted shoulder, not a step */
    var shankPts = [];
    if (o.neckFlare) {
      /* the shank is a plain cylinder that begins exactly where the black
         flare ends: full diameter straight away, no funnel */
      shankPts.push(new THREE.Vector2(o.shankR, y0 + neckLen));
    } else {
      var baseR = neckR * 1.004;
      var baseY = y0 + neckLen - taper;
      shankPts.push(new THREE.Vector2(baseR, baseY));
      var taperN = 18;
      for (var ti = 1; ti <= taperN; ti++) {
        var tp = ti / taperN;
        var ease = tp * tp * (3 - 2 * tp);
        shankPts.push(
          new THREE.Vector2(baseR + (o.shankR - baseR) * ease, baseY + taper * tp)
        );
      }
    }
    shankPts.push(new THREE.Vector2(o.shankR, shankTop - (o.shankEndChamfer || 0)));
    if (o.shankEndChamfer) {
      /* the top edge is broken so the milled square grows out of a chamfer
         instead of sitting on a bright shoulder ring */
      shankPts.push(new THREE.Vector2(o.shankEndR || o.shankR * 0.94, shankTop));
    } else {
      shankPts.push(new THREE.Vector2(o.shankR, shankTop));
    }
    var shank = new THREE.Mesh(new THREE.LatheGeometry(shankPts, 72), shankMat);
    shank.name = 'shank';
    group.add(shank);

    /* laser marking on the shank, just above the thread */
    if (o.mark && o.mark.length) {
      var mTex = markTexture(THREE, o.mark, { font: o.markFont || 62, gap: o.markGap || 66 });
      var markMat = new THREE.MeshStandardMaterial({
        map: mTex,
        transparent: true,
        alphaTest: 0.04,
        metalness: 0.25,
        roughness: 0.72,
        depthWrite: false,
        color: 0x101317,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      var mark = new THREE.Mesh(
        new THREE.CylinderGeometry(o.shankR * 1.004, o.shankR * 1.004, o.markLen, 64, 1, true),
        markMat
      );
      mark.position.y = y0 + neckLen + o.markLen / 2 + 1.2;
      mark.rotation.y = -Math.PI / 2;
      mark.renderOrder = 2;
      group.add(mark);
    }

    /* the square drive is milled straight into the end of the shank, so its
       flats grow out of the round section instead of sitting on a shoulder */
    var driveMat =
      o.driveMat ||
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: bluedTexture(THREE),
        metalness: 0.92,
        roughness: 0.4,
        clearcoat: 0.22,
        clearcoatRoughness: 0.34,
        envMapIntensity: 1.15,
        roughnessMap: o.driveGrain || null
      });

    var drive = new THREE.Mesh(
      driveGeometry(THREE, {
        driveHalf: o.driveHalf,
        driveLen: o.driveLen,
        driveTrans: o.driveTrans,
        driveStartR: o.driveStartR || o.shankR * (o.shankEndChamfer ? 0.94 : 1)
      }),      driveMat
    );
    drive.name = 'drive';
    drive.position.y = shankTop - 0.3;
    group.add(drive);

    var total = shankTop + o.driveLen - 0.3;

    return {
      group: group,
      threadLen: o.threadLen,
      shankTop: shankTop,
      total: total,
      shankStart: y0 + o.neckLen,
      radius: Math.max(o.threadR, o.shankR, o.driveHalf * 1.42)
    };
  }

  /* ------------------------------------------------------------------ *
   * 1) hero showcase
   * ------------------------------------------------------------------ */

  function createHero(THREE, host) {
    var canvas = host.querySelector('canvas');
    var renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    scene.environment = studioEnv(THREE);
    if ('environmentIntensity' in scene) scene.environmentIntensity = 1.0;

    var camera = new THREE.PerspectiveCamera(24, 1, 0.5, 4000);

    var key = new THREE.DirectionalLight(0xfff6ee, 1.9);
    key.position.set(-80, 140, 120);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xff5f34, 0.9);
    rim.position.set(-150, -30, -80);
    scene.add(rim);

    var fill = new THREE.DirectionalLight(0xffd7a8, 0.5);
    fill.position.set(120, 30, 100);
    scene.add(fill);

    var coolRim = new THREE.DirectionalLight(0xa9cbff, 0.85);
    coolRim.position.set(140, 60, -110);
    scene.add(coolRim);

    var front = new THREE.DirectionalLight(0xffffff, 0.6);
    front.position.set(10, 20, 160);
    scene.add(front);

    scene.add(new THREE.AmbientLight(0xffffff, 0.24));
    scene.add(new THREE.HemisphereLight(0xbfd4ee, 0x241010, 0.6));

    /* warm glow behind the taps */
    var glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialTexture(THREE, [
          [0, 'rgba(255,104,58,0.42)'],
          [0.55, 'rgba(168,40,20,0.13)'],
          [1, 'rgba(0,0,0,0)']
        ]),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glow.scale.set(360, 360, 1);
    glow.position.set(10, 0, -220);
    scene.add(glow);

    /* shared textures */
    var grain = streakTexture(THREE, { base: '#8f8f8f', lines: 240 });
    grain.repeat.set(3, 1);
    var driveGrain = streakTexture(THREE, { w: 64, h: 256, base: '#b4b4b4', lines: 120 });
    driveGrain.repeat.set(2, 3);
    var grind = streakTexture(THREE, { w: 128, h: 256, base: '#cfcfcf', lines: 200 });
    grind.repeat.set(9, 1.5);

    var model = new THREE.Group();
    scene.add(model);

    var pivot = new THREE.Group();
    model.add(pivot);

    var main = buildTap(THREE, {
      name: 'cobalt-spiral',
      threadR: 8,
      coreR: 6.88,
      pitch: 2,
      threadLen: 44,
      runoutLen: 5,
      tipLen: 6.4,
      runout: 1.6,
      flutes: 3,
      fluteHalf: 0.64,
      fluteTwist: 0.098,
      fluteDepth: 1.0,
      fluteOffset: 5.03,
      shankR: 6.25,
      shankLen: 31,
      neckLen: 2.0,
      driveHalf: 4.5,
      driveLen: 14,
      driveTrans: 3.6,
      rowsPerTurn: 24,
      segA: 112,
      finish: 'cobalt',
      shankTint: 'steel',
      mark: ['M16×2  H2', 'IS  HSCO  ZIA'],
      markLen: 16,
      markFont: 60,
      grainMap: grain,
      driveGrain: driveGrain,
      grindMap: grind
    });
    main.group.position.set(-9, -main.total / 2 + 2, 0);
    main.group.rotation.z = 0.13;
    /* turn each tap so its flute faces the camera on first sight */
    main.group.rotation.y = 0.5;
    pivot.add(main.group);

    var side = buildTap(THREE, {
      name: 'jet-cobalt',
      threadR: 6,
      coreR: 5.05,
      pitch: 1.75,
      threadLen: 30,
      runoutLen: 4.5,
      tipLen: 4.6,
      runout: 1.1,
      flutes: 3,
      /* JET point cobalt: a narrow, shallow screw groove that leaves the
         thread almost full (its floor only just reaches the thread root, well
         above the end of the spiral flute), opened out over the lead into a
         chip pocket */
      fluteHalf: 0.42,
      fluteTwist: 0.09,
      fluteDepth: 0.15,
      fluteOffset: 0.25,
      pocketLen: 5.6,
      pocketHalf: 1.85,
      pocketDepth: 1.05,
      pocketSlant: 0.6,
      shankR: 5,
      shankLen: 20,
      neckLen: 2.0,
      driveHalf: 3.55,
      driveLen: 9.6,
      driveTrans: 2.6,
      rowsPerTurn: 24,
      segA: 100,
      finish: 'cobaltJet',
      shankTint: 'steel',
      mark: ['M12×1.75  H4', 'IS  HSCO  Z'],
      markLen: 12,
      markFont: 58,
      grainMap: grain,
      driveGrain: driveGrain,
      grindMap: grind
    });
    side.group.position.set(19, -side.total / 2 + 2, 26);
    side.group.rotation.set(0.04, -0.2, -0.26);
    pivot.add(side.group);

    /* centre the group so it turns in place */
    var box = new THREE.Box3().setFromObject(pivot);
    var centre = box.getCenter(new THREE.Vector3());
    pivot.position.sub(centre);

    /* Overlay chips: each tap carries its own small label, projected from a
       point just under its tip every frame, so when the pair turns the names
       travel with their tap instead of sitting at a fixed spot. */
    var tagWrap = host.querySelector('.sc-tags');
    var tags = [];
    if (tagWrap) {
      var tagAnchors = { spiral: [main.group, 1.4], jet: [side.group, 1.3] };
      var tagList = tagWrap.querySelectorAll('[data-tag]');
      for (var tg = 0; tg < tagList.length; tg++) {
        var key = tagList[tg].getAttribute('data-tag');
        var pair = tagAnchors[key];
        if (!pair) continue;
        tags.push({
          el: tagList[tg],
          grp: pair[0],
          anchor: new THREE.Vector3(0, pair[1], 0),
          w: 0,
          h: 0,
          x: 0,
          y: 0,
          live: false
        });
      }
    }
    var tagV = new THREE.Vector3();

    function placeTags() {
      if (!tags.length) return;
      var w = host.clientWidth;
      var h = host.clientHeight;
      if (!w || !h) return;
      var i;
      var t;
      for (i = 0; i < tags.length; i++) {
        t = tags[i];
        if (!t.w) {
          t.w = t.el.offsetWidth || 96;
          t.h = t.el.offsetHeight || 18;
        }
        tagV.copy(t.anchor);
        t.grp.localToWorld(tagV);
        tagV.project(camera);
        t.tx = (tagV.x * 0.5 + 0.5) * w;
        /* a little below the tip, clear of the thread */
        t.ty = (-tagV.y * 0.5 + 0.5) * h + t.h / 2 + 7;
      }
      /* if the two chips would touch, ease them apart sideways */
      if (tags.length > 1) {
        var a = tags[0];
        var b = tags[1];
        var need = (a.w + b.w) / 2 + 6;
        var gap = b.tx - a.tx;
        if (Math.abs(gap) < need && Math.abs(b.ty - a.ty) < 20) {
          var push = (need - Math.abs(gap)) / 2 + 0.5;
          var dir = gap < 0 ? -1 : 1;
          a.tx -= dir * push;
          b.tx += dir * push;
        }
      }
      for (i = 0; i < tags.length; i++) {
        t = tags[i];
        var lo = t.w / 2 + 5;
        var hi = w - t.w / 2 - 5;
        var cx = hi > lo ? Math.min(Math.max(t.tx, lo), hi) : w / 2;
        var cy = Math.min(Math.max(t.ty, t.h / 2 + 5), h - t.h / 2 - 5);
        if (!t.live) {
          t.x = cx;
          t.y = cy;
          t.live = true;
          t.el.classList.add('is-on');
        } else {
          t.x += (cx - t.x) * 0.45;
          t.y += (cy - t.y) * 0.45;
        }
        t.el.style.transform =
          'translate3d(' + t.x.toFixed(1) + 'px,' + t.y.toFixed(1) + 'px,0) translate(-50%,-50%)';
      }
    }

    /* metal dust / cutting particles */
    var COUNT = 150;
    var pPos = new Float32Array(COUNT * 3);
    var pSeed = new Float32Array(COUNT);
    for (var i = 0; i < COUNT; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 190;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 230;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 150;
      pSeed[i] = Math.random() * TAU;
    }
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    var pMat = new THREE.PointsMaterial({
      color: 0xffc0a4,
      size: 1.3,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    /* camera framing: whole tap, tip to square drive, with breathing room */
    var framed = { sizeY: 1, radiusXZ: 1, centre: null };

    function measure() {
      var b = new THREE.Box3().setFromObject(pivot);
      var size = b.getSize(new THREE.Vector3());
      var c = b.getCenter(new THREE.Vector3());
      framed.sizeY = size.y;
      /* the pivot spins about Y, so what must fit horizontally is the largest
         distance of any bounding-box corner from that axis */
      var rx = Math.max(Math.abs(b.max.x), Math.abs(b.min.x));
      var rz = Math.max(Math.abs(b.max.z), Math.abs(b.min.z));
      framed.radiusXZ = Math.hypot(rx, rz);
      framed.centre = c;
      diag.heroBox = {
        size: [Math.round(size.x), Math.round(size.y), Math.round(size.z)],
        centre: [Math.round(c.x), Math.round(c.y), Math.round(c.z)]
      };
    }

    function fit() {
      if (!framed.centre) measure();
      var vFov = (camera.fov * Math.PI) / 180;
      var hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      var distV = (framed.sizeY / 2) / Math.tan(vFov / 2);
      var distH = framed.radiusXZ / Math.tan(hFov / 2);
      var dist = Math.max(distV, distH) * 1.22;
      camera.position.set(0, framed.centre.y + framed.sizeY * 0.015, dist);
      camera.lookAt(0, framed.centre.y, 0);
      camera.near = Math.max(1, dist * 0.08);
      camera.far = dist * 4;
      camera.updateProjectionMatrix();
      diag.heroCam = {
        dist: Math.round(dist),
        aspect: +camera.aspect.toFixed(2),
        size: [Math.round(framed.sizeY), Math.round(framed.radiusXZ)]
      };
    }

    function resize() {
      var w = host.clientWidth;
      var h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fit();
    }

    /* pointer: parallax + drag spin */
    var spin = 0.16;
    var swayBase = spin;
    var swayT = 0;
    var vel = 0;
    var dragging = false;
    var lastX = 0;
    var px = 0;
    var py = 0;
    var tiltX = 0;
    var tiltY = 0;
    var hinted = false;

    function hintOff() {
      var hint = document.getElementById('heroHint');
      if (hinted || !hint) return;
      hinted = true;
      hint.classList.add('is-off');
    }

    host.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      try {
        host.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
      hintOff();
    });

    host.addEventListener('pointermove', function (e) {
      var r = host.getBoundingClientRect();
      px = ((e.clientX - r.left) / r.width) * 2 - 1;
      py = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (dragging) {
        vel += (e.clientX - lastX) * 0.0024;
        lastX = e.clientX;
        hintOff();
      }
    });

    function endDrag() {
      dragging = false;
    }
    host.addEventListener('pointerup', endDrag);
    host.addEventListener('pointercancel', endDrag);
    host.addEventListener('pointerleave', function () {
      px = 0;
      py = 0;
    });

    var active = false;

    addTick(function (dt) {
      if (!active) return;
      var now = performance.now();

      if (!dragging) {
        vel *= 0.94;
        if (vel > 0.0008 || vel < -0.0008) {
          /* the throw of a drag carries on, and the sway re-centres on where
             it comes to rest */
          spin += vel;
          swayBase += vel;
          swayT = 0;
        } else if (!REDUCED) {
          /* idle: a slow sway around the presented pose, so both flutes stay
             facing the viewer instead of turning out of sight */
          swayT += dt;
          var swayTo = swayBase + Math.sin(swayT * 0.35) * 0.16;
          spin += (swayTo - spin) * Math.min(1, dt * 2.5);
        }
      }

      var targetTiltX = -0.05 - py * 0.1;
      var targetTiltY = px * 0.24;
      tiltX += (targetTiltX - tiltX) * Math.min(1, dt * 4);
      tiltY += (targetTiltY - tiltY) * Math.min(1, dt * 4);

      pivot.rotation.y = spin + tiltY;
      pivot.rotation.x = tiltX;

      if (!REDUCED) {
        var arr = pGeo.attributes.position.array;
        for (var i2 = 0; i2 < COUNT; i2++) {
          arr[i2 * 3 + 1] += dt * (1.1 + (i2 % 5) * 0.45);
          arr[i2 * 3] += Math.sin(now * 0.0004 + pSeed[i2]) * dt * 2.0;
          if (arr[i2 * 3 + 1] > 118) arr[i2 * 3 + 1] = -118;
        }
        pGeo.attributes.position.needsUpdate = true;
      }

      renderer.render(scene, camera);
      placeTags();
      diag.frames.hero++;
    });

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener('resize', resize);
    }

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      active = false;
      diag.errors.push('hero: context lost');
    });

    resize();
    measure();
    fit();

    /* the showcase only renders while it is on screen */
    watchVisible(host, function (v) {
      active = !!v;
      if (v) resize();
    });

    diag.heroRefs = { pivot: pivot, main: main.group, side: side.group, camera: camera, renderer: renderer };

    diag.heroBuild = {
      main: { total: Math.round(main.total), thread: main.threadLen },
      side: { total: Math.round(side.total), thread: side.threadLen },
      verts: (main.group.children[0].geometry.attributes.position.count || 0) +
        (side.group.children[0].geometry.attributes.position.count || 0)
    };

    return {
      setActive: function (v) {
        active = !!v;
        if (v) resize();
      },
      resize: resize
    };
  }

  /* ------------------------------------------------------------------ *
   * 2) LNJET principle viewer
   * ------------------------------------------------------------------ */

  function createLnjet(THREE, OrbitControls, host) {
    var canvas = host.querySelector('canvas');
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    var scene = new THREE.Scene();
    scene.environment = studioEnv(THREE);
    if ('environmentIntensity' in scene) scene.environmentIntensity = 1.2;

    var camera = new THREE.PerspectiveCamera(32, 1, 1, 6000);
    var controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.autoRotate = !REDUCED;
    controls.autoRotateSpeed = 0.5;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = 2.25;
    canvas.style.touchAction = 'pan-y';

    var key = new THREE.DirectionalLight(0xfff3e8, 2.0);
    key.position.set(-70, 110, 90);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xff5a2f, 1.1);
    rim.position.set(100, 50, -90);
    scene.add(rim);

    var cool = new THREE.DirectionalLight(0x9fd4ff, 1.2);
    cool.position.set(-40, -60, 110);
    scene.add(cool);

    var sideLight = new THREE.DirectionalLight(0xdfeaff, 0.8);
    sideLight.position.set(120, 10, 30);
    scene.add(sideLight);

    /* work light on the tapping zone so the dark oxide part reads */
    var workLight = new THREE.PointLight(0xfff0d8, 900, 160, 2);
    workLight.position.set(14, -22, 34);
    scene.add(workLight);

    scene.add(new THREE.AmbientLight(0xffffff, 0.16));
    scene.add(new THREE.HemisphereLight(0xa8c6e8, 0x1a0c0b, 0.5));

    /* materials */
    var plateMat = new THREE.MeshPhysicalMaterial({
      color: 0x9dc4dd,
      metalness: 0.22,
      roughness: 0.24,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.FrontSide,
      envMapIntensity: 1.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.25
    });
    var edgeMat = new THREE.LineBasicMaterial({ color: 0xbcd4e8, transparent: true, opacity: 0.34 });
    var blackOxide = new THREE.MeshPhysicalMaterial({
      color: 0x3a4048,
      metalness: 0.94,
      roughness: 0.36,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.35
    });
    var blackOxideB = new THREE.MeshPhysicalMaterial({
      color: 0x363b42,
      metalness: 0.94,
      roughness: 0.4,
      clearcoat: 0.3,
      clearcoatRoughness: 0.32,
      envMapIntensity: 1.3
    });
    var chipMat = new THREE.MeshStandardMaterial({
      color: 0xb8c3ce,
      metalness: 0.94,
      roughness: 0.34,
      emissive: 0x1a2028,
      emissiveIntensity: 1,
      envMapIntensity: 1.6
    });
    var grain = streakTexture(THREE, { base: '#8d8d8d', lines: 220 });
    grain.repeat.set(3, 1);
    var drillGrain = streakTexture(THREE, { w: 64, h: 256, base: '#b0b0b0', lines: 100 });
    /* the square end of these taps is black oxide with a bright milled face */
    var oxideDrive = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: oxideDriveTexture(THREE),
      metalness: 0.86,
      roughness: 0.52,
      envMapIntensity: 0.95,
      roughnessMap: drillGrain
    });

    var GREEN = 0x35d17a;
    var RED = 0xff3b24;

    function plateGeo(w, d, t, holeR) {
      var hw = w / 2;
      var hd = d / 2;
      var rad = 2.4;
      var shape = new THREE.Shape();
      shape.moveTo(-hw + rad, -hd);
      shape.lineTo(hw - rad, -hd);
      shape.quadraticCurveTo(hw, -hd, hw, -hd + rad);
      shape.lineTo(hw, hd - rad);
      shape.quadraticCurveTo(hw, hd, hw - rad, hd);
      shape.lineTo(-hw + rad, hd);
      shape.quadraticCurveTo(-hw, hd, -hw, hd - rad);
      shape.lineTo(-hw, -hd + rad);
      shape.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);

      var hole = new THREE.Path();
      hole.absarc(0, 0, holeR, 0, TAU, true);
      shape.holes.push(hole);

      var geo = new THREE.ExtrudeGeometry(shape, {
        depth: t,
        bevelEnabled: true,
        bevelSize: 0.35,
        bevelThickness: 0.35,
        bevelSegments: 1,
        curveSegments: 64,
        steps: 1
      });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, -t / 2, 0);
      return geo;
    }

    function plateMesh(w, d, t, holeR, rimColor) {
      var grp = new THREE.Group();
      var geo = plateGeo(w, d, t, holeR);

      var mesh = new THREE.Mesh(geo, plateMat);
      mesh.renderOrder = 3;
      grp.add(mesh);

      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), edgeMat);
      edges.renderOrder = 4;
      grp.add(edges);

      var rimMat = new THREE.MeshBasicMaterial({
        color: rimColor === undefined ? GREEN : rimColor,
        transparent: true,
        opacity: 0.9
      });
      var rimGeo = new THREE.TorusGeometry(holeR + 0.12, 0.2, 6, 72);
      var rimTop = new THREE.Mesh(rimGeo, rimMat);
      rimTop.rotation.x = -Math.PI / 2;
      rimTop.position.y = t / 2 + 0.1;
      rimTop.renderOrder = 5;
      grp.add(rimTop);

      var rimBot = new THREE.Mesh(rimGeo, rimMat);
      rimBot.rotation.x = -Math.PI / 2;
      rimBot.position.y = -t / 2 - 0.1;
      rimBot.renderOrder = 5;
      grp.add(rimBot);

      return { grp: grp, mesh: mesh, rimTop: rimTop, rimMat: rimMat };
    }

    /* workpiece: two 58 x 44 mm plates with a gap between them */
    var PLATE_W = 58;
    var PLATE_D = 44;
    var UPPER_T = 5;
    var LOWER_T = 10;
    var GAP = 18;
    var UPPER_HOLE = 3.63; /* Ø7.26 — clears the thread (Ø7.10) by a hair, not the shank (Ø7.44) */
    var LOWER_HOLE = 3.45; /* Ø6.9 — the thread bites into it */

    var UPPER_TOP = 0;
    var LOWER_TOP = -(UPPER_T + GAP);
    var LOWER_BOTTOM = LOWER_TOP - LOWER_T;

    /* Both taps are modelled straight off the pair in the workshop photo: same
       overall length, same M6 thread, and a slim shank whose diameter is only
       a hair over the thread's (Ø7.44 against Ø7.10) so the square drive is
       milled out of the shank end instead of perched on it. */
    var THREAD_R = 3.55; /* Ø7.10 thread */
    var SHANK_R = 3.72; /* Ø7.44 shank — 'nearly the same' as the thread */
    var DRIVE_LEN = 6.4;
    /* tap configurations (mm) */
    var LN_CFG = {
      threadR: THREAD_R,
      coreR: 3.05,
      pitch: 1.1,
      threadLen: 17.5,
      runoutLen: 1.8,
      tipLen: 3,
      runout: 1,
      flutes: 3,
      fluteHalf: 0.55,
      fluteTwist: 0.22,
      fluteDepth: 1.0,
      shankR: SHANK_R,
      shankLen: 12.0,
      shankEndChamfer: 0.6,
      /* chamfer and drive base share the square's corner radius (4.9 across
         flats), so the milled square grows out of the shank end cleanly */
      shankEndR: 3.31,
      driveStartR: 3.31,
      /* the long neck: thin black oxide, and the black body itself carries the
         short flare out to the shank so no silver funnel appears */
      neckR: 2.45,
      neckLen: 36,
      taperLen: 3.0,
      neckFlare: true,
      driveHalf: 2.6,
      driveLen: DRIVE_LEN,
      driveTrans: 2.0,
      rowsPerTurn: 20,
      segA: 92,
      finish: 'oxide',
      shankTint: 'steel',
      mark: ['LNJET', 'M6  IS'],
      markLen: 6,
      markFont: 52,
      cutMat: blackOxide,
      grainMap: grain,
      driveMat: oxideDrive
    };
    var LONG_CFG = {
      threadR: THREAD_R,
      coreR: 3.05,
      pitch: 1.1,
      threadLen: 17.5,
      runoutLen: 1.8,
      tipLen: 3,
      runout: 1,
      flutes: 3,
      fluteHalf: 0.55,
      fluteTwist: 0.22,
      fluteDepth: 1.0,
      shankR: SHANK_R,
      /* one straight shank from the square drive down to just above the thread
         — no step, no neck, exactly as the plain long-shank tap looks */
      shankLen: 46.2,
      shankEndChamfer: 0.6,
      shankEndR: 3.31,
      driveStartR: 3.31,
      neckR: 3.02,
      neckLen: 1.8,
      taperLen: 1.1,
      driveHalf: 2.6,
      driveLen: DRIVE_LEN,
      driveTrans: 1.9,
      rowsPerTurn: 20,
      segA: 92,
      finish: 'oxide',
      shankTint: 'steel',
      mark: ['LONG', 'M6  IS'],
      markLen: 6,
      markFont: 52,
      cutMat: blackOxideB,
      grainMap: grain,
      driveMat: oxideDrive
    };

    /* the thick shank jams in the narrow top hole after the thread has gone
       through; the thin LNJET neck keeps going to the bottom plate and taps
       there, with the tip just clear of it so the chips fall out */
    var INSERT = 0.2;
    function bodyTop(c) {
      return c.threadLen + (c.runoutLen || 0) + Math.max(1.8, c.neckLen || 0);
    }
    var TIMING = {
      lnjet: { start: 26, end: LOWER_BOTTOM - 1.6, dur: 3.2 },
      long: { start: 26, end: -bodyTop(LONG_CFG) - INSERT, dur: 2.6 }
    };

    /* a swarf curl: a helix that closes in as it twists, like the chip a
       spiral-flute tap pushes out of the bottom of the hole */
    function chipCurlGeometry() {
      var pts = [];
      var N = 44;
      for (var i = 0; i <= N; i++) {
        var t = i / N;
        var a = t * TAU * 2.35;
        var rad = 0.92 * (1 - 0.5 * t);
        pts.push(new THREE.Vector3(Math.cos(a) * rad, (t - 0.5) * 1.7, Math.sin(a) * rad));
      }
      var curve = new THREE.CatmullRomCurve3(pts);
      var geo = new THREE.TubeGeometry(curve, 56, 0.21, 5, false);
      geo.scale(1.55, 1.55, 1.55);
      return geo;
    }

    function makeChips(n) {
      var geo = chipCurlGeometry();
      var mesh = new THREE.InstancedMesh(geo, chipMat, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.renderOrder = 6;
      mesh.frustumCulled = false;
      var items = [];
      for (var i = 0; i < n; i++) {
        items.push({
          p: new THREE.Vector3(),
          v: new THREE.Vector3(),
          r: new THREE.Euler(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
          spin: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
          seed: Math.random() * TAU,
          life: 0,
          active: false
        });
      }
      var hidden = new THREE.Object3D();
      hidden.position.set(0, LOWER_BOTTOM - 0.5, 0);
      hidden.scale.setScalar(0.0001);
      hidden.updateMatrix();
      for (var h = 0; h < n; h++) mesh.setMatrixAt(h, hidden.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = false;
      return { mesh: mesh, items: items, dummy: new THREE.Object3D(), n: n };
    }

    var labelScale = Math.min(1, Math.max(0.7, (host.clientWidth || 520) / 640));

    function makeAssembly(kind) {
      var group = new THREE.Group();
      var upper = plateMesh(PLATE_W, PLATE_D, UPPER_T, UPPER_HOLE, 0x5ec8ff);
      upper.grp.position.y = UPPER_TOP - UPPER_T / 2;
      group.add(upper.grp);

      var lower = plateMesh(PLATE_W, PLATE_D, LOWER_T, LOWER_HOLE, 0x3ddc86);
      lower.grp.position.y = LOWER_TOP - LOWER_T / 2;
      group.add(lower.grp);

      var cfg = Object.assign({}, kind === 'lnjet' ? LN_CFG : LONG_CFG, { driveGrain: drillGrain });
      var tap = buildTap(THREE, cfg);
      tap.group.position.y = TIMING[kind].start;
      group.add(tap.group);

      var chips = makeChips(40);
      group.add(chips.mesh);

      var labels = new THREE.Group();
      var labUpper = labelSprite(THREE, '상부 홀 (좁음)', '#5ec8ff');
      labUpper.scale.multiplyScalar(labelScale);
      labUpper.position.set(-33 * labelScale, UPPER_TOP - UPPER_T / 2, 0);
      labels.add(labUpper);
      var labLower = labelSprite(THREE, '하부 홀 (깊음)', '#3ddc86');
      labLower.scale.multiplyScalar(labelScale);
      labLower.position.set(-33 * labelScale, LOWER_TOP - LOWER_T / 2, 0);
      labels.add(labLower);
      var warn = labelSprite(THREE, '상부 홀에서 샹크 걸림 ✕', '#ff4a2c');
      warn.scale.multiplyScalar(labelScale);
      warn.position.set(16 * labelScale, 8, 0);
      warn.visible = false;
      labels.add(warn);
      group.add(labels);

      return {
        kind: kind,
        group: group,
        tap: tap,
        upper: upper,
        lower: lower,
        chips: chips,
        labels: labels,
        warn: warn,
        state: { phase: 'idle', t: 0, done: false }
      };
    }

    var lnjet = makeAssembly('lnjet');
    var longTap = makeAssembly('long');
    scene.add(lnjet.group);
    scene.add(longTap.group);

    diag.lnjetBuild = {
      lnjet: {
        total: +lnjet.tap.total.toFixed(2),
        thread: LN_CFG.threadLen,
        neck: LN_CFG.neckLen,
        shank: LN_CFG.shankLen,
        dia: [+(LN_CFG.threadR * 2).toFixed(2), +(LN_CFG.shankR * 2).toFixed(2), +(LN_CFG.neckR * 2).toFixed(2)]
      },
      long: {
        total: +longTap.tap.total.toFixed(2),
        thread: LONG_CFG.threadLen,
        neck: LONG_CFG.neckLen,
        shank: LONG_CFG.shankLen,
        dia: [+(LONG_CFG.threadR * 2).toFixed(2), +(LONG_CFG.shankR * 2).toFixed(2), +(LONG_CFG.neckR * 2).toFixed(2)]
      },
      upperHole: UPPER_HOLE * 2,
      lowerHole: LOWER_HOLE * 2
    };

    /* status + toolbar */
    var statusEl = document.getElementById('lnjStatus');
    var statusSpan = statusEl ? statusEl.querySelector('span') : null;
    function setStatus(text, tone) {
      if (!statusEl) return;
      statusEl.className = 'lnj-status' + (tone ? ' ' + tone : '');
      if (statusSpan) statusSpan.textContent = text;
    }

    function setStatusIfSingle(text, tone) {
      if (mode === 'compare') return;
      setStatus(text, tone);
    }

    /* only one comparison layout is offered now: the two assemblies side by side */
    var mode = 'compare';
    var COMPARE_STATUS = '좌 · 이시하시 LNJET 통과 / 우 · 일반 롱생크 간섭';
    var userMoved = false;
    var playing = true;

    function easeInOut(p) {
      return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    }

    function fit() {
      var box = new THREE.Box3();
      var any = false;
      [lnjet, longTap].forEach(function (a) {
        if (!a.group.visible) return;
        var keepY = a.tap.group.position.y;
        a.tap.group.position.y = TIMING[a.kind].end;
        a.group.updateMatrixWorld(true);
        box.expandByObject(a.upper.grp);
        box.expandByObject(a.lower.grp);
        box.expandByObject(a.tap.group);
        a.tap.group.position.y = keepY;
        a.group.updateMatrixWorld(true);
        any = true;
      });
      if (!any) return;
      var size = box.getSize(new THREE.Vector3());
      var centre = box.getCenter(new THREE.Vector3());
      var vFov = (camera.fov * Math.PI) / 180;
      var hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      var diagXZ = Math.hypot(size.x, size.z);

      /* side-by-side is framed head-on so both assemblies keep the same scale;
         the single view is a little three-quarter */
      var dir =
        mode === 'compare'
          ? new THREE.Vector3(0.02, 0.2, 1).normalize()
          : new THREE.Vector3(0.42, 0.24, 1).normalize();

      /* looking slightly down adds the workpiece depth to the height that has
         to fit, otherwise the square drive is clipped at the top */
      var elev = Math.asin(Math.abs(dir.y));
      var projH = size.y * Math.cos(elev) + size.z * Math.sin(elev);
      var distV = projH / 2 / Math.tan(vFov / 2);
      var distH = diagXZ / 2 / Math.tan(hFov / 2);
      var dist = Math.max(distV, distH) * (mode === 'compare' ? 1.32 : 1.34);

      controls.target.copy(centre);
      camera.position.copy(centre).add(dir.multiplyScalar(dist));
      controls.minDistance = dist * 0.45;
      controls.maxDistance = dist * 3.2;
      camera.near = Math.max(0.5, dist * 0.1);
      camera.far = dist * 8;
      camera.updateProjectionMatrix();
      controls.update();
      diag.lnjetCam = {
        dist: Math.round(dist),
        size: size.toArray().map(function (n) { return Math.round(n); }),
        centre: centre.toArray().map(function (n) { return Math.round(n); })
      };
    }

    function layout(next) {
      mode = next;
      diag.mode = next;

      lnjet.group.visible = next !== 'long';
      longTap.group.visible = next !== 'lnjet';

      if (next === 'lnjet') {
        lnjet.group.position.set(0, 0, 0);
        lnjet.group.scale.setScalar(1);
      } else if (next === 'long') {
        longTap.group.position.set(0, 0, 0);
        longTap.group.scale.setScalar(1);
      } else {
        lnjet.group.position.set(-31, 0, 0);
        lnjet.group.scale.setScalar(0.72);
        longTap.group.position.set(31, 0, 0);
        longTap.group.scale.setScalar(0.72);
      }
      lnjet.labels.visible = next !== 'compare';
      longTap.labels.visible = next !== 'compare';
      userMoved = false;
      /* side-by-side framing is exact only head-on: keep the camera still */
      controls.autoRotate = !REDUCED && next !== 'compare';
      fit();
      /* the viewer is laid out after the first paint in some layouts — refit
         once the box really has its final size */
      setTimeout(function () {
        if (!userMoved) fit();
      }, 320);
      setTimeout(function () {
        if (!userMoved) fit();
      }, 1100);
      replay();
    }

    function resetAssembly(a) {
      var tl = TIMING[a.kind];
      a.tap.group.position.y = tl.start;
      a.tap.group.rotation.y = 0;
      a.state = { phase: 'descend', t: 0, done: false };
      a.upper.rimMat.color.setHex(GREEN);
      a.upper.rimMat.opacity = 0.9;
      a.chips.items.forEach(function (it) {
        it.active = false;
        it.life = 0;
      });
      a.chips.mesh.visible = false;
      if (a.warn) a.warn.visible = false;
    }

    function replay() {
      playing = true;
      resetAssembly(lnjet);
      resetAssembly(longTap);
      setStatus(
        mode === 'compare' ? COMPARE_STATUS : '진입 중… 탭이 하부 홀로 내려갑니다',
        ''
      );
    }

    function stepChips(ch, dt, emit) {
      var dummy = ch.dummy;
      /* a steady stream of curls out of the hole, not one burst */
      ch.acc = (ch.acc || 0) + (emit ? dt : 0);
      var budget = 0;
      if (emit) {
        budget = Math.floor(ch.acc / 0.055);
        ch.acc -= budget * 0.055;
        if (budget > 6) budget = 6;
      }
      for (var i = 0; i < ch.n; i++) {
        var it = ch.items[i];
        if (!it.active) {
          if (budget > 0) {
            spawnAt(ch, i);
            budget--;
          } else {
            dummy.position.set(0, LOWER_BOTTOM - 0.5, 0);
            dummy.scale.setScalar(0.0001);
            dummy.updateMatrix();
            ch.mesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
        }
        it.p.addScaledVector(it.v, dt);
        it.v.y -= 24 * dt;
        it.p.x += Math.sin(it.life * 5 + it.seed) * 5 * dt;
        it.r.x += it.spin.x * dt;
        it.r.y += it.spin.y * dt;
        it.r.z += it.spin.z * dt;
        it.life += dt;
        if (it.p.y < LOWER_BOTTOM - 28 || it.life > 3.4) {
          it.active = false;
          dummy.position.set(0, LOWER_BOTTOM - 0.5, 0);
          dummy.scale.setScalar(0.0001);
        } else {
          dummy.position.copy(it.p);
          dummy.rotation.copy(it.r);
          dummy.scale.setScalar(1);
        }
        dummy.updateMatrix();
        ch.mesh.setMatrixAt(i, dummy.matrix);
      }
      ch.mesh.instanceMatrix.needsUpdate = true;
    }

    function spawnAt(ch, index) {
      var it = ch.items[index];
      var ang = Math.random() * TAU;
      var rad = Math.random() * 2.2;
      it.p.set(Math.cos(ang) * rad, LOWER_BOTTOM - 0.8, Math.sin(ang) * rad);
      it.v.set(
        Math.cos(ang) * (0.6 + Math.random() * 1.4),
        -4 - Math.random() * 5,
        Math.sin(ang) * (0.6 + Math.random() * 1.4)
      );
      it.r.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
      it.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
      it.seed = Math.random() * TAU;
      it.life = 0;
      it.active = true;
      ch.mesh.visible = true;
    }

    function stepAssembly(a, dt) {
      var tl = TIMING[a.kind];
      var st = a.state;

      if (st.phase === 'descend') {
        st.t += dt;
        var p = Math.min(1, st.t / tl.dur);
        var e = easeInOut(p);
        a.tap.group.position.y = tl.start + (tl.end - tl.start) * e;
        a.tap.group.rotation.y += dt * (1.6 + 7 * (1 - p));

        if (p >= 1) {
          if (a.kind === 'lnjet') {
            st.phase = 'tap';
            st.t = 0;
            a.lower.rimMat.color.setHex(GREEN);
            setStatusIfSingle('네크 통과 → 하부 홀 태핑 · 칩 하방 배출', 'ok');
          } else {
            st.phase = 'blocked';
            st.t = 0;
            a.upper.rimMat.color.setHex(RED);
            if (a.warn) a.warn.visible = true;
            setStatusIfSingle('상부 홀 간섭 — 하부 홀까지 도달하지 못함', 'bad');
          }
        }
      } else if (st.phase === 'tap') {
        st.t += dt;
        a.tap.group.rotation.y += dt * 2.4;
        a.tap.group.position.y = tl.end + Math.sin(st.t * 2.4) * 0.22;
        stepChips(a.chips, dt, true);
      } else if (st.phase === 'blocked') {
        st.t += dt;
        a.upper.rimMat.opacity = 0.5 + 0.45 * Math.abs(Math.sin(st.t * 5));
        var shake = Math.max(0, 1 - st.t / 1.4);
        a.tap.group.position.y = tl.end + Math.sin(st.t * 26) * 0.35 * shake;
        stepChips(a.chips, dt, false);
      } else {
        stepChips(a.chips, dt, false);
      }
    }

    var visible = true;

    addTick(function (dt) {
      if (!visible) return;

      if (playing) {
        if (lnjet.group.visible) stepAssembly(lnjet, dt);
        if (longTap.group.visible) stepAssembly(longTap, dt);
      }

      controls.update();
      renderer.render(scene, camera);
      diag.frames.lnjet++;
      if (diag.frames.lnjet % 120 === 0) {
        diag.lnjetDbg = {
          cam: camera.position.toArray().map(function (n) { return +n.toFixed(1); }),
          tgt: controls.target.toArray().map(function (n) { return +n.toFixed(1); }),
          tapY: +lnjet.tap.group.position.y.toFixed(1),
          phase: lnjet.state.phase,
          buf: renderer.domElement.width + 'x' + renderer.domElement.height
        };
      }
    });

    function resize() {
      var w = host.clientWidth;
      var h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!userMoved) fit();
    }

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener('resize', resize);
    }

    controls.addEventListener('start', function () {
      userMoved = true;
      controls.autoRotate = false;
    });

    /* buttons */
    var bReplay = document.getElementById('lnjReplay');
    if (bReplay) bReplay.addEventListener('click', function () { replay(); });

    watchVisible(host, function (v) {
      visible = v;
      if (v && lnjet.state.phase === 'idle') replay();
    });

    host.hidden = false;
    var fallback = document.getElementById('lnjetFallback');
    if (fallback) fallback.hidden = true;
    var toolbar = document.getElementById('lnjToolbar');
    if (toolbar) toolbar.hidden = false;

    resize();
    layout('compare');
    resize();

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      visible = false;
      diag.errors.push('lnjet: context lost');
    });

    return {
      setMode: layout,
      replay: replay,
      setActive: function (v) {
        v = !!v;
        if (v === visible) {
          if (v) resize();
          return;
        }
        visible = v;
        if (v) {
          resize();
          /* entering "3D 보기" always starts from the side-by-side comparison */
          layout('compare');
        }
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * 3) UCOD drill principle viewer (Masamune ultra cobalt drill)
   * ------------------------------------------------------------------ */

  function createUcod(THREE, OrbitControls, host) {
    var canvas = host.querySelector('canvas');
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    var scene = new THREE.Scene();
    scene.environment = studioEnv(THREE);
    if ('environmentIntensity' in scene) scene.environmentIntensity = 1.15;

    var camera = new THREE.PerspectiveCamera(32, 1, 0.5, 4000);
    var controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.autoRotate = !REDUCED;
    controls.autoRotateSpeed = 0.4;
    controls.minPolarAngle = 0.5;
    controls.maxPolarAngle = 2.2;
    canvas.style.touchAction = 'pan-y';

    var key = new THREE.DirectionalLight(0xfff4e8, 2.1);
    key.position.set(-60, 120, 100);
    scene.add(key);
    var rimL = new THREE.DirectionalLight(0xff6a3a, 0.55);
    rimL.position.set(110, 40, -100);
    scene.add(rimL);
    var cool = new THREE.DirectionalLight(0xbcdfff, 1.3);
    cool.position.set(-50, -40, 120);
    scene.add(cool);
    var sideLight = new THREE.DirectionalLight(0xdfeaff, 0.85);
    sideLight.position.set(130, 20, 40);
    scene.add(sideLight);
    var workLight = new THREE.PointLight(0xfff0d8, 700, 130, 2);
    workLight.position.set(0, 4, 34);
    scene.add(workLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.17));
    scene.add(new THREE.HemisphereLight(0xa8c6e8, 0x14100c, 0.5));

    var RED = 0xff3b24;
    var GREEN = 0x35d17a;

    /* ---- materials */
    var stdMat = new THREE.MeshPhysicalMaterial({
      color: 0x9099a3, metalness: 0.93, roughness: 0.33,
      clearcoat: 0.28, clearcoatRoughness: 0.28, envMapIntensity: 1.35
    });
    var ucodMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f8d46, metalness: 0.90, roughness: 0.30,
      clearcoat: 0.30, clearcoatRoughness: 0.26, envMapIntensity: 1.45
    });
    var plateMat = new THREE.MeshPhysicalMaterial({
      color: 0x39414b, metalness: 0.82, roughness: 0.44,
      clearcoat: 0.2, clearcoatRoughness: 0.4, envMapIntensity: 1.0
    });
    var chipMat = new THREE.MeshStandardMaterial({
      color: 0xe4eaf0, metalness: 0.85, roughness: 0.26,
      emissive: 0x2a3a4c, emissiveIntensity: 0.7, envMapIntensity: 1.8
    });
    var grain = streakTexture(THREE, { base: '#a8a8a8', lines: 180 });
    grain.repeat.set(2, 2);

    function smoothstep(a, b, x) {
      var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }

    /* ---- a twist drill: a punched cone point, then a fluted body -------------
       The radius of every surface point comes from the outer profile (cone,
       then full diameter) minus the two helical flutes, so the point stays
       solid while the body carries a deep, wide groove. */
    function buildDrill(o) {
      var segA = 108;
      var rows = 190;
      var R = o.R;
      var L = o.L;
      var hp = R / Math.tan((o.pointAngle / 2) * Math.PI / 180);
      var twist = TAU / o.pitch;
      var pos = [];
      var idx = [];
      var i, a, r;
      for (r = 0; r <= rows; r++) {
        var y = (r / rows) * L;
        for (a = 0; a < segA; a++) {
          var th = (a / segA) * TAU;
          var rOut = y < hp ? Math.max(R * 0.15, R * Math.pow(y / hp, 0.85)) : R;
          var cut = 0;
          for (i = 0; i < o.flutes; i++) {
            var dd = th - twist * y - (i * TAU) / o.flutes;
            var w = Math.atan2(Math.sin(dd), Math.cos(dd));
            var g = 1 - smoothstep(o.half * 0.5, o.half, Math.abs(w));
            if (g > cut) cut = g;
          }
          var fade = smoothstep(hp * 0.5, hp * 1.3, y) *
            (1 - smoothstep(o.fluteLen * 0.93, o.fluteLen, y));
          var rr = Math.max(rOut * (1 - o.depth * cut * fade), R * 0.30);
          pos.push(Math.cos(th) * rr, y, Math.sin(th) * rr);
        }
      }
      for (r = 0; r < rows; r++) {
        for (a = 0; a < segA; a++) {
          var i0 = r * segA + a;
          var i1 = r * segA + ((a + 1) % segA);
          var i2 = i0 + segA;
          var i3 = i1 + segA;
          idx.push(i0, i2, i1, i1, i2, i3);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();

      var grp = new THREE.Group();
      var body = new THREE.Mesh(geo, o.mat);
      body.castShadow = false;
      grp.add(body);

      /* blunt web at the very tip and a flat shank end */
      var tipCap = new THREE.Mesh(new THREE.CircleGeometry(R * 0.152, 28), o.mat);
      tipCap.rotation.x = Math.PI / 2;
      tipCap.position.y = 0.01;
      grp.add(tipCap);
      var topCap = new THREE.Mesh(new THREE.CircleGeometry(R * 1.006, 48), o.mat);
      topCap.rotation.x = -Math.PI / 2;
      topCap.position.y = L + 0.05;
      grp.add(topCap);

      return { group: grp, geo: geo, hp: hp, L: L, R: R };
    }

    /* ---- workpiece plate; the bore at (hx, 0) only exists once it is cut, so
       the face the drill meets is a bare, flat one */
    function plateGeo(w, d, t, holeR, hx) {
      var hw = w / 2;
      var hd = d / 2;
      var rad = 1.6;
      var shape = new THREE.Shape();
      shape.moveTo(-hw + rad, -hd);
      shape.lineTo(hw - rad, -hd);
      shape.quadraticCurveTo(hw, -hd, hw, -hd + rad);
      shape.lineTo(hw, hd - rad);
      shape.quadraticCurveTo(hw, hd, hw - rad, hd);
      shape.lineTo(-hw + rad, hd);
      shape.quadraticCurveTo(-hw, hd, -hw, hd - rad);
      shape.lineTo(-hw, -hd + rad);
      shape.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);
      if (holeR >= 0.45) {
        var hole = new THREE.Path();
        hole.absarc(hx, 0, holeR, 0, TAU, true);
        shape.holes.push(hole);
      }
      var geo = new THREE.ExtrudeGeometry(shape, {
        depth: t, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3,
        bevelSegments: 1, curveSegments: 48, steps: 1
      });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, -t / 2, 0);
      return geo;
    }

    function plateMesh(w, d, t, rimColor) {
      var grp = new THREE.Group();
      var mesh = new THREE.Mesh(plateGeo(w, d, t, 0, 0), plateMat);
      grp.add(mesh);
      var eMat = new THREE.LineBasicMaterial({ color: 0x9fb6c9, transparent: true, opacity: 0.22 });
      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 24), eMat);
      grp.add(edges);

      /* the ring only rides the hole once the hole is there */
      var rimMat = new THREE.MeshBasicMaterial({ color: rimColor, transparent: true, opacity: 0.92 });
      var rimGeo = new THREE.TorusGeometry(HOLE_R + 0.42, 0.10, 6, 64);
      var top = new THREE.Mesh(rimGeo, rimMat);
      top.rotation.x = -Math.PI / 2;
      top.position.set(0, t / 2 + 0.06, 0);
      top.visible = false;
      grp.add(top);
      var bot = new THREE.Mesh(rimGeo, rimMat);
      bot.rotation.x = -Math.PI / 2;
      bot.position.set(0, -t / 2 - 0.06, 0);
      bot.visible = false;
      grp.add(bot);

      /* ---- the bore grows under the point and stays where it was cut ---- */
      var bore = { r: -1, x: 0 };
      function setBore(r, x) {
        r = Math.max(0, Math.min(HOLE_R, r));
        if (r === bore.r && x === bore.x) return;
        bore.r = r;
        bore.x = x;
        var g = plateGeo(w, d, t, r, x);
        mesh.geometry.dispose();
        mesh.geometry = g;
        edges.geometry.dispose();
        edges.geometry = new THREE.EdgesGeometry(g, 24);
        var s = r / HOLE_R;
        [top, bot].forEach(function (rm) {
          rm.position.x = x;
          rm.visible = s > 0.10;
          rm.scale.setScalar(Math.max(0.02, s));
        });
      }
      setBore(0, 0);
      return {
        grp: grp, mesh: mesh, rimMat: rimMat, top: top, bot: bot,
        setBore: setBore, bore: bore
      };
    }

    /* ---- chip: a helix that closes in as it twists, like a drilling swarf */
    function chipHelix(o) {
      var pts = [];
      var N = o.seg || 44;
      for (var i = 0; i <= N; i++) {
        var t = i / N;
        var a = t * TAU * (o.turns || 2.2) + (o.phase || 0);
        var rad = (o.r0 || 1) * (1 - (o.taper || 0.35) * t);
        pts.push(new THREE.Vector3(
          Math.cos(a) * rad,
          t * (o.rise || 2.4),
          Math.sin(a) * rad
        ));
      }
      var curve = new THREE.CatmullRomCurve3(pts);
      var geo = new THREE.TubeGeometry(curve, o.tub || 56, o.tubeR || 0.16, 5, false);
      return geo;
    }

    /* ---- assembly --------------------------------------------------------- */
    var PLATE_W = 28;
    var PLATE_D = 20;
    var PLATE_T = 5;
    var R = 3.6;
    var DRILL_L = 42;
    var WALK = 3.2;              /* how far the plain drill skates off the mark */
    var HOLE_R = R + 0.12;

    var CFG = {
      std: {
        R: R, L: DRILL_L, flutes: 2, pitch: 30, half: 0.52, depth: 0.38,
        fluteLen: 27, pointAngle: 118, mat: stdMat, tint: 0xbfc7d2
      },
      ucod: {
        R: R, L: DRILL_L, flutes: 2, pitch: 24, half: 0.82, depth: 0.50,
        fluteLen: 28.5, pointAngle: 135, mat: ucodMat, tint: 0xd8d69a
      }
    };

    var START_Y = 14.0;
    var END_Y = 1.8;              /* the point just bites the top face */
    /* the extruded bevel carries the plate 0.3 past its half thickness, so the
       face the point meets is 0.3 higher than PLATE_T / 2 (CHIP_BASE agrees) */
    var PLATE_TOP = PLATE_T / 2 + 0.3;
    var CHIP_BASE = PLATE_T / 2 + 0.3 - END_Y;

    /* where the descent crosses the bare top face, so the bite and the slide
       off the mark start on the metal itself, not in mid-air */
    function drillY(p) {
      return START_Y + (END_Y - START_Y) * easeInOut(p);
    }
    var TOUCH_P = (function () {
      var lo = 0, hi = 1, i, mid;
      for (i = 0; i < 30; i++) {
        mid = (lo + hi) / 2;
        if (drillY(mid) > PLATE_TOP) lo = mid; else hi = mid;
      }
      return hi;
    })();
    var BITE_P = 0.19;            /* how long the bore takes to open under the point */
    var BORE_STEPS = 10;          /* the bore is rebuilt in a few steps, never per frame */

    /* the hole opens with the bite, and the entry slides with the drill.
       Both are quantised, so a whole replay costs a dozen geometry rebuilds
       instead of one per frame. */
    function openBore(a, p, x, final) {
      var grow = smoothstep(TOUCH_P, TOUCH_P + BITE_P, p);
      a.markMat.opacity = a.markBase * (1 - smoothstep(0.14, 0.80, grow));
      var r = grow <= 0 ? 0 : (HOLE_R * Math.max(1, Math.ceil(grow * BORE_STEPS))) / BORE_STEPS;
      var qx = Math.round((x / WALK) * 8) / 8 * WALK;
      if (final) {
        r = HOLE_R;
        qx = x;
      }
      if (r !== a.boreR || qx !== a.boreX) {
        a.boreR = r;
        a.boreX = qx;
        a.plate.setBore(r, qx);
      }
      return grow;
    }
    var TIMING = {
      std: { dur: 2.2, hold: 5.2 },
      ucod: { dur: 2.2, hold: 5.2 }
    };

    function makeAssembly(kind) {
      var group = new THREE.Group();
      var isStd = kind === 'std';

      var plate = plateMesh(PLATE_W, PLATE_D, PLATE_T, isStd ? RED : GREEN);
      group.add(plate.grp);

      /* the punch mark the drill was meant to follow — the only thing on the
         bare face before the point comes down */
      var markBase = isStd ? 0.85 : 0.5;
      var markMat = new THREE.MeshBasicMaterial({
        color: isStd ? 0xff6a52 : 0x66e0a0, transparent: true, opacity: markBase
      });
      var markG = new THREE.Group();
      var barA = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.06, 0.32), markMat);
      barA.position.set(0, PLATE_T / 2 + 0.05, 0);
      var barB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 7.5), markMat);
      barB.position.set(0, PLATE_T / 2 + 0.05, 0);
      markG.add(barA, barB);
      group.add(markG);

      var drill = buildDrill(CFG[kind]);
      drill.group.position.y = START_Y;
      group.add(drill.group);

      /* chips ride with the drill so they stay in the flute while it turns */
      var chips = new THREE.Group();
      drill.group.add(chips);

      /* long swarf for the plain drill: it grows out of the flute and stays */
      var longChips = [];
      if (isStd) {
        for (var k = 0; k < 3; k++) {
          var g = chipHelix({
            turns: 1.45 + 0.25 * k, r0: R * (1.0 + 0.06 * k), rise: 17 + 8 * k,
            phase: k * 2.1, tubeR: 0.28, tub: 90, taper: 0.16
          });
          var m = new THREE.Mesh(g, chipMat);
          m.position.y = CHIP_BASE;
          m.userData.count = g.index.count;
          g.setDrawRange(0, 0);
          chips.add(m);
          longChips.push(m);
        }
      }

      /* small curls for the UCOD: they climb the wide parabolic flute */
      var CURL_N = 12;
      var curls = [];
      if (!isStd) {
        var curlGeo = chipHelix({
          turns: 1.8, r0: 0.9, rise: 2.6, phase: 0, tubeR: 0.22, tub: 26, taper: 0.22
        });
        for (var c = 0; c < CURL_N; c++) {
          var cm = new THREE.Mesh(curlGeo, chipMat);
          cm.visible = false;
          chips.add(cm);
          curls.push({ mesh: cm, ph: c / CURL_N, seed: c * 1.7 });
        }
      }

      var labels = new THREE.Group();
      group.add(labels);

      return {
        kind: kind,
        isStd: isStd,
        group: group,
        plate: plate,
        drill: drill,
        chips: chips,
        longChips: longChips,
        curls: curls,
        markMat: markMat,
        markBase: markBase,
        boreR: 0,
        boreX: 0,
        state: { phase: 'idle', t: 0 }
      };
    }

    var stdA = makeAssembly('std');
    var ucodA = makeAssembly('ucod');
    stdA.group.position.x = -24;
    ucodA.group.position.x = 24;
    scene.add(stdA.group);
    scene.add(ucodA.group);

    var labelScale = Math.min(1.35, Math.max(0.85, (host.clientWidth || 520) / 400));
    function makeTag(text, color, x, y, z) {
      var sp = labelSprite(THREE, text, color);
      sp.scale.multiplyScalar(labelScale * 0.9);
      sp.position.set(x, y, z);
      return sp;
    }
    var tagStd = makeTag('일반 코발트드릴', '#ff5a3c', 0, DRILL_L + 5, 0);
    var tagUcod = makeTag('마사무네 UCOD', '#43e29a', 0, DRILL_L + 5, 0);
    stdA.group.add(tagStd);
    ucodA.group.add(tagUcod);

    var warnStd = makeTag('센터 이탈 ✕', '#ff5a3c', -7.5, 2.5, 11);
    var okUcod = makeTag('정위치 직진 ✓', '#43e29a', 7.5, 2.5, 11);
    warnStd.visible = false;
    okUcod.visible = false;
    stdA.group.add(warnStd);
    ucodA.group.add(okUcod);

    diag.ucodBuild = {
      std: { hp: +stdA.drill.hp.toFixed(2), len: DRILL_L, walk: WALK },
      ucod: { hp: +ucodA.drill.hp.toFixed(2), len: DRILL_L },
      hole: +(HOLE_R * 2).toFixed(2),
      verts: stdA.drill.geo.attributes.position.count + ucodA.drill.geo.attributes.position.count
    };

    /* ---- status */
    var statusEl = document.getElementById('ucodStatus');
    var statusSpan = statusEl ? statusEl.querySelector('span') : null;
    function setStatus(text, tone) {
      if (!statusEl) return;
      statusEl.className = 'lnj-status' + (tone ? ' ' + tone : '');
      if (statusSpan) statusSpan.textContent = text;
    }

    var COMPARE_STATUS = '좌 · 일반 코발트드릴 센터 이탈 / 우 · 마사무네 UCOD 정위치 진입';
    var userMoved = false;
    var visible = true;
    var playing = true;

    function easeInOut(p) {
      return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    }

    /* ---- framing */
    function fit() {
      var box = new THREE.Box3();
      [stdA, ucodA].forEach(function (a) {
        a.group.updateMatrixWorld(true);
        box.expandByObject(a.plate.grp);
        var keep = a.drill.group.position.y;
        a.drill.group.position.y = END_Y;
        a.group.updateMatrixWorld(true);
        box.expandByObject(a.drill.group);
        a.drill.group.position.y = keep;
        a.group.updateMatrixWorld(true);
      });
      var size = box.getSize(new THREE.Vector3());
      var centre = box.getCenter(new THREE.Vector3());
      /* headroom for the name tags that float above each drill */
      size.y += 7;
      centre.y += 1.2;
      var vFov = (camera.fov * Math.PI) / 180;
      var hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      var dir = new THREE.Vector3(0.06, 0.32, 1).normalize();
      var elev = Math.asin(Math.abs(dir.y));
      var projH = size.y * Math.cos(elev) + size.z * Math.sin(elev);
      var distV = projH / 2 / Math.tan(vFov / 2);
      var distH = Math.hypot(size.x, size.z) / 2 / Math.tan(hFov / 2);
      var dist = Math.max(distV, distH) * 1.22;
      controls.target.copy(centre);
      camera.position.copy(centre).add(dir.multiplyScalar(dist));
      controls.minDistance = dist * 0.45;
      controls.maxDistance = dist * 3.0;
      camera.near = Math.max(0.4, dist * 0.08);
      camera.far = dist * 8;
      camera.updateProjectionMatrix();
      controls.update();
      diag.ucodCam = {
        dist: Math.round(dist),
        size: size.toArray().map(function (n) { return Math.round(n); })
      };
    }

    /* ---- playback */
    function resetChips(a) {
      if (a.longChips.length) {
        a.longChips.forEach(function (m) { m.geometry.setDrawRange(0, 0); });
      }
      a.curls.forEach(function (c) {
        c.mesh.visible = false;
      });
    }

    function replay() {
      [stdA, ucodA].forEach(function (a) {
        a.state = { phase: 'descend', t: 0 };
        a.drill.group.position.set(0, START_Y, 0);
        a.drill.group.rotation.set(0, 0, 0);
        a.plate.setBore(0, 0);
        a.boreR = 0;
        a.boreX = 0;
        a.plate.rimMat.color.setHex(a.isStd ? RED : GREEN);
        a.plate.rimMat.opacity = 0.92;
        a.markMat.opacity = a.markBase;
        resetChips(a);
      });
      warnStd.visible = false;
      okUcod.visible = false;
      playing = true;
      setStatus(COMPARE_STATUS, '');
    }

    function stepStd(a, dt) {
      var st = a.state;
      var tl = TIMING.std;
      if (st.phase === 'descend') {
        st.t += dt;
        var p = Math.min(1, st.t / tl.dur);
        a.drill.group.position.y = drillY(p);
        a.drill.group.rotation.y += dt * (2.0 + 10 * (1 - p));
        /* from the moment the point touches the bare face the plain drill
           skates off the mark: the axis shifts and shakes, and the entry walks
           away with it before it finally bites */
        var con = smoothstep(TOUCH_P, 0.99, p);
        var wob = Math.sin(st.t * 26) * 0.9 * (1 - smoothstep(0.86, 0.99, p));
        a.drill.group.position.x = WALK * con + wob * con;
        a.drill.group.rotation.z = -0.055 * con + Math.sin(st.t * 21) * 0.012 * con;
        if (con > 0) {
          warnStd.visible = true;
          a.plate.rimMat.color.setHex(RED);
          openBore(a, p, WALK * con, false);
        }
        if (p >= 1) {
          st.phase = 'drill';
          st.t = 0;
          a.drill.group.position.x = WALK;
          openBore(a, 1, WALK, true);
        }
      } else if (st.phase === 'drill') {
        st.t += dt;
        a.drill.group.rotation.y += dt * 3.0;
        a.drill.group.position.y = END_Y + Math.sin(st.t * 2.2) * 0.06;
        a.drill.group.position.x = WALK + Math.sin(st.t * 3.4) * 0.10;
        var g = Math.min(1, st.t / 1.6);
        a.longChips.forEach(function (m, idx) {
          var gg = Math.min(1, Math.max(0, (g - idx * 0.16) / 0.7));
          m.geometry.setDrawRange(0, Math.floor(m.userData.count * gg));
        });
        a.plate.rimMat.opacity = 0.55 + 0.4 * Math.abs(Math.sin(st.t * 4.6));
        if (st.t > tl.hold) {
          st.phase = 'wait';
          st.t = 0;
        }
      } else if (st.phase === 'wait') {
        st.t += dt;
        if (st.t > 1.2) restartIfBoth();
      }
    }

    function stepUcod(a, dt) {
      var st = a.state;
      var tl = TIMING.ucod;
      if (st.phase === 'descend') {
        st.t += dt;
        var p = Math.min(1, st.t / tl.dur);
        a.drill.group.position.y = drillY(p);
        a.drill.group.rotation.y += dt * (2.0 + 10 * (1 - p));
        a.drill.group.rotation.z = 0;
        if (p >= TOUCH_P) {
          okUcod.visible = true;
          openBore(a, p, 0, false);
        }
        if (p >= 1) {
          st.phase = 'drill';
          st.t = 0;
          openBore(a, 1, 0, true);
          setStatus('좌 · 센터 이탈·칩 엉킴 / 우 · 센타작업 NO·칩 상방 배출', 'ok');
        }
      } else if (st.phase === 'drill') {
        st.t += dt;
        a.drill.group.rotation.y += dt * 3.0;
        a.drill.group.position.y = END_Y + Math.sin(st.t * 2.2) * 0.06;
        /* short curls climb the flute and fly clear at the top */
        var speed = 0.26;
        a.curls.forEach(function (c) {
          c.ph = (c.ph + dt * speed) % 1;
          var yy = CHIP_BASE + c.ph * (a.drill.L * 0.82);
          var th = c.seed + c.ph * 3.2;
          var rr = R * (0.85 + 0.65 * c.ph);
          c.mesh.position.set(Math.cos(th) * rr, yy, Math.sin(th) * rr);
          c.mesh.rotation.set(c.seed + yy * 0.5, th * 1.4, c.seed * 2);
          var sc = smoothstep(0, 0.06, c.ph) * (1 - smoothstep(0.80, 1, c.ph));
          c.mesh.scale.setScalar(0.45 + 0.65 * sc);
          c.mesh.visible = sc > 0.05;
        });
        a.plate.rimMat.opacity = 0.7 + 0.28 * Math.abs(Math.sin(st.t * 3.0));
        if (st.t > tl.hold) {
          st.phase = 'wait';
          st.t = 0;
        }
      } else if (st.phase === 'wait') {
        st.t += dt;
        if (st.t > 1.2) restartIfBoth();
      }
    }

    function restartIfBoth() {
      if (stdA.state.phase === 'wait' && ucodA.state.phase === 'wait') replay();
    }

    addTick(function (dt) {
      if (!visible || !playing) {
        controls.update();
        renderer.render(scene, camera);
        return;
      }
      stepStd(stdA, dt);
      stepUcod(ucodA, dt);
      controls.update();
      renderer.render(scene, camera);
      diag.frames.ucod++;
      if (diag.frames.ucod % 120 === 0) {
        diag.ucodDbg = {
          cam: camera.position.toArray().map(function (n) { return +n.toFixed(1); }),
          stdY: +stdA.drill.group.position.y.toFixed(1),
          stdX: +stdA.drill.group.position.x.toFixed(2),
          phase: stdA.state.phase,
          buf: renderer.domElement.width + 'x' + renderer.domElement.height
        };
      }
    });

    function resize() {
      var w = host.clientWidth;
      var h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!userMoved) fit();
    }

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener('resize', resize);
    }

    controls.addEventListener('start', function () {
      userMoved = true;
      controls.autoRotate = false;
    });

    var bReplay = document.getElementById('ucodReplay');
    if (bReplay) bReplay.addEventListener('click', function () { replay(); });

    watchVisible(host, function (v) {
      visible = v;
      if (v && stdA.state.phase === 'idle') replay();
    });

    host.hidden = false;
    var fallback = document.getElementById('ucodFallback');
    if (fallback) fallback.hidden = true;
    var toolbar = document.getElementById('ucodToolbar');
    if (toolbar) toolbar.hidden = false;

    resize();
    fit();
    replay();
    setTimeout(function () { if (!userMoved) fit(); }, 320);

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      visible = false;
      diag.errors.push('ucod: context lost');
    });

    return {
      replay: replay,
      setActive: function (v) {
        v = !!v;
        if (v === visible) {
          if (v) resize();
          return;
        }
        visible = v;
        if (v) resize();
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * boot
   * ------------------------------------------------------------------ */

  var heroHost = document.getElementById('hero3d');
  var heroPoster = document.getElementById('heroPoster');
  var heroHint = document.getElementById('heroHint');
  var showcase = document.querySelector('.hero-showcase');
  var scSwitch = document.getElementById('scSwitch');
  var lnjetHost = document.getElementById('lnjetViewer');
  var lnjetFallback = document.getElementById('lnjetFallback');
  var lnjSwitch = document.getElementById('lnjSwitch');
  var lnjToolbar = document.getElementById('lnjToolbar');
  var ucodHost = document.getElementById('ucodViewer');
  var ucodFallback = document.getElementById('ucodFallback');
  var ucodSwitch = document.getElementById('ucodSwitch');
  var ucodToolbar = document.getElementById('ucodToolbar');

  var heroApi = null;
  var heroLoading = false;
  var lnjetApi = null;
  var lnjetLoading = false;
  var ucodApi = null;
  var ucodLoading = false;

  var HINT_READY = '드래그해서 돌려 보세요';
  var HINT_LOADING = '3D 모델 준비 중…';

  function markSwitch(sw, view) {
    if (!sw) return;
    var btns = sw.querySelectorAll('[data-view]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-view') === view;
      btns[i].classList.toggle('is-on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  /* ---- hero showcase: the real catalogue poster shows first; the Three.js
     model is only built when the visitor asks for it by tapping "3D 뷰" ---- */
  function showHero(view) {
    var is3d = view === '3d' && !!heroApi;
    if (heroHost) heroHost.hidden = !is3d;
    if (heroPoster) heroPoster.hidden = is3d;
    if (showcase) showcase.classList.toggle('is-3d', is3d);
    markSwitch(scSwitch, is3d ? '3d' : 'poster');
    if (heroApi) heroApi.setActive(is3d);
  }

  function bootHero() {
    if (heroApi) {
      showHero('3d');
      return;
    }
    if (heroLoading || !heroHost) return;
    heroLoading = true;
    /* show the stage while the module and the model are being built */
    if (heroHost) heroHost.hidden = false;
    if (heroPoster) heroPoster.hidden = true;
    if (showcase) showcase.classList.add('is-3d');
    markSwitch(scSwitch, '3d');
    if (heroHint) heroHint.textContent = HINT_LOADING;
    loadThree()
      .then(function (THREE) {
        heroApi = createHero(THREE, heroHost);
        diag.hero = true;
        heroLoading = false;
        if (heroHint) heroHint.textContent = HINT_READY;
        if (showcase) showcase.classList.add('is-ready');
        showHero('3d');
      })
      .catch(function (e) {
        diag.errors.push('hero-init: ' + (e && e.message ? e.message : e));
        heroLoading = false;
        heroApi = null;
        if (heroHint) heroHint.textContent = HINT_READY;
        showHero('poster');
      });
  }

  if (scSwitch) {
    scSwitch.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-view]') : null;
      if (!b) return;
      if (b.getAttribute('data-view') === '3d') bootHero();
      else showHero('poster');
    });
  }

  /* default view: poster (the markup already starts that way) */
  showHero('poster');

  /* ---- LNJET card: the filmed comparison GIF shows first; the principle
     viewer is built only when "3D 보기" is tapped ---- */
  function showLnjet(view) {
    var is3d = view === '3d' && !!lnjetApi;
    if (lnjetHost) lnjetHost.hidden = !is3d;
    if (lnjetFallback) lnjetFallback.hidden = is3d;
    if (lnjToolbar) lnjToolbar.hidden = !is3d;
    markSwitch(lnjSwitch, is3d ? '3d' : 'gif');
    if (lnjetApi) lnjetApi.setActive(is3d);
  }

  function bootLnjet() {
    if (lnjetApi) {
      showLnjet('3d');
      return;
    }
    if (lnjetLoading || !lnjetHost) return;
    lnjetLoading = true;
    if (lnjetHost) lnjetHost.hidden = false;
    if (lnjetFallback) lnjetFallback.hidden = true;
    if (lnjToolbar) lnjToolbar.hidden = false;
    markSwitch(lnjSwitch, '3d');
    Promise.all([loadThree(), import('three/addons/controls/OrbitControls.js')])
      .then(function (res) {
        lnjetApi = createLnjet(res[0], res[1].OrbitControls, lnjetHost);
        diag.lnjet = true;
        lnjetLoading = false;
        showLnjet('3d');
      })
      .catch(function (e) {
        diag.errors.push('lnjet-init: ' + (e && e.message ? e.message : e));
        lnjetLoading = false;
        lnjetApi = null;
        showLnjet('gif');
      });
  }

  if (lnjSwitch) {
    lnjSwitch.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-view]') : null;
      if (!b) return;
      if (b.getAttribute('data-view') === '3d') bootLnjet();
      else showLnjet('gif');
    });
  }

  /* default view: the comparison GIF */
  showLnjet('gif');

  /* ---- UCOD card: the 3D comparison is the default view, so it is built as
     soon as the card comes near the viewport; the GIF stays as the fallback
     when WebGL or the CDN is unavailable ---- */
  function showUcod(view) {
    var is3d = view === '3d' && !!ucodApi;
    if (ucodHost) ucodHost.hidden = !is3d;
    if (ucodFallback) ucodFallback.hidden = is3d;
    if (ucodToolbar) ucodToolbar.hidden = !is3d;
    markSwitch(ucodSwitch, is3d ? '3d' : 'gif');
    if (ucodApi) ucodApi.setActive(is3d);
  }

  function bootUcod() {
    if (ucodApi) {
      showUcod('3d');
      return;
    }
    if (ucodLoading || !ucodHost) return;
    ucodLoading = true;
    if (ucodHost) ucodHost.hidden = false;
    if (ucodFallback) ucodFallback.hidden = true;
    if (ucodToolbar) ucodToolbar.hidden = false;
    markSwitch(ucodSwitch, '3d');
    Promise.all([loadThree(), import('three/addons/controls/OrbitControls.js')])
      .then(function (res) {
        ucodApi = createUcod(res[0], res[1].OrbitControls, ucodHost);
        diag.ucod = true;
        ucodLoading = false;
        showUcod('3d');
      })
      .catch(function (e) {
        diag.errors.push('ucod-init: ' + (e && e.message ? e.message : e));
        ucodLoading = false;
        ucodApi = null;
        showUcod('gif');
      });
  }

  if (ucodSwitch) {
    ucodSwitch.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-view]') : null;
      if (!b) return;
      if (b.getAttribute('data-view') === '3d') bootUcod();
      else showUcod('gif');
    });
  }

  showUcod('gif');
  /* observe the visible placeholder, not the hidden viewer: an element with
     the hidden attribute never intersects */
  if (ucodFallback || ucodHost) {
    onceVisible(ucodFallback || ucodHost, function () { bootUcod(); }, '300px 0px');
  }
})();
