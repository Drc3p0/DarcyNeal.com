/*
 * js/field.js  (home page only)
 *
 * Field-line background behind the hero: horizontal contour lines drawn on a
 * canvas, warped by smooth 3D simplex noise so they drift like an organic
 * field. The cursor (or a slow phantom source when idle) parts the lines,
 * adds a radiating ripple, and wakes the collage tiles from grayscale to
 * color by proximity. Links and buttons switch the ripple to a finer grain.
 *
 * Respects prefers-reduced-motion (one static frame, tiles in color), pauses
 * when the hero scrolls out of view, and drops to 1x rendering if frames
 * run slow for a couple of seconds. Reads --line-rgb / --line-base from the
 * theme every frame, so the dark/light toggle just works.
 */
(function () {
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('field');
  var collage = document.getElementById('collage');
  var textEl = document.querySelector('.hero-copy');
  if (!stage || !canvas || !canvas.getContext || !textEl) return;
  var ctx = canvas.getContext('2d');
  var root = document.documentElement;
  var tiles = Array.prototype.slice.call(document.querySelectorAll('.tile'));
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var pointer = null, lastMove = -1e9, overControl = false;
  var src = { x: -9999, y: -9999 };        // smoothed field source, stage coords
  var energy = 0, digital = 0;
  var tileS = tiles.map(function () { return 0; });

  addEventListener('pointermove', function (e) {
    pointer = { x: e.clientX, y: e.clientY }; lastMove = performance.now();
    overControl = !!(e.target.closest && e.target.closest('a, button'));
  }, { passive: true });
  addEventListener('pointerdown', function (e) { pointer = { x: e.clientX, y: e.clientY }; lastMove = performance.now(); }, { passive: true });

  function css(n) { return getComputedStyle(root).getPropertyValue(n).trim(); }

  var W = 0, H = 0, dprCap = 2;
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  size(); addEventListener('resize', function () { size(); if (reduce) draw(0); });

  // Smooth 3D simplex noise (after Stefan Gustavson, public domain).
  var noise3 = (function () {
    var grad = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
    var p = [], perm = new Array(512), seed = 7;
    for (var i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { seed = (seed * 16807) % 2147483647; var j = seed % (i + 1); var tmp = p[i]; p[i] = p[j]; p[j] = tmp; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    var F3 = 1 / 3, G3 = 1 / 6;
    return function (x, y, z) {
      var s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
      var t = (i + j + k) * G3, x0 = x - i + t, y0 = y - j + t, z0 = z - k + t, i1, j1, k1, i2, j2, k2;
      if (x0 >= y0) { if (y0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=1;k2=0; } else if (x0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=0;k2=1; } else { i1=0;j1=0;k1=1;i2=1;j2=0;k2=1; } }
      else { if (y0 < z0) { i1=0;j1=0;k1=1;i2=0;j2=1;k2=1; } else if (x0 < z0) { i1=0;j1=1;k1=0;i2=0;j2=1;k2=1; } else { i1=0;j1=1;k1=0;i2=1;j2=1;k2=0; } }
      var x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3, x2 = x0 - i2 + 2*G3, y2 = y0 - j2 + 2*G3, z2 = z0 - k2 + 2*G3, x3 = x0 - 1 + 3*G3, y3 = y0 - 1 + 3*G3, z3 = z0 - 1 + 3*G3;
      var ii = i & 255, jj = j & 255, kk = k & 255, n = 0, tt, g;
      tt = 0.6 - x0*x0 - y0*y0 - z0*z0; if (tt > 0) { g = grad[perm[ii+perm[jj+perm[kk]]] % 12]; tt *= tt; n += tt*tt*(g[0]*x0+g[1]*y0+g[2]*z0); }
      tt = 0.6 - x1*x1 - y1*y1 - z1*z1; if (tt > 0) { g = grad[perm[ii+i1+perm[jj+j1+perm[kk+k1]]] % 12]; tt *= tt; n += tt*tt*(g[0]*x1+g[1]*y1+g[2]*z1); }
      tt = 0.6 - x2*x2 - y2*y2 - z2*z2; if (tt > 0) { g = grad[perm[ii+i2+perm[jj+j2+perm[kk+k2]]] % 12]; tt *= tt; n += tt*tt*(g[0]*x2+g[1]*y2+g[2]*z2); }
      tt = 0.6 - x3*x3 - y3*y3 - z3*z3; if (tt > 0) { g = grad[perm[ii+1+perm[jj+1+perm[kk+1]]] % 12]; tt *= tt; n += tt*tt*(g[0]*x3+g[1]*y3+g[2]*z3); }
      return 32 * n;   // roughly -1..1
    };
  })();

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    var rgb = css('--line-rgb') || '206, 230, 204', base = parseFloat(css('--line-base')) || 0.13;
    var wide = W > 900;
    var gap = W < 600 ? 15 : 17;
    var n = Math.ceil(H / gap) + 4;
    var reach = Math.max(140, Math.min(W, H) * 0.26);
    var step = 4;
    var T = t * 0.001;

    var lin = ctx.createLinearGradient(0, 0, W, 0);
    lin.addColorStop(0, 'rgba(' + rgb + ',' + (base * (wide ? 0.35 : 0.7)) + ')');
    lin.addColorStop(wide ? 0.45 : 0.5, 'rgba(' + rgb + ',' + (base * 0.9) + ')');
    lin.addColorStop(1, 'rgba(' + rgb + ',' + (base * 1.3) + ')');
    var rad = ctx.createRadialGradient(src.x, src.y, 0, src.x, src.y, reach * 1.6);
    rad.addColorStop(0, 'rgba(' + rgb + ',' + (0.7 * energy) + ')');
    rad.addColorStop(0.45, 'rgba(' + rgb + ',' + (0.22 * energy) + ')');
    rad.addColorStop(1, 'rgba(' + rgb + ',0)');

    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var lines = [];
    for (var i = -2; i < n; i++) {
      var y0 = i * gap;
      var dyRow = y0 - src.y;
      var pts = [];
      for (var x = -12; x <= W + 12; x += step) {
        // Neighbouring lines sample neighbouring noise, so they flow together like contours.
        var big = noise3(x * 0.0016, i * 0.075, T * 0.06) * 30;
        var mid = noise3(x * 0.0045 + 40, i * 0.16, T * 0.11) * 9;
        var fine = noise3(x * 0.014 + 90, i * 0.4, T * 0.22) * 2.2;
        var dx = x - src.x;
        var g = Math.exp(-(dx * dx + dyRow * dyRow) / (2 * reach * reach)) * energy;
        var push = (dyRow >= 0 ? 1 : -1) * g * gap * 1.5;
        // A ripple radiating from the source, warped by noise so it never looks mechanical.
        var ring = 0, grain = 0;
        if (g > 0.004) {
          var r = Math.hypot(dx, dyRow);
          ring = Math.sin(r * 0.055 - T * 7 + noise3(x * 0.01, i * 0.2, T * 0.5) * 2.5) * g * 5 * (1 - digital);
          // Over links and buttons: fast, fine grain instead of the smooth ripple.
          if (digital > 0.01) grain = noise3(x * 0.06, i * 0.9, T * 6) * g * 7 * digital;
        }
        pts.push(x, y0 + big + mid + fine + push + ring + grain);
      }
      var w = 0.6 + 0.9 * (0.5 + 0.5 * noise3(i * 0.21, 3.7, T * 0.05));
      lines.push({ pts: pts, w: w, near: Math.abs(dyRow) < reach * 2.2 });
    }

    function trace(pts) {
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (var k = 2; k < pts.length - 2; k += 2) {
        var mx = (pts[k] + pts[k + 2]) / 2, my = (pts[k + 1] + pts[k + 3]) / 2;
        ctx.quadraticCurveTo(pts[k], pts[k + 1], mx, my);
      }
      ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
    }
    ctx.strokeStyle = lin;
    lines.forEach(function (l) { ctx.lineWidth = l.w; ctx.globalAlpha = Math.min(1, 0.45 + l.w * 0.55); trace(l.pts); ctx.stroke(); });
    ctx.globalAlpha = 1;
    if (energy > 0.01) { ctx.strokeStyle = rad; lines.forEach(function (l) { if (!l.near) return; ctx.lineWidth = l.w + 0.2; trace(l.pts); ctx.stroke(); }); }

    // Clear a soft pocket behind the intro text so it stays easy to read.
    var tb = textEl.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    var cx = tb.left - sb.left + tb.width * 0.45, cy = tb.top - sb.top + tb.height * 0.6;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, (tb.height * 0.62) / (tb.width * 0.62));
    var pocket = ctx.createRadialGradient(0, 0, 0, 0, 0, tb.width * 0.62);
    pocket.addColorStop(0, 'rgba(0,0,0,0.78)'); pocket.addColorStop(0.6, 'rgba(0,0,0,0.55)'); pocket.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = pocket;
    ctx.fillRect(-tb.width, -tb.width, tb.width * 2, tb.width * 2);
    ctx.restore(); ctx.globalCompositeOperation = 'source-over';

    // Fade the lines out at the bottom edge so the next section starts clean.
    var fade = ctx.createLinearGradient(0, H - 140, 0, H);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade; ctx.fillRect(0, H - 140, W, 140);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Adaptive quality: if frames run slow for a couple of seconds, render at 1x.
  var lastT = 0, slow = 0;
  var visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      var was = visible; visible = e[0].isIntersecting;
      if (visible && !was && !reduce) requestAnimationFrame(frame);
    }).observe(stage);
  }

  function frame(t) {
    if (!visible) return;
    if (lastT) { var dt = t - lastT; slow = dt > 28 ? slow + 1 : Math.max(0, slow - 1); if (slow > 90 && dprCap > 1) { dprCap = 1; size(); } }
    lastT = t;
    var r = stage.getBoundingClientRect();
    var idle = !pointer || t - lastMove > 4000;
    var tx, ty, tEnergy;
    if (idle && collage) {
      // A phantom source wanders across the collage so the page is alive before anyone touches it.
      var c = collage.getBoundingClientRect();
      tx = c.left - r.left + c.width * (0.5 + 0.55 * Math.sin(t * 0.00023));
      ty = c.top - r.top + c.height * (0.5 + 0.5 * Math.sin(t * 0.00037 + 1.3));
      tEnergy = 0.75; overControl = false;
    } else {
      tx = pointer.x - r.left; ty = pointer.y - r.top;
      tEnergy = (ty > -100 && ty < H + 100) ? 1 : 0;
    }
    if (src.x < -9000) { src.x = tx; src.y = ty; }
    src.x += (tx - src.x) * 0.14; src.y += (ty - src.y) * 0.14;
    energy += (tEnergy - energy) * 0.06;
    digital += ((overControl ? 1 : 0) - digital) * 0.15;

    // Each tile wakes up by distance from the source to its center.
    tiles.forEach(function (el, k) {
      var b = el.getBoundingClientRect();
      var cx = b.left - r.left + b.width / 2, cy = b.top - r.top + b.height / 2;
      var d = Math.hypot(src.x - cx, src.y - cy);
      var reach = Math.max(b.width, b.height) * 1.1;
      var v = Math.max(0, 1 - d / reach); v = v * v * energy;
      tileS[k] += (v - tileS[k]) * 0.12;
      el.style.setProperty('--s', tileS[k].toFixed(3));
    });

    draw(t);
    if (!reduce) requestAnimationFrame(frame);
  }

  if (reduce) {
    tiles.forEach(function (el) { el.style.setProperty('--s', '1'); });
    draw(0);
  } else {
    requestAnimationFrame(frame);
  }
})();
