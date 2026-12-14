/* ==========================================================================
   FSM Simulator — layout.js
   Tata letak otomatis node diagram (force-directed / Fruchterman-Reingold)
   dengan beberapa kali restart untuk memilih hasil paling rapi
   (jumlah persilangan tepi paling sedikit, node tidak bertumpuk).
   ========================================================================== */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  /* PRNG deterministik agar hasil tata letak selalu sama untuk mesin yang sama. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Hapus tepi ganda & self-loop (self-loop tidak berpengaruh pada gaya). */
  function uniquePairs(links, ids) {
    var seen = Object.create(null);
    var out = [];
    links.forEach(function (l) {
      if (l.source === l.target) return;
      if (!ids[l.source] || !ids[l.target]) return;
      var key = l.source < l.target ? l.source + '\u0000' + l.target : l.target + '\u0000' + l.source;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ source: l.source, target: l.target });
    });
    return out;
  }

  function initPositions(nodes, mode, radius, rand) {
    var pos = Object.create(null);
    var offset = mode === 0 ? 0 : rand() * Math.PI * 2;

    if (mode === 0 || mode % 3 === 2) {
      /* Lingkaran rapi (mode 0 selalu dipakai sebagai kandidat pertama). */
      nodes.forEach(function (nd, i) {
        var angle = -Math.PI / 2 + offset + (2 * Math.PI * i) / nodes.length;
        pos[nd.id] = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      });
      if (mode === 0) return pos;
      nodes.forEach(function (nd) {
        pos[nd.id].x += (rand() - 0.5) * radius * 0.35;
        pos[nd.id].y += (rand() - 0.5) * radius * 0.35;
      });
      return pos;
    }

    /* Sebaran acak merata pada piringan. */
    nodes.forEach(function (nd) {
      var angle = rand() * Math.PI * 2;
      var dist = radius * Math.sqrt(rand());
      pos[nd.id] = { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
    });
    return pos;
  }

  function relax(pos, nodes, links, ideal, iterations) {
    var n = nodes.length;
    var disp = Object.create(null);
    var temperature = ideal * 0.85;
    var cooling = temperature / (iterations + 1);
    var gravity = 0.028;
    var i;
    var j;

    for (var it = 0; it < iterations; it++) {
      for (i = 0; i < n; i++) disp[nodes[i].id] = { x: 0, y: 0 };

      /* Gaya tolak antar semua pasangan node. */
      for (i = 0; i < n; i++) {
        for (j = i + 1; j < n; j++) {
          var a = pos[nodes[i].id];
          var b = pos[nodes[j].id];
          var dx = a.x - b.x;
          var dy = a.y - b.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < 0.01) {
            dx = (i - j) * 0.7 + 0.37;
            dy = 0.53;
            d2 = dx * dx + dy * dy;
          }
          var d = Math.sqrt(d2);
          var force = (ideal * ideal) / d;
          var ux = dx / d;
          var uy = dy / d;
          disp[nodes[i].id].x += ux * force;
          disp[nodes[i].id].y += uy * force;
          disp[nodes[j].id].x -= ux * force;
          disp[nodes[j].id].y -= uy * force;
        }
      }

      /* Gaya tarik sepanjang tepi. */
      for (i = 0; i < links.length; i++) {
        var link = links[i];
        var pa = pos[link.source];
        var pb = pos[link.target];
        if (!pa || !pb) continue;
        var ex = pa.x - pb.x;
        var ey = pa.y - pb.y;
        var ed = Math.sqrt(ex * ex + ey * ey) || 0.01;
        var eforce = (ed * ed) / ideal;
        var eux = ex / ed;
        var euy = ey / ed;
        disp[link.source].x -= eux * eforce;
        disp[link.source].y -= euy * eforce;
        disp[link.target].x += eux * eforce;
        disp[link.target].y += euy * eforce;
      }

      /* Gravitasi lemah ke pusat agar komponen terpisah tidak menjauh. */
      for (i = 0; i < n; i++) {
        disp[nodes[i].id].x -= pos[nodes[i].id].x * gravity;
        disp[nodes[i].id].y -= pos[nodes[i].id].y * gravity;
      }

      /* Terapkan perpindahan dibatasi suhu (simulated annealing). */
      for (i = 0; i < n; i++) {
        var node = nodes[i];
        var point = pos[node.id];
        var move = disp[node.id];
        var len = Math.sqrt(move.x * move.x + move.y * move.y) || 1;
        var limited = Math.min(len, temperature);
        point.x += (move.x / len) * limited;
        point.y += (move.y / len) * limited;
      }

      temperature -= cooling;
      if (temperature < 0.4) temperature = 0.4;
    }

    return pos;
  }

  function segmentsCross(p1, p2, p3, p4) {
    function orient(a, b, c) {
      return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    }
    var d1 = orient(p3, p4, p1);
    var d2 = orient(p3, p4, p2);
    var d3 = orient(p1, p2, p3);
    var d4 = orient(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }

  /* Skor: makin kecil makin baik. */
  function scoreLayout(pos, links, ideal, minSeparation) {
    var score = 0;
    var ids = Object.keys(pos);
    var i;
    var j;

    var crosses = 0;
    for (i = 0; i < links.length; i++) {
      for (j = i + 1; j < links.length; j++) {
        var a = links[i];
        var b = links[j];
        if (a.source === b.source || a.source === b.target || a.target === b.source || a.target === b.target) continue;
        if (segmentsCross(pos[a.source], pos[a.target], pos[b.source], pos[b.target])) crosses++;
      }
    }
    score += crosses * 900;

    for (i = 0; i < links.length; i++) {
      var pa = pos[links[i].source];
      var pb = pos[links[i].target];
      var d = Math.sqrt((pa.x - pb.x) * (pa.x - pb.x) + (pa.y - pb.y) * (pa.y - pb.y));
      score += Math.abs(d - ideal) * 0.6;
    }

    for (i = 0; i < ids.length; i++) {
      for (j = i + 1; j < ids.length; j++) {
        var p1 = pos[ids[i]];
        var p2 = pos[ids[j]];
        var dist = Math.sqrt((p1.x - p2.x) * (p1.x - p2.x) + (p1.y - p2.y) * (p1.y - p2.y));
        if (dist < minSeparation) score += (minSeparation - dist) * 14;
      }
    }

    return score;
  }

  /* compute(nodes, links, options) -> { id: {x, y} } */
  function compute(nodes, links, options) {
    options = options || {};
    var positions = Object.create(null);
    if (!nodes.length) return positions;

    if (nodes.length === 1) {
      positions[nodes[0].id] = { x: 0, y: 0 };
      return positions;
    }

    var ideal = options.idealLength || 168;
    var iterations = options.iterations || 320;
    var restarts = options.restarts || (nodes.length <= 16 ? 14 : 6);
    var radius = options.radius || Math.max(ideal * 0.9, ideal * Math.sqrt(nodes.length) * 0.45);

    var ids = Object.create(null);
    nodes.forEach(function (nd) { ids[nd.id] = true; });
    var pairs = uniquePairs(links, ids);

    var best = null;
    for (var r = 0; r < restarts; r++) {
      var rand = mulberry32(9176 + r * 7919);
      var candidate = initPositions(nodes, r, radius, rand);
      relax(candidate, nodes, pairs, ideal, iterations);
      var score = scoreLayout(candidate, pairs, ideal, 84);
      if (!best || score < best.score) best = { score: score, pos: candidate };
    }

    nodes.forEach(function (nd) {
      positions[nd.id] = best.pos[nd.id];
    });

    return positions;
  }

  FSM.layout = { compute: compute };
})(window.FSM);
