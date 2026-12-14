/* ==========================================================================
   FSM Simulator — graph.js
   Renderer diagram berbasis SVG:
     - node lingkaran tunggal (state biasa) & lingkaran ganda (state akhir)
     - panah masuk ke state awal
     - panah transisi, self-loop, dan transisi berlawanan arah yang dipisah
     - label simbol gabungan (multi-simbol) yang mudah dibaca
     - drag node, zoom dengan scroll, pan dengan seret latar
     - API sorotan (highlight) state aktif & transisi yang dilalui
   ========================================================================== */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var VIEW_W = 900;
  var VIEW_H = 620;

  function createEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) el.setAttribute(key, attrs[key]);
      }
    }
    return el;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* Radius node menyesuaikan panjang nama state agar label tidak keluar lingkaran. */
  function radiusFor(label) {
    var estimate = String(label).length * 8.6 + 22;
    return clamp(estimate / 2 + 8, 25, 42);
  }

  function markerDefs() {
    var defs = createEl('defs');

    function marker(id, color) {
      var m = createEl('marker', {
        id: id,
        viewBox: '0 0 10 10',
        refX: '9.2',
        refY: '5',
        markerWidth: '7',
        markerHeight: '7',
        orient: 'auto'
      });
      m.appendChild(createEl('path', { d: 'M0.5,0.8 L9.6,5 L0.5,9.2 z', fill: color }));
      return m;
    }

    defs.appendChild(marker('arrow', '#64748b'));
    defs.appendChild(marker('arrow-active', '#ea580c'));
    return defs;
  }

  function Graph(svg) {
    this.svg = svg;
    this.machine = null;
    this.nodes = [];
    this.nodeById = Object.create(null);
    this.edges = [];
    this.nodeEls = Object.create(null);
    this.view = { k: 1, tx: 0, ty: 0 };
    this.drag = null;
    this.hoverId = null;

    this.svg.innerHTML = '';
    this.svg.appendChild(markerDefs());
    this.viewport = createEl('g', { class: 'viewport' });
    this.edgeLayer = createEl('g', { class: 'edge-layer' });
    this.nodeLayer = createEl('g', { class: 'node-layer' });
    this.viewport.appendChild(this.edgeLayer);
    this.viewport.appendChild(this.nodeLayer);
    this.svg.appendChild(this.viewport);

    this.bindEvents();
  }

  /* ------------------------------ Koordinat ------------------------------ */

  Graph.prototype.toUser = function (event) {
    var ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    var point = this.svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    var transformed = point.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  Graph.prototype.toWorld = function (event) {
    var user = this.toUser(event);
    return {
      x: (user.x - this.view.tx) / this.view.k,
      y: (user.y - this.view.ty) / this.view.k
    };
  };

  /* ------------------------------- Build -------------------------------- */

  Graph.prototype.setMachine = function (machine) {
    this.machine = machine;
    this.hoverId = null;

    this.nodes = machine.states.map(function (id) {
      return {
        id: id,
        r: radiusFor(id),
        isInitial: id === machine.initialState,
        isAccepting: !!machine.acceptingSet[id],
        x: 0,
        y: 0
      };
    });

    this.nodeById = Object.create(null);
    var self = this;
    this.nodes.forEach(function (n) { self.nodeById[n.id] = n; });

    if (!this.nodes.length) {
      this.edgeLayer.innerHTML = '';
      this.nodeLayer.innerHTML = '';
      this.edges = [];
      return;
    }

    var pairs = Object.create(null);
    machine.transitions.forEach(function (t) {
      pairs[t.from + '\u0000' + t.to] = true;
    });

    var linkList = machine.transitions.map(function (t) {
      return { source: t.from, target: t.to };
    });
    var positions = FSM.layout.compute(this.nodes, linkList);

    this.nodes.forEach(function (n) {
      var p = positions[n.id] || { x: 0, y: 0 };
      n.x = p.x;
      n.y = p.y;
    });

    this.buildEdges(pairs);
    this.render();
    this.fit();
  };

  /* Gabungkan transisi dengan pasangan state yang sama menjadi satu panah
     dengan label simbol gabungan (mis. "a, b"). */
  Graph.prototype.buildEdges = function (pairs) {
    var merged = Object.create(null);
    var order = [];

    this.machine.transitions.forEach(function (t) {
      var key = t.from + '\u0000' + t.to;
      if (!merged[key]) {
        merged[key] = {
          from: t.from,
          to: t.to,
          symbols: [],
          symbolSeen: Object.create(null),
          ids: [],
          hasReverse: !!pairs[t.to + '\u0000' + t.from] && t.from !== t.to,
          isSelfLoop: t.from === t.to
        };
        order.push(key);
      }
      var edge = merged[key];
      edge.ids.push(t.id);
      if (!edge.symbolSeen[t.symbolKey]) {
        edge.symbolSeen[t.symbolKey] = true;
        edge.symbols.push(t.symbolDisplay);
      }
    });

    var self = this;
    this.edges = order.map(function (key) {
      var edge = merged[key];
      edge.label = edge.symbols.join(', ');
      edge.nodeA = self.nodeById[edge.from];
      edge.nodeB = self.nodeById[edge.to];
      return edge;
    });
  };

  /* ------------------------------ Geometri ------------------------------ */

  /* Menentukan arah self-loop: menjauhi pusat tetangga node. */
  Graph.prototype.selfLoopAngle = function (node) {
    var dx = 0;
    var dy = 0;
    var self = this;
    this.nodes.forEach(function (other) {
      if (other.id === node.id) return;
      var ox = other.x - node.x;
      var oy = other.y - node.y;
      var len = Math.sqrt(ox * ox + oy * oy) || 1;
      dx -= ox / len;
      dy -= oy / len;
    });
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return -Math.PI / 2;
    return Math.atan2(dy, dx);
  };

  Graph.prototype.edgeGeometry = function (edge) {
    var a = edge.nodeA;
    var b = edge.nodeB;

    if (edge.isSelfLoop) {
      var angle = this.selfLoopAngle(a);
      var spread = 0.62;
      var r = a.r;
      var p1 = { x: a.x + r * Math.cos(angle - spread), y: a.y + r * Math.sin(angle - spread) };
      var p2 = { x: a.x + r * Math.cos(angle + spread), y: a.y + r * Math.sin(angle + spread) };
      var c1 = {
        x: a.x + r * 2.4 * Math.cos(angle - spread * 1.4),
        y: a.y + r * 2.4 * Math.sin(angle - spread * 1.4)
      };
      var c2 = {
        x: a.x + r * 2.4 * Math.cos(angle + spread * 1.4),
        y: a.y + r * 2.4 * Math.sin(angle + spread * 1.4)
      };
      return {
        d: 'M' + p1.x + ',' + p1.y + ' C' + c1.x + ',' + c1.y + ' ' + c2.x + ',' + c2.y + ' ' + p2.x + ',' + p2.y,
        labelX: a.x + r * 2.15 * Math.cos(angle),
        labelY: a.y + r * 2.15 * Math.sin(angle)
      };
    }

    var vx = b.x - a.x;
    var vy = b.y - a.y;
    var len = Math.sqrt(vx * vx + vy * vy) || 1;
    var nx = -vy / len;
    var ny = vx / len;
    var offset = edge.hasReverse ? 28 : 0;

    var cx = (a.x + b.x) / 2 + nx * offset;
    var cy = (a.y + b.y) / 2 + ny * offset;

    var ax = cx - a.x;
    var ay = cy - a.y;
    var alen = Math.sqrt(ax * ax + ay * ay) || 1;
    var sx = a.x + (ax / alen) * (a.r + 2);
    var sy = a.y + (ay / alen) * (a.r + 2);

    var bx = cx - b.x;
    var by = cy - b.y;
    var blen = Math.sqrt(bx * bx + by * by) || 1;
    var ex = b.x + (bx / blen) * (b.r + 2);
    var ey = b.y + (by / blen) * (b.r + 2);

    /* Titik tengah kurva kuadratik pada t = 0.5 */
    var mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
    var my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
    var push = offset > 0 ? 12 : 13;

    return {
      d: 'M' + sx + ',' + sy + ' Q' + cx + ',' + cy + ' ' + ex + ',' + ey,
      labelX: mx + nx * push,
      labelY: my + ny * push
    };
  };

  /* ------------------------------- Render ------------------------------- */

  Graph.prototype.render = function () {
    var self = this;
    this.edgeLayer.innerHTML = '';
    this.nodeLayer.innerHTML = '';
    this.nodeEls = Object.create(null);

    this.edges.forEach(function (edge) {
      var group = createEl('g', { class: 'edge' });
      edge.pathEl = createEl('path', { class: 'edge-path' });
      edge.labelEl = createEl('text', { class: 'edge-label' });
      edge.labelEl.textContent = edge.label;
      group.appendChild(edge.pathEl);
      group.appendChild(edge.labelEl);
      edge.el = group;
      self.edgeLayer.appendChild(group);
      self.updateEdge(edge);
    });

    this.nodes.forEach(function (node) {
      var group = createEl('g', { class: 'node', 'data-id': node.id });
      group.appendChild(createEl('circle', { class: 'node__ring', r: node.r }));
      if (node.isAccepting) {
        group.appendChild(createEl('circle', { class: 'node__inner', r: node.r - 5 }));
      }
      var label = createEl('text', { class: 'node__label' });
      label.textContent = node.id;
      group.appendChild(label);

      if (node.isInitial) {
        var arrow = createEl('path', {
          class: 'initial-arrow',
          d: self.initialArrowPath(node)
        });
        self.edgeLayer.appendChild(arrow);
        node.initialArrowEl = arrow;
      }

      self.nodeLayer.appendChild(group);
      self.nodeEls[node.id] = group;
      self.updateNode(node);
    });
  };

  Graph.prototype.initialArrowPath = function (node) {
    var startX = node.x - node.r - 46;
    var endX = node.x - node.r - 6;
    return 'M' + startX + ',' + node.y + ' L' + endX + ',' + node.y;
  };

  Graph.prototype.updateNode = function (node) {
    var el = this.nodeEls[node.id];
    if (el) el.setAttribute('transform', 'translate(' + node.x + ',' + node.y + ')');
    if (node.initialArrowEl) node.initialArrowEl.setAttribute('d', this.initialArrowPath(node));
  };

  Graph.prototype.updateEdge = function (edge) {
    var geo = this.edgeGeometry(edge);
    edge.pathEl.setAttribute('d', geo.d);
    edge.labelEl.setAttribute('x', geo.labelX);
    edge.labelEl.setAttribute('y', geo.labelY);
  };

  Graph.prototype.refresh = function () {
    var self = this;
    this.nodes.forEach(function (n) { self.updateNode(n); });
    this.edges.forEach(function (e) { self.updateEdge(e); });
  };

  /* --------------------------- Sorotan state --------------------------- */

  Graph.prototype.setHighlight = function (activeStates, usedTransitionIds) {
    var activeSet = Object.create(null);
    (activeStates || []).forEach(function (s) { activeSet[s] = true; });

    var self = this;
    this.nodes.forEach(function (node) {
      var el = self.nodeEls[node.id];
      if (el) el.classList.toggle('is-active', !!activeSet[node.id]);
    });

    var usedSet = Object.create(null);
    (usedTransitionIds || []).forEach(function (id) { usedSet[id] = true; });

    this.edges.forEach(function (edge) {
      if (!edge.el) return;
      var active = false;
      for (var i = 0; i < edge.ids.length; i++) {
        if (usedSet[edge.ids[i]]) { active = true; break; }
      }
      edge.el.classList.toggle('is-active', active);
      /* Tampilkan panah aktif di atas panah lain. */
      if (active && edge.el.nextSibling) self.edgeLayer.appendChild(edge.el);
    });
  };

  Graph.prototype.clearHighlight = function () {
    this.setHighlight([], []);
  };

  /* ------------------------------ Viewport ------------------------------ */

  Graph.prototype.applyView = function () {
    this.viewport.setAttribute(
      'transform',
      'translate(' + this.view.tx + ',' + this.view.ty + ') scale(' + this.view.k + ')'
    );
  };

  Graph.prototype.contentBounds = function () {
    if (!this.nodes.length) return { minX: 0, minY: 0, maxX: VIEW_W, maxY: VIEW_H };
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    this.nodes.forEach(function (n) {
      var pad = n.r + 30;
      minX = Math.min(minX, n.x - pad);
      maxX = Math.max(maxX, n.x + pad);
      minY = Math.min(minY, n.y - pad);
      maxY = Math.max(maxY, n.y + pad);
    });
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  };

  Graph.prototype.fit = function () {
    if (!this.nodes.length) {
      this.view = { k: 1, tx: 0, ty: 0 };
      this.applyView();
      return;
    }
    var b = this.contentBounds();
    var pad = 46;
    var width = b.maxX - b.minX + pad * 2;
    var height = b.maxY - b.minY + pad * 2;
    var k = clamp(Math.min(VIEW_W / width, VIEW_H / height), 0.32, 1.45);
    var cx = (b.minX + b.maxX) / 2;
    var cy = (b.minY + b.maxY) / 2;

    this.view.k = k;
    this.view.tx = VIEW_W / 2 - cx * k;
    this.view.ty = VIEW_H / 2 - cy * k;
    this.applyView();
  };

  Graph.prototype.zoomBy = function (factor) {
    var center = { x: VIEW_W / 2, y: VIEW_H / 2 };
    this.zoomAt(center, factor);
  };

  Graph.prototype.zoomAt = function (userPoint, factor) {
    var oldK = this.view.k;
    var newK = clamp(oldK * factor, 0.25, 4.5);
    if (newK === oldK) return;
    var worldX = (userPoint.x - this.view.tx) / oldK;
    var worldY = (userPoint.y - this.view.ty) / oldK;
    this.view.k = newK;
    this.view.tx = userPoint.x - worldX * newK;
    this.view.ty = userPoint.y - worldY * newK;
    this.applyView();
  };

  Graph.prototype.relayout = function () {
    if (!this.machine || !this.nodes.length) return;
    var machine = this.machine;
    var linkList = machine.transitions.map(function (t) {
      return { source: t.from, target: t.to };
    });
    var positions = FSM.layout.compute(this.nodes, linkList);
    var self = this;
    this.nodes.forEach(function (n) {
      var p = positions[n.id] || { x: 0, y: 0 };
      n.x = p.x;
      n.y = p.y;
    });
    this.refresh();
    this.fit();
  };

  /* ------------------------------ Interaksi ------------------------------ */

  Graph.prototype.bindEvents = function () {
    var self = this;
    var svg = this.svg;

    svg.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      var nodeGroup = event.target.closest ? event.target.closest('.node') : null;
      var user = self.toUser(event);

      if (nodeGroup) {
        var node = self.nodeById[nodeGroup.getAttribute('data-id')];
        if (!node) return;
        var world = self.toWorld(event);
        self.drag = {
          type: 'node',
          id: node.id,
          offsetX: world.x - node.x,
          offsetY: world.y - node.y
        };
      } else {
        self.drag = {
          type: 'pan',
          startUser: user,
          tx: self.view.tx,
          ty: self.view.ty
        };
        svg.classList.add('is-panning');
      }

      if (svg.setPointerCapture) {
        try { svg.setPointerCapture(event.pointerId); } catch (err) { /* diabaikan */ }
      }
      event.preventDefault();
    });

    svg.addEventListener('pointermove', function (event) {
      if (!self.drag) return;

      if (self.drag.type === 'node') {
        var node = self.nodeById[self.drag.id];
        if (!node) return;
        var world = self.toWorld(event);
        node.x = world.x - self.drag.offsetX;
        node.y = world.y - self.drag.offsetY;
        self.updateNode(node);
        self.edges.forEach(function (edge) {
          if (edge.from === node.id || edge.to === node.id) self.updateEdge(edge);
        });
      } else {
        var user = self.toUser(event);
        self.view.tx = self.drag.tx + (user.x - self.drag.startUser.x);
        self.view.ty = self.drag.ty + (user.y - self.drag.startUser.y);
        self.applyView();
      }
      event.preventDefault();
    });

    function endDrag(event) {
      if (!self.drag) return;
      self.drag = null;
      svg.classList.remove('is-panning');
      if (svg.releasePointerCapture && event && event.pointerId !== undefined) {
        try { svg.releasePointerCapture(event.pointerId); } catch (err) { /* diabaikan */ }
      }
    }

    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    svg.addEventListener('wheel', function (event) {
      if (!self.nodes.length) return;
      event.preventDefault();
      var factor = Math.exp(-event.deltaY * 0.0016);
      self.zoomAt(self.toUser(event), factor);
    }, { passive: false });

    svg.addEventListener('dblclick', function (event) {
      if (event.target.closest && event.target.closest('.node')) return;
      self.fit();
    });
  };

  FSM.Graph = Graph;
})(window.FSM);
