/*!
 * sjtool.kr — Three.js 3D (세진무역상사) · v13
 *
 *  1) Hero showcase : procedural ISHIHASHI JET point taps modelled from the
 *     catalogue photos — 60° ground thread with a flat crest, shallow JET
 *     helical flutes, chamfered lead with a centre hole, undercut neck,
 *     brushed shank with laser marking (M16×2 H2 / IS HSCO ZIA) and a ground
 *     square drive in blued steel.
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
    errors: [],
    frames: { hero: 0, lnjet: 0 },
    mode: null
  });
  if (!diag.errors) diag.errors = [];
  if (!diag.frames) diag.frames = { hero: 0, lnjet: 0 };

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
    var dt = Math.min(0.06, (t - lastT) / 1000 || 0.016);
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
    bronze: { color: 0x5f5836, rough: 0.5, metal: 0.4, clear: 0.06, env: 0.9 },
    gold: { color: 0xa87c1c, rough: 0.42, metal: 0.45, clear: 0.08, env: 0.9 },
    oxide: { color: 0x3a4048, rough: 0.48, metal: 0.5, clear: 0.08, env: 0.95 },
    steel: { color: 0xa9b6c2, rough: 0.3, metal: 0.9, clear: 0.12, env: 1.15 }
  };

  var TAP_DEFAULTS = {
    threadR: 8,
    coreR: 6.86,
    pitch: 2,
    threadLen: 30,
    tipLen: 6,
    runout: 0.9,
    flutes: 3,
    fluteHalf: 0.6,
    fluteTwist: 0.05,
    fluteDepth: 0.42,
    fluteOffset: 0.7,
    shankR: 6.25,
    shankLen: 58,
    neckLen: 2.4,
    driveHalf: 5,
    driveLen: 13,
    rowsPerTurn: 26,
    segA: 132,
    finish: 'bronze',
    shankTint: 'steel',
    mark: null,
    markLen: 15,
    spin: 0
  };

  /* Radius of the thread at phase t (0..1 of one pitch): a 60° ground form
     with a thin flat crest and a small root fillet. */
  function threadRadiusAt(t, rootR, crestR, crestHalf) {
    var h = crestR - rootR;
    var d = Math.abs(t - 0.5);
    if (d <= crestHalf) return crestR;
    /* ISO basic profile: flat crest, straight flanks, a flat root land */
    var rootHalf = crestHalf * 2.1;
    if (d >= 0.5 - rootHalf) return rootR;
    var k = (d - crestHalf) / (0.5 - rootHalf - crestHalf);
    if (k < 0) k = 0;
    if (k > 1) k = 1;
    return crestR - h * k;
  }

  function threadGeometry(THREE, o) {
    var P = o.pitch;
    var rootR = o.coreR;
    var crestR = o.threadR;
    var tlen = o.threadLen;
    var tipLen = Math.min(o.tipLen, tlen * 0.5);
    var crestHalf = 0.05;
    var fluteBottom = rootR;
    var flutes = o.flutes | 0;
    var rowsPerTurn = o.rowsPerTurn || 24;
    var rows = Math.max(28, Math.round((tlen / P) * rowsPerTurn));
    var segA = o.segA || 128;
    var runout = o.runout || 0.8;

    var pos = new Float32Array((rows + 1) * (segA + 1) * 3);
    var uv = new Float32Array((rows + 1) * (segA + 1) * 2);
    var idx = [];
    var k3 = 0;
    var k2 = 0;
    var i;
    var j;

    for (i = 0; i <= rows; i++) {
      var y = (tlen * i) / rows;

      /* chamfered lead: the whole profile tapers to the point, so the thread
         crest spirals down the cone like a ground tap */
      var taper = 1;
      if (y < tipLen) taper = 0.1 + 0.9 * Math.pow(y / tipLen, 0.66);

      /* flutes are a little deeper towards the cutting end */
      var depthNow = o.fluteDepth * (0.78 + 0.34 * (1 - y / tlen));
      if (y < tipLen * 1.3) depthNow *= 0.35 + 0.65 * (y / (tipLen * 1.3));
      fluteBottom = rootR - (crestR - rootR) * depthNow;

      /* thread runout into the undercut at the shank end */
      var runK = 1;
      var remain = tlen - y;
      if (remain < runout) runK = 0.34 + 0.66 * (remain / runout);

      for (j = 0; j <= segA; j++) {
        var phi = (TAU * j) / segA;
        var t = y / P + phi / TAU;
        t = t - Math.floor(t);

        var r = threadRadiusAt(t, rootR, crestR, crestHalf);

        if (flutes > 0) {
          for (var f = 0; f < flutes; f++) {
            var ang = o.fluteOffset + (TAU * f) / flutes + y * o.fluteTwist;
            var d = Math.abs(phi - ang);
            if (d > Math.PI) d = TAU - d;
            var q = d / o.fluteHalf;
            if (q < 1) {
              /* flat-bottomed scoop with crisp edges, like a ground JET flute */
              var bump = q < 0.52 ? 1 : Math.pow(Math.cos(((q - 0.52) / 0.48) * Math.PI * 0.5), 0.85);
              var cut = r - (r - fluteBottom) * bump;
              if (cut < r) r = cut;
            }
          }
        }

        /* thread runout into the undercut at the shank end, then the lead taper */
        r = rootR + (r - rootR) * runK;
        r = r * taper;
        if (r < 0.06) r = 0.06;

        pos[k3++] = Math.cos(phi) * r;
        pos[k3++] = y;
        pos[k3++] = Math.sin(phi) * r;
        uv[k2++] = j / segA;
        uv[k2++] = y / tlen;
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
    return geo;
  }

  /* Tip face: a thin ring round the centre hole plus the conical recess. */
  function tipParts(THREE, o, mat) {
    var grp = new THREE.Group();
    var darkMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e12,
      metalness: 0.4,
      roughness: 0.72,
      envMapIntensity: 0.5,
      side: THREE.DoubleSide
    });
    var faceR = o.tipFaceR || 1.2;
    var holeR = faceR * 0.45;

    var ring = new THREE.Mesh(new THREE.RingGeometry(holeR, faceR, 44, 1), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.002;
    grp.add(ring);

    var hole = new THREE.Mesh(new THREE.ConeGeometry(holeR, faceR * 1.6, 24, 1, true), darkMat);
    hole.position.y = faceR * 0.8;
    grp.add(hole);

    var bottom = new THREE.Mesh(new THREE.CircleGeometry(holeR, 24), darkMat);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = faceR * 1.6;
    grp.add(bottom);
    return grp;
  }

  function squareDriveGeometry(THREE, half, len) {
    var r = Math.min(half * 0.18, 1.1);
    var s = new THREE.Shape();
    s.moveTo(-half + r, -half);
    s.lineTo(half - r, -half);
    s.quadraticCurveTo(half, -half, half, -half + r);
    s.lineTo(half, half - r);
    s.quadraticCurveTo(half, half, half - r, half);
    s.lineTo(-half + r, half);
    s.quadraticCurveTo(-half, half, -half, half - r);
    s.lineTo(-half, -half + r);
    s.quadraticCurveTo(-half, -half, -half + r, -half);

    var geo = new THREE.ExtrudeGeometry(s, {
      depth: len,
      bevelEnabled: true,
      bevelSize: 0.32,
      bevelThickness: 0.32,
      bevelSegments: 2,
      curveSegments: 5,
      steps: 1
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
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

    o.tipFaceR = o.threadR * 0.105;
    var tip = tipParts(THREE, o, cutMat);
    tip.position.y = 0;
    group.add(tip);

    var y0 = o.threadLen;
    var pts = [];
    function P(r, y) {
      pts.push(new THREE.Vector2(Math.max(r, 0.001), y));
    }

    var neckR = o.neckR || o.coreR * 0.9;
    var shankTop = y0 + o.neckLen + o.shankLen;

    P(o.coreR * 0.99, y0);
    P(neckR * 1.06, y0 + 0.28);
    P(neckR, y0 + 0.62);
    P(neckR, y0 + o.neckLen - 1.9);
    P(neckR + (o.shankR - neckR) * 0.16, y0 + o.neckLen - 1.05);
    P(neckR + (o.shankR - neckR) * 0.62, y0 + o.neckLen - 0.42);
    P(o.shankR * 0.995, y0 + o.neckLen - 0.06);
    P(o.shankR, y0 + o.neckLen + 0.02);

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

    var shankY0 = y0 + o.neckLen - 0.05;
    var shankH = shankTop - shankY0;
    var shank = new THREE.Mesh(
      new THREE.CylinderGeometry(o.shankR, o.shankR * 1.002, shankH, 64, 1, true),
      shankMat
    );
    shank.position.y = shankY0 + shankH / 2;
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
      mark.position.y = y0 + o.neckLen + o.markLen / 2 + 1.2;
      mark.rotation.y = -Math.PI / 2;
      mark.renderOrder = 2;
      group.add(mark);
    }

    /* blued square drive */
    var driveCirc = o.driveHalf * Math.SQRT2;
    var shoulderH = 0.9;
    var shoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(driveCirc * 0.995, o.shankR * 0.999, shoulderH, 48, 1, false),
      darkMat
    );
    shoulder.position.y = shankTop + shoulderH / 2;
    group.add(shoulder);

    var driveMat =
      o.driveMat ||
      new THREE.MeshPhysicalMaterial({
        color: 0x1d232e,
        metalness: 0.95,
        roughness: 0.44,
        clearcoat: 0.12,
        envMapIntensity: 0.9,
        roughnessMap: o.driveGrain || null
      });

    var drive = new THREE.Mesh(squareDriveGeometry(THREE, o.driveHalf, o.driveLen), driveMat);
    drive.position.y = shankTop + shoulderH;
    group.add(drive);

    var total = shankTop + shoulderH + o.driveLen;

    return {
      group: group,
      threadLen: o.threadLen,
      shankTop: shankTop,
      total: total,
      shankStart: y0 + o.neckLen,
      radius: Math.max(o.threadR, o.shankR, driveCirc)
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

    var front = new THREE.DirectionalLight(0xffffff, 0.4);
    front.position.set(10, 20, 160);
    scene.add(front);

    scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    scene.add(new THREE.HemisphereLight(0xbfd4ee, 0x241010, 0.45));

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
      name: 'jet-cobalt',
      threadR: 8,
      coreR: 6.88,
      pitch: 2,
      threadLen: 30,
      tipLen: 6.4,
      runout: 0.95,
      flutes: 3,
      fluteHalf: 0.66,
      fluteTwist: 0.052,
      fluteDepth: 0.62,
      fluteOffset: 0.9,
      shankR: 6.25,
      shankLen: 58,
      neckLen: 2.5,
      driveHalf: 4.6,
      driveLen: 13,
      rowsPerTurn: 36,
      segA: 148,
      finish: 'bronze',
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
    main.group.rotation.y = 0.1;
    pivot.add(main.group);

    var side = buildTap(THREE, {
      name: 'jet-tin',
      threadR: 5,
      coreR: 4.28,
      pitch: 1.5,
      threadLen: 22,
      tipLen: 5,
      runout: 0.8,
      flutes: 3,
      fluteHalf: 0.64,
      fluteTwist: 0.062,
      fluteDepth: 0.6,
      fluteOffset: 1.6,
      shankR: 4,
      shankLen: 40,
      neckLen: 2,
      driveHalf: 3.05,
      driveLen: 10,
      rowsPerTurn: 30,
      segA: 120,
      finish: 'gold',
      shankTint: 'titan',
      mark: ['M10×1.5  H3', 'IS  HSCO  YFK'],
      markLen: 11,
      markFont: 58,
      grainMap: grain,
      driveGrain: driveGrain,
      grindMap: grind
    });
    side.group.position.set(21, -side.total / 2 + 2, 30);
    side.group.rotation.set(0.04, 0.42, -0.26);
    pivot.add(side.group);

    /* centre the group so it turns in place */
    var box = new THREE.Box3().setFromObject(pivot);
    var centre = box.getCenter(new THREE.Vector3());
    pivot.position.sub(centre);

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
      var dist = Math.max(distV, distH) * 1.05;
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
        spin += vel;
        if (!REDUCED) spin += dt * 0.17;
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
      opacity: 0.24,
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
      color: 0xe4edf6,
      metalness: 0.75,
      roughness: 0.4,
      emissive: 0x2b333d,
      emissiveIntensity: 1
    });
    var grain = streakTexture(THREE, { base: '#8d8d8d', lines: 220 });
    grain.repeat.set(3, 1);
    var drillGrain = streakTexture(THREE, { w: 64, h: 256, base: '#b0b0b0', lines: 100 });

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

    /* workpiece: 58 x 44 mm plates */
    var UPPER_HOLE = 4.0;
    var LOWER_HOLE = 3.85;

    /* tap configurations (mm) */
    var LN_CFG = {
      threadR: 3.55,
      coreR: 2.98,
      pitch: 1.1,
      threadLen: 19,
      tipLen: 3.6,
      runout: 0.6,
      flutes: 3,
      fluteHalf: 0.62,
      fluteTwist: 0.06,
      fluteDepth: 0.58,
      shankR: 4.75,
      shankLen: 17,
      neckR: 1.92,
      neckLen: 26,
      driveHalf: 3.8,
      driveLen: 8,
      rowsPerTurn: 22,
      segA: 96,
      finish: 'oxide',
      shankTint: 'steel',
      mark: ['LNJET', 'M6  IS'],
      markLen: 7,
      markFont: 52,
      cutMat: blackOxide,
      grainMap: grain,
      driveMat: null
    };
    var LONG_CFG = {
      threadR: 3.55,
      coreR: 2.98,
      pitch: 1.1,
      threadLen: 19,
      tipLen: 3.6,
      runout: 0.6,
      flutes: 3,
      fluteHalf: 0.64,
      fluteTwist: 0.075,
      fluteDepth: 0.6,
      shankR: 4.75,
      shankLen: 46,
      neckLen: 1.6,
      driveHalf: 3.8,
      driveLen: 8,
      rowsPerTurn: 22,
      segA: 96,
      finish: 'oxide',
      shankTint: 'steel',
      mark: ['LONG', 'M6  IS'],
      markLen: 7,
      markFont: 52,
      cutMat: blackOxideB,
      grainMap: grain,
      driveMat: null
    };

    /* plate 1 top face y=+3 / plate 2 top face y=-25, bottom y=-37 */
    var TIMING = {
      lnjet: { start: 50, end: -38.4, dur: 3.4 },
      long: { start: 56, end: -18.0, dur: 2.7 }
    };

    function makeChips(n) {
      var geo = new THREE.TorusGeometry(1.0, 0.26, 6, 12, Math.PI * 1.6);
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
      hidden.position.set(0, -37.5, 0);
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
      var upper = plateMesh(58, 44, 6, UPPER_HOLE, 0x5ec8ff);
      upper.grp.position.y = 0;
      group.add(upper.grp);

      var lower = plateMesh(58, 44, 12, LOWER_HOLE, 0x3ddc86);
      lower.grp.position.y = -31;
      group.add(lower.grp);

      var cfg = Object.assign({}, kind === 'lnjet' ? LN_CFG : LONG_CFG, { driveGrain: drillGrain });
      var tap = buildTap(THREE, cfg);
      tap.group.position.y = TIMING[kind].start;
      group.add(tap.group);

      var chips = makeChips(24);
      group.add(chips.mesh);

      var labels = new THREE.Group();
      var labUpper = labelSprite(THREE, '상부 홀 (좁음)', '#5ec8ff');
      labUpper.scale.multiplyScalar(labelScale);
      labUpper.position.set(-33 * labelScale, 2.8, 0);
      labels.add(labUpper);
      var labLower = labelSprite(THREE, '하부 홀 (깊음)', '#3ddc86');
      labLower.scale.multiplyScalar(labelScale);
      labLower.position.set(-33 * labelScale, -28.2, 0);
      labels.add(labLower);
      var warn = labelSprite(THREE, '샹크 간섭 ✕', '#ff4a2c');
      warn.scale.multiplyScalar(labelScale);
      warn.position.set(17 * labelScale, 9, 0);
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

    var mode = 'lnjet';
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
      var dist = Math.max(distV, distH) * (mode === 'compare' ? 1.13 : 1.09);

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
      replay();
      if (next === 'compare') setStatus('좌 · 이시하시 LNJET 통과 / 우 · 일반 롱생크 간섭', '');
      updateButtons();
    }

    function updateButtons() {
      var map = { lnjet: 'lnjModeLnjet', long: 'lnjModeLong', compare: 'lnjModeCompare' };
      Object.keys(map).forEach(function (k) {
        var b = document.getElementById(map[k]);
        if (!b) return;
        var on = k === mode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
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
      setStatus('진입 중… 탭이 하부 홀로 내려갑니다', '');
    }

    function stepChips(ch, dt, emit) {
      var dummy = ch.dummy;
      for (var i = 0; i < ch.n; i++) {
        var it = ch.items[i];
        if (!it.active) {
          if (emit) spawnAt(ch, i);
          else {
            dummy.position.set(0, -37.5, 0);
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
        if (it.p.y < -66 || it.life > 3.4) {
          it.active = false;
          dummy.position.set(0, -37.5, 0);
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
      var rad = Math.random() * 2.6;
      it.p.set(Math.cos(ang) * rad, -37.4, Math.sin(ang) * rad);
      it.v.set(
        Math.cos(ang) * (0.5 + Math.random() * 1.2),
        -5 - Math.random() * 5,
        Math.sin(ang) * (0.5 + Math.random() * 1.2)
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
    var bLn = document.getElementById('lnjModeLnjet');
    var bLong = document.getElementById('lnjModeLong');
    var bCmp = document.getElementById('lnjModeCompare');
    var bReplay = document.getElementById('lnjReplay');
    if (bLn) bLn.addEventListener('click', function () { layout('lnjet'); });
    if (bLong) bLong.addEventListener('click', function () { layout('long'); });
    if (bCmp) bCmp.addEventListener('click', function () { layout('compare'); });
    if (bReplay)
      bReplay.addEventListener('click', function () {
        resetAssembly(lnjet);
        resetAssembly(longTap);
        playing = true;
        setStatus('진입 중… 탭이 하부 홀로 내려갑니다', '');
      });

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
    layout('lnjet');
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
          replay();
        }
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

  var heroApi = null;
  var heroLoading = false;
  var lnjetApi = null;
  var lnjetLoading = false;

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
})();
