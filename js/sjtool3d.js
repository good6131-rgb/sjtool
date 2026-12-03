/*!
 * sjtool.kr — Three.js 3D upgrade (세진무역상사)
 *
 *  1) Hero showcase : procedural Ishihashi JET point tap (cobalt + TiN gold),
 *     slowly rotating, reacting to pointer parallax and drag.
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
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2;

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

  /* Studio environment drawn into a canvas — soft boxes, no external HDR. */
  function studioEnv(THREE, opts) {
    var o = opts || {};
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    var g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, o.top || '#221814');
    sky.addColorStop(0.48, o.mid || '#0b0808');
    sky.addColorStop(1, o.bottom || '#040303');
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 512);

    g.globalCompositeOperation = 'lighter';
    function soft(x, y, r, color) {
      var rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, color);
      rg.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.35)'));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    soft(250, 92, 210, 'rgba(255,252,246,0.98)');
    soft(760, 165, 150, 'rgba(255,232,200,0.80)');
    soft(95, 300, 210, 'rgba(239,67,35,0.72)');
    soft(540, 400, 230, 'rgba(255,150,90,0.34)');
    soft(900, 330, 170, 'rgba(150,190,255,0.28)');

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
    sp.scale.set(21, 5.25, 1);
    sp.renderOrder = 30;
    return sp;
  }

  /* ------------------------------------------------------------------ * (thread + flutes + shank + square drive)
   * ------------------------------------------------------------------ */

  function threadGeometry(THREE, cfg) {
    var threadR = cfg.threadR;
    var coreR = cfg.coreR;
    var threadLen = cfg.threadLen;
    var pitch = cfg.pitch;
    var tipLen = cfg.tipLen;
    var flutes = cfg.flutes;
    var fluteWidth = cfg.fluteWidth;
    var helix = cfg.helix;
    var segY = cfg.segY || 260;
    var segA = cfg.segA || 104;

    var pos = new Float32Array((segY + 1) * (segA + 1) * 3);
    var idx = [];
    var k = 0;

    for (var i = 0; i <= segY; i++) {
      var y = (threadLen * i) / segY;
      var taper = y < tipLen ? 0.26 + 0.74 * Math.pow(y / tipLen, 0.9) : 1;
      for (var j = 0; j <= segA; j++) {
        var phi = (TAU * (j % segA)) / segA;

        /* right-hand thread profile (sharp V, like a ground tap) */
        var t = (y / pitch + phi / TAU) % 1;
        if (t < 0) t += 1;
        var tri = 1 - Math.abs(2 * t - 1);

        var r = coreR + (threadR - coreR) * tri;

        /* flutes (spiral grooves) cut through thread and core */
        if (flutes > 0) {
          var dmin = Math.PI;
          for (var f = 0; f < flutes; f++) {
            var ang = (TAU * f) / flutes + y * helix;
            var d = Math.abs((((phi - ang + Math.PI) % TAU) + TAU) % TAU - Math.PI);
            if (d < dmin) dmin = d;
          }
          if (dmin < fluteWidth) {
            var m = Math.cos((dmin / fluteWidth) * Math.PI * 0.5);
            r -= coreR * 0.62 * m * m;
          }
        }

        r = Math.max(r * taper, 0.16);
        pos[k++] = Math.cos(phi) * r;
        pos[k++] = y;
        pos[k++] = Math.sin(phi) * r;
      }
    }

    var row = segA + 1;
    for (var a = 0; a < segY; a++) {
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
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function buildTap(THREE, cfg) {
    var o = Object.assign(
      {
        threadR: 4,
        coreR: 3.1,
        threadLen: 26,
        pitch: 1.7,
        tipLen: 3.4,
        flutes: 3,
        fluteWidth: 0.62,
        helix: 0.09,
        neckR: 0,
        neckLen: 0,
        shankR: 5,
        shankLen: 30,
        driveLen: 9,
        segY: 260,
        segA: 104,
        material: null,
        driveMaterial: null
      },
      cfg
    );

    var group = new THREE.Group();
    var mat = o.material;

    var thread = new THREE.Mesh(threadGeometry(THREE, o), mat);
    thread.name = 'thread';
    group.add(thread);

    var y0 = o.threadLen;
    var pts = [];
    function P(r, y) {
      pts.push(new THREE.Vector2(Math.max(r, 0.001), y));
    }

    if (o.neckLen > 0.5) {
      P(o.threadR * 0.94, y0);
      P(o.neckR * 1.45, y0 + 0.9);
      P(o.neckR, y0 + 1.9);
      P(o.neckR, y0 + o.neckLen - 1.1);
      P(o.shankR * 0.92, y0 + o.neckLen + 0.9);
      P(o.shankR, y0 + o.neckLen + 2.1);
    } else {
      P(o.threadR * 0.94, y0);
      P(o.shankR * 0.96, y0 + 0.9);
      P(o.shankR, y0 + 1.7);
    }

    var shankTop = y0 + o.neckLen + o.shankLen;

    /* chuck groove near the top of the shank */
    P(o.shankR, shankTop - 4.2);
    P(o.shankR * 0.8, shankTop - 3.4);
    P(o.shankR * 0.8, shankTop - 1.8);
    P(o.shankR, shankTop - 1.0);
    P(o.shankR, shankTop);
    P(o.shankR * 0.66, shankTop + 0.2);

    var body = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), mat);
    group.add(body);

    var driveW = o.shankR * 1.36;
    var drive = new THREE.Mesh(
      new THREE.BoxGeometry(driveW, o.driveLen, driveW),
      o.driveMaterial || mat
    );
    drive.position.y = shankTop + o.driveLen / 2;
    group.add(drive);

    return {
      group: group,
      threadLen: o.threadLen,
      shankTop: shankTop,
      total: shankTop + o.driveLen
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
    renderer.toneMappingExposure = 1.06;

    var scene = new THREE.Scene();
    scene.environment = studioEnv(THREE);
    scene.environmentIntensity = 1.2;

    var camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);

    var key = new THREE.DirectionalLight(0xfff4ea, 3.2);
    key.position.set(-60, 120, 90);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xff5a2f, 2.4);
    rim.position.set(-130, -20, -50);
    scene.add(rim);

    var fill = new THREE.DirectionalLight(0xffc07a, 1.3);
    fill.position.set(100, 20, 70);
    scene.add(fill);

    var front = new THREE.DirectionalLight(0xfff0e4, 1.5);
    front.position.set(20, 30, 140);
    scene.add(front);

    scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    scene.add(new THREE.HemisphereLight(0xbfd4ee, 0x241010, 1.35));

    /* warm glow behind the tap */
    var glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialTexture(THREE, [
          [0, 'rgba(255,96,54,0.50)'],
          [0.55, 'rgba(180,40,20,0.16)'],
          [1, 'rgba(0,0,0,0)']
        ]),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glow.scale.set(300, 300, 1);
    glow.position.set(0, -10, -150);
    scene.add(glow);

    var cobalt = new THREE.MeshStandardMaterial({
      color: 0xa3b4c6,
      metalness: 1,
      roughness: 0.24,
      envMapIntensity: 1.35
    });
    var gold = new THREE.MeshStandardMaterial({
      color: 0xd8a63a,
      metalness: 1,
      roughness: 0.2,
      envMapIntensity: 1.45
    });
    var dark = new THREE.MeshStandardMaterial({
      color: 0x2a3038,
      metalness: 0.9,
      roughness: 0.45,
      envMapIntensity: 0.9
    });

    var model = new THREE.Group();
    scene.add(model);

    var pivot = new THREE.Group();
    model.add(pivot);

    var main = buildTap(THREE, {
      material: cobalt,
      driveMaterial: dark,
      threadR: 4.7,
      coreR: 4.32,
      threadLen: 46,
      pitch: 1.15,
      tipLen: 3.0,
      flutes: 3,
      fluteWidth: 0.62,
      helix: 0.05,
      shankR: 4.35,
      shankLen: 34,
      driveLen: 10,
      segY: 400,
      segA: 128
    });
    main.group.position.set(-2, -main.total / 2, 0);
    main.group.rotation.z = 0.13;
    pivot.add(main.group);

    var side = buildTap(THREE, {
      material: gold,
      driveMaterial: dark,
      threadR: 3.3,
      coreR: 3.02,
      threadLen: 29,
      pitch: 1.15,
      tipLen: 2.6,
      flutes: 3,
      fluteWidth: 0.52,
      helix: 0.05,
      shankR: 4.1,
      shankLen: 31,
      driveLen: 9,
      segY: 280,
      segA: 104
    });
    side.group.position.set(31, -side.total / 2 + 16, -4);
    side.group.rotation.set(0.1, 0.7, -0.22);
    side.group.scale.setScalar(0.86);
    pivot.add(side.group);

    /* centre the content on the origin so it spins in place */
    var box = new THREE.Box3().setFromObject(pivot);
    var centre = box.getCenter(new THREE.Vector3());
    pivot.position.sub(centre);

    /* metal dust / cutting particles */
    var COUNT = 170;
    var pPos = new Float32Array(COUNT * 3);
    var pSeed = new Float32Array(COUNT);
    for (var i = 0; i < COUNT; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 190;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 210;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 130;
      pSeed[i] = Math.random() * TAU;
    }
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    var pMat = new THREE.PointsMaterial({
      color: 0xffc0a4,
      size: 1.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    var dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    /* camera framing */
    function fit() {
      var box = new THREE.Box3().setFromObject(model);
      var size = box.getSize(new THREE.Vector3());
      var centre = box.getCenter(new THREE.Vector3());
      var vFov = (camera.fov * Math.PI) / 180;
      var hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      var distV = size.y / 2 / Math.tan(vFov / 2);
      var distH = Math.max(size.x, size.z) / 2 / Math.tan(hFov / 2);
      var dist = Math.max(distV, distH) * 1.3;
      camera.position.set(centre.x, centre.y, centre.z + dist);
      camera.lookAt(centre);
      camera.near = Math.max(1, dist * 0.15);
      camera.far = dist * 4;
      camera.updateProjectionMatrix();
      diag.heroCam = { dist: Math.round(dist), size: size.toArray().map(function (n) { return Math.round(n); }) };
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
    var spin = 0;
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
        vel += (e.clientX - lastX) * 0.0026;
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
    var t0 = performance.now();

    addTick(function (dt) {
      if (!active) return;
      var now = performance.now();

      if (!dragging) {
        vel *= 0.94;
        spin += vel;
        if (!REDUCED) spin += dt * 0.22;
      }

      var targetTiltX = -0.06 - py * 0.12;
      var targetTiltY = px * 0.26;
      tiltX += (targetTiltX - tiltX) * Math.min(1, dt * 4);
      tiltY += (targetTiltY - tiltY) * Math.min(1, dt * 4);

      pivot.rotation.y = spin + tiltY;
      pivot.rotation.x = tiltX;

      if (!REDUCED) {
        var arr = pGeo.attributes.position.array;
        for (var i = 0; i < COUNT; i++) {
          arr[i * 3 + 1] += dt * (1.2 + (i % 5) * 0.5);
          arr[i * 3] += Math.sin(now * 0.0004 + pSeed[i]) * dt * 2.2;
          if (arr[i * 3 + 1] > 105) arr[i * 3 + 1] = -105;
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
    renderer.toneMappingExposure = 1.02;

    var scene = new THREE.Scene();
    scene.environment = studioEnv(THREE, {
      top: '#1c1411',
      mid: '#090606',
      bottom: '#030202'
    });
    scene.environmentIntensity = 1.15;

    var camera = new THREE.PerspectiveCamera(34, 1, 1, 6000);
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

    var key = new THREE.DirectionalLight(0xfff3e8, 3.0);
    key.position.set(-50, 100, 70);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xff5a2f, 2.6);
    rim.position.set(90, 40, -70);
    scene.add(rim);

    var fill = new THREE.DirectionalLight(0x9fdcff, 1.05);
    fill.position.set(70, -30, 80);
    scene.add(fill);

    scene.add(new THREE.AmbientLight(0xffffff, 0.34));

    /* materials */
    var plateMat = new THREE.MeshPhysicalMaterial({
      color: 0x9dc4dd,
      metalness: 0.25,
      roughness: 0.26,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      side: THREE.FrontSide,
      envMapIntensity: 1.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.25
    });
    var edgeMat = new THREE.LineBasicMaterial({ color: 0xa8c0d4, transparent: true, opacity: 0.38 });
    var tapMat = new THREE.MeshStandardMaterial({
      color: 0xa6b7c7,
      metalness: 1,
      roughness: 0.3,
      envMapIntensity: 1.3
    });
    var tapMatB = new THREE.MeshStandardMaterial({
      color: 0x93a3b2,
      metalness: 1,
      roughness: 0.36,
      envMapIntensity: 1.2
    });
    var chipMat = new THREE.MeshStandardMaterial({
      color: 0xe4edf6,
      metalness: 0.75,
      roughness: 0.4,
      emissive: 0x2b333d,
      emissiveIntensity: 1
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

      var rimMat = new THREE.MeshBasicMaterial({ color: rimColor === undefined ? GREEN : rimColor, transparent: true, opacity: 0.9 });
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
    var LOWER_HOLE = 3.9;

    /* tap configurations (mm) */
    var LN_CFG = {
      threadR: 3.6,
      coreR: 3.1,
      threadLen: 22,
      pitch: 1.5,
      tipLen: 3.2,
      flutes: 3,
      fluteWidth: 0.72,
      helix: 0.08,
      neckR: 2.1,
      neckLen: 23,
      shankR: 5.0,
      shankLen: 19,
      driveLen: 9,
      segY: 240,
      segA: 96
    };
    var LONG_CFG = {
      threadR: 3.6,
      coreR: 3.1,
      threadLen: 22,
      pitch: 1.5,
      tipLen: 3.2,
      flutes: 3,
      fluteWidth: 0.72,
      helix: 0.08,
      neckR: 0,
      neckLen: 0,
      shankR: 5.0,
      shankLen: 50,
      driveLen: 9,
      segY: 240,
      segA: 96
    };

    /* plate 1 top face y=+3 / plate 2 top face y=-25, bottom y=-37 */
    var TIMING = {
      lnjet: { start: 52, end: -38.6, dur: 3.4 },
      long: { start: 58, end: -19, dur: 2.7 }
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

    function makeAssembly(kind) {
      var group = new THREE.Group();
      var upper = plateMesh(58, 44, 6, UPPER_HOLE, 0x5ec8ff);
      upper.grp.position.y = 0;
      group.add(upper.grp);

      var lower = plateMesh(58, 44, 12, LOWER_HOLE, 0x3ddc86);
      lower.grp.position.y = -31;
      group.add(lower.grp);

      var cfg = Object.assign({ material: kind === 'lnjet' ? tapMat : tapMatB }, kind === 'lnjet' ? LN_CFG : LONG_CFG);
      var tap = buildTap(THREE, cfg);
      tap.group.position.y = TIMING[kind].start;
      group.add(tap.group);

      var chips = makeChips(24);
      group.add(chips.mesh);

      var labels = new THREE.Group();
      var labUpper = labelSprite(THREE, '상부 홀 (좁음)', '#5ec8ff');
      labUpper.position.set(-40, 1, 0);
      labels.add(labUpper);
      var labLower = labelSprite(THREE, '하부 홀 (깊음)', '#3ddc86');
      labLower.position.set(-40, -30, 0);
      labels.add(labLower);
      var warn = labelSprite(THREE, '샹크 간섭 ✕', '#ff4a2c');
      warn.position.set(17, 9, 0);
      warn.visible = false;
      labels.add(warn);
      group.add(labels);

      var asm = {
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
      return asm;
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

    var mode = 'lnjet';
    var userMoved = false;
    var playing = true;
    var clockT = 0;
    var visible = true;

    function easeInOut(p) {
      return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    }

    function fit(expand) {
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
      var distV = size.y / 2 / Math.tan(vFov / 2);
      var distH = diagXZ / 2 / Math.tan(hFov / 2);
      var dist = Math.max(distV, distH) * 1.12;
      var dir = new THREE.Vector3(0.5, 0.5, 1).normalize();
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
      controls.autoRotate = !REDUCED;
      fit();
      replay();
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
      clockT = 0;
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
            setStatus('네크 통과 → 하부 홀 태핑 · 칩 하방 배출', 'ok');
          } else {
            st.phase = 'blocked';
            st.t = 0;
            a.upper.rimMat.color.setHex(RED);
            if (a.warn) a.warn.visible = true;
            setStatus('상부 홀 간섭 — 하부 홀까지 도달하지 못함', 'bad');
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

    var t0 = performance.now();

    addTick(function (dt) {
      if (!visible) return;
      clockT += dt;

      if (playing) {
        if (lnjet.group.visible) stepAssembly(lnjet, dt);
        if (longTap.group.visible) stepAssembly(longTap, dt);
      }

      controls.update();
      renderer.render(scene, camera);
      diag.frames.lnjet++;
      if (diag.frames.lnjet % 90 === 0) {
        diag.lnjetDbg = {
          cam: camera.position.toArray().map(function (n) { return +n.toFixed(1); }),
          tgt: controls.target.toArray().map(function (n) { return +n.toFixed(1); }),
          near: +camera.near.toFixed(1),
          far: +camera.far.toFixed(1),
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
        clockT = 0;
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
      replay: replay
    };
  }

  /* ------------------------------------------------------------------ *
   * boot
   * ------------------------------------------------------------------ */

  var heroHost = document.getElementById('hero3d');
  var lnjetHost = document.getElementById('lnjetViewer');
  var showcase = document.querySelector('.hero-showcase');
  var scSwitch = document.getElementById('scSwitch');
  var heroPoster = document.getElementById('heroPoster');
  var heroApi = null;

  function setHeroView(view) {
    if (view === '3d' && !heroApi) view = 'poster';
    if (scSwitch) {
      var btns = scSwitch.querySelectorAll('[data-view]');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-view') === view;
        btns[i].classList.toggle('is-on', on);
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (heroHost) heroHost.hidden = view !== '3d';
    if (heroPoster) heroPoster.hidden = view === '3d';
    if (heroApi) heroApi.setActive(view === '3d');
    if (showcase) showcase.classList.toggle('is-3d', view === '3d');
  }

  if (scSwitch) {
    scSwitch.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-view]') : null;
      if (b) setHeroView(b.getAttribute('data-view'));
    });
  }

  if (heroHost) {
    /* The hero is always at the top of the page: boot it right away instead of
       waiting for an IntersectionObserver (which can stay silent inside an
       iframe or a pre-rendering browser). */
    loadThree()
      .then(function (THREE) {
        heroApi = createHero(THREE, heroHost);
        diag.hero = true;
        if (scSwitch) scSwitch.hidden = false;
        setHeroView('3d');
        if (showcase) showcase.classList.add('is-ready');
      })
      .catch(function (e) {
        diag.errors.push('hero-init: ' + (e && e.message ? e.message : e));
        if (scSwitch) scSwitch.hidden = true;
        if (heroHost) heroHost.hidden = true;
        if (heroPoster) heroPoster.hidden = false;
      });
  }

  if (lnjetHost) {
    onceVisible(document.getElementById('lnjet') || lnjetHost, function () {
      Promise.all([loadThree(), import('three/addons/controls/OrbitControls.js')])
        .then(function (res) {
          createLnjet(res[0], res[1].OrbitControls, lnjetHost);
          diag.lnjet = true;
        })
        .catch(function (e) {
          diag.errors.push('lnjet-init: ' + (e && e.message ? e.message : e));
          lnjetHost.hidden = true;
          var fb = document.getElementById('lnjetFallback');
          if (fb) fb.hidden = false;
          var tb = document.getElementById('lnjToolbar');
          if (tb) tb.hidden = true;
        });
    });
  }
})();
