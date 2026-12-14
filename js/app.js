/* ==========================================================================
   FSM Simulator — app.js
   Menghubungkan seluruh modul dengan antarmuka: form definisi mesin,
   diagram interaktif, dan panel simulator langkah demi langkah.
   ========================================================================== */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  var ANIMATION_DELAY = 420;

  var dom = {};
  var state = {
    machine: null,
    sim: null,
    graph: null,
    lastResult: null,
    dirty: false,
    animating: false,
    timer: null
  };

  function $(id) { return document.getElementById(id); }

  function cacheDom() {
    dom.states = $('statesInput');
    dom.initial = $('initialInput');
    dom.accepting = $('acceptingInput');
    dom.alphabet = $('alphabetInput');
    dom.transitions = $('transitionsInput');
    dom.buildBtn = $('buildBtn');
    dom.clearBtn = $('clearBtn');
    dom.messages = $('messages');
    dom.summary = $('machineSummary');

    dom.svg = $('diagramSvg');
    dom.diagramEmpty = $('diagramEmpty');
    dom.zoomInBtn = $('zoomInBtn');
    dom.zoomOutBtn = $('zoomOutBtn');
    dom.fitBtn = $('fitBtn');
    dom.relayoutBtn = $('relayoutBtn');

    dom.testString = $('testStringInput');
    dom.loadStringBtn = $('loadStringBtn');
    dom.startBtn = $('startBtn');
    dom.stepBackBtn = $('stepBackBtn');
    dom.stepForwardBtn = $('stepForwardBtn');
    dom.runAllBtn = $('runAllBtn');
    dom.animateCheckbox = $('animateCheckbox');
    dom.tape = $('tape');
    dom.traceBody = $('traceBody');
    dom.resultBanner = $('resultBanner');
    dom.stepCounter = $('stepCounter');

    dom.formInputs = [dom.states, dom.initial, dom.accepting, dom.alphabet, dom.transitions];
  }

  /* ------------------------------- Pesan ------------------------------- */

  function addMessage(kind, title, items) {
    var box = document.createElement('div');
    box.className = 'msg msg--' + kind;
    var strong = document.createElement('strong');
    strong.textContent = title;
    box.appendChild(strong);
    if (items && items.length) {
      var list = document.createElement('ul');
      items.forEach(function (text) {
        var li = document.createElement('li');
        li.textContent = text;
        list.appendChild(li);
      });
      box.appendChild(list);
    }
    dom.messages.appendChild(box);
  }

  function renderMessages() {
    dom.messages.innerHTML = '';
    var result = state.lastResult;
    if (!result) return;

    if (result.errors.length) {
      addMessage('error', 'Definisi mesin tidak valid (' + result.errors.length + ' masalah):', result.errors);
    } else if (state.machine) {
      addMessage('ok', 'Definisi mesin valid — diagram diperbarui.', []);
    }

    if (result.warnings.length) {
      addMessage('warn', 'Peringatan:', result.warnings);
    }

    if (state.dirty) {
      addMessage('info', 'Input berubah. Klik "Build / Render FSM" untuk menerapkan perubahan.', []);
    }
  }

  function setDirty(value) {
    state.dirty = value;
    renderMessages();
  }

  /* ------------------------------- Form -------------------------------- */

  function readForm() {
    return {
      states: dom.states.value,
      initial: dom.initial.value,
      accepting: dom.accepting.value,
      alphabet: dom.alphabet.value,
      transitions: dom.transitions.value
    };
  }

  function loadPreset(name) {
    var preset = FSM.presets[name];
    if (!preset) return;
    stopAnimation();
    dom.states.value = preset.form.states;
    dom.initial.value = preset.form.initial;
    dom.accepting.value = preset.form.accepting;
    dom.alphabet.value = preset.form.alphabet;
    dom.transitions.value = preset.form.transitions;
    dom.testString.value = preset.testString;
    state.lastResult = null;
    state.dirty = true;
    buildMachine();
  }

  function clearForm() {
    stopAnimation();
    dom.formInputs.forEach(function (input) { input.value = ''; });
    dom.testString.value = '';
    dom.messages.innerHTML = '';
    dom.summary.textContent = 'Belum ada mesin';
    state.machine = null;
    state.lastResult = null;
    state.sim = null;
    state.dirty = false;
    state.graph.setMachine({ states: [], transitions: [], initialState: '', acceptingSet: {} });
    dom.diagramEmpty.classList.remove('is-hidden');
    renderTape();
    renderTrace();
    renderResult();
    renderControls();
  }

  /* ------------------------------- Build ------------------------------- */

  function buildMachine() {
    stopAnimation();
    var result = FSM.model.build(readForm());
    state.lastResult = result;
    state.dirty = false;

    if (!result.ok) {
      state.machine = null;
      state.sim = null;
      state.graph.setMachine({ states: [], transitions: [], initialState: '', acceptingSet: {} });
      dom.diagramEmpty.classList.remove('is-hidden');
      dom.summary.textContent = 'Definisi tidak valid';
      renderMessages();
      renderTape();
      renderTrace();
      renderResult();
      renderControls();
      return;
    }

    state.machine = result.machine;
    dom.summary.textContent = describeMachine(result.machine);
    state.graph.setMachine(result.machine);
    dom.diagramEmpty.classList.add('is-hidden');
    renderMessages();
    resetSim(true);
  }

  function describeMachine(machine) {
    var parts = [];
    parts.push(machine.isDeterministic ? 'DFA' : (machine.hasEpsilon ? 'NFA (dengan ε)' : 'NFA'));
    parts.push(machine.states.length + ' state');
    parts.push(machine.alphabet.length + ' simbol');
    parts.push(machine.transitions.length + ' transisi');
    return parts.join(' · ');
  }

  /* ----------------------------- Simulator ----------------------------- */

  function resetSim(loadString) {
    if (!state.machine) return;
    stopAnimation();
    state.sim = new FSM.Simulator().load(state.machine, dom.testString.value);
    renderSimulation();
  }

  function reloadString() {
    resetSim(true);
  }

  function stepForward() {
    if (state.animating || !state.sim || !state.sim.canStepForward()) return;
    state.sim.stepForward();
    renderSimulation();
  }

  function stepBackward() {
    if (state.animating || !state.sim || !state.sim.canStepBackward()) return;
    state.sim.stepBackward();
    renderSimulation();
  }

  function stopAnimation() {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    state.animating = false;
  }

  function runAll() {
    if (!state.sim || state.sim.error || !state.sim.canStepForward()) {
      renderSimulation();
      return;
    }
    if (!dom.animateCheckbox.checked) {
      state.sim.runAll();
      renderSimulation();
      return;
    }

    stopAnimation();
    state.animating = true;
    renderControls();

    function tick() {
      if (!state.sim || !state.sim.canStepForward()) {
        state.timer = null;
        state.animating = false;
        renderSimulation();
        return;
      }
      state.sim.stepForward();
      renderSimulation();
      state.timer = setTimeout(tick, ANIMATION_DELAY);
    }
    tick();
  }

  function jumpTo(index) {
    if (!state.sim) return;
    stopAnimation();
    state.sim.jumpTo(index);
    renderSimulation();
  }

  /* ------------------------------- Render ------------------------------ */

  function renderSimulation() {
    if (!state.sim) {
      renderTape();
      renderTrace();
      renderResult();
      renderControls();
      state.graph.clearHighlight();
      return;
    }
    renderTape();
    renderTrace();
    renderResult();
    renderControls();
    state.graph.setHighlight(state.sim.activeStates(), state.sim.usedIds());
  }

  function renderTape() {
    dom.tape.innerHTML = '';
    if (!state.sim) {
      var idle = document.createElement('span');
      idle.className = 'tape__empty';
      idle.textContent = 'Tentukan mesin terlebih dahulu.';
      dom.tape.appendChild(idle);
      return;
    }

    var tokens = state.sim.tokens;
    var cursor = state.sim.cursor;

    if (!tokens.length) {
      var empty = document.createElement('span');
      empty.className = 'tape__empty';
      empty.textContent = 'String kosong (ε). Mesin langsung dievaluasi pada state awal.';
      dom.tape.appendChild(empty);
      return;
    }

    tokens.forEach(function (token, index) {
      var cell = document.createElement('div');
      cell.className = 'tape__cell';
      if (index < cursor) cell.classList.add('tape__cell--done');
      if (index === cursor) cell.classList.add('tape__cell--current');

      var idx = document.createElement('span');
      idx.className = 'tape__idx';
      idx.textContent = String(index);

      var sym = document.createElement('span');
      sym.className = 'tape__sym';
      sym.textContent = token.display;

      cell.appendChild(idx);
      cell.appendChild(sym);
      dom.tape.appendChild(cell);
    });

    var endCell = document.createElement('div');
    endCell.className = 'tape__cell tape__cell--end';
    if (cursor >= tokens.length) endCell.classList.add('tape__cell--current');
    var endIdx = document.createElement('span');
    endIdx.className = 'tape__idx';
    endIdx.textContent = String(tokens.length);
    var endSym = document.createElement('span');
    endSym.className = 'tape__sym';
    endSym.textContent = '⏹';
    endCell.appendChild(endIdx);
    endCell.appendChild(endSym);
    dom.tape.appendChild(endCell);
  }

  function renderTrace() {
    dom.traceBody.innerHTML = '';

    if (!state.sim) {
      var row = document.createElement('tr');
      var cell = document.createElement('td');
      cell.colSpan = 5;
      cell.className = 'trace-empty';
      cell.textContent = 'Riwayat langkah akan muncul setelah simulasi dimulai.';
      row.appendChild(cell);
      dom.traceBody.appendChild(row);
      return;
    }

    var machine = state.machine;
    var history = state.sim.history;
    var cursor = state.sim.cursor;

    history.forEach(function (config, index) {
      var tr = document.createElement('tr');
      if (index === cursor) tr.classList.add('is-current');
      if (index > cursor) tr.classList.add('is-future');
      tr.addEventListener('click', function () { jumpTo(index); });

      appendCell(tr, String(config.index), 'trace-num');
      appendCell(tr, config.symbolDisplay === null ? '—' : config.symbolDisplay);
      appendCell(tr, FSM.formatStates(config.states));

      var acceptingActive = config.states.filter(function (s) { return !!machine.acceptingSet[s]; });
      var acceptCell = document.createElement('td');
      if (acceptingActive.length) {
        acceptingActive.forEach(function (s) {
          var tag = document.createElement('span');
          tag.className = 'accept-tag';
          tag.textContent = s;
          acceptCell.appendChild(tag);
          acceptCell.appendChild(document.createTextNode(' '));
        });
      } else {
        acceptCell.textContent = '—';
      }
      tr.appendChild(acceptCell);

      var noteCell = document.createElement('td');
      noteCell.className = 'trace-note';
      noteCell.textContent = config.note;
      tr.appendChild(noteCell);

      dom.traceBody.appendChild(tr);
    });
  }

  function appendCell(row, text) {
    var cell = document.createElement('td');
    cell.textContent = text;
    row.appendChild(cell);
  }

  function renderResult() {
    var banner = dom.resultBanner;
    banner.className = 'result';

    if (!state.sim) {
      banner.classList.add('result--idle');
      setBanner('Siap', 'Tentukan mesin, lalu jalankan simulasi.');
      return;
    }

    var status = state.sim.status();
    banner.classList.add('result--' + status.status);
    setBanner(status.title, status.message);
  }

  function setBanner(title, message) {
    dom.resultBanner.innerHTML = '';
    var strong = document.createElement('strong');
    strong.className = 'result__title';
    strong.textContent = title;
    var span = document.createElement('span');
    span.className = 'result__text';
    span.textContent = message;
    dom.resultBanner.appendChild(strong);
    dom.resultBanner.appendChild(span);
  }

  function renderControls() {
    var sim = state.sim;
    var busy = state.animating;

    dom.startBtn.disabled = !sim || busy;
    dom.stepBackBtn.disabled = !sim || busy || !sim.canStepBackward();
    dom.stepForwardBtn.disabled = !sim || busy || !sim.canStepForward();
    dom.runAllBtn.disabled = !sim || busy || !sim.canStepForward();

    if (!sim) {
      dom.stepCounter.textContent = '—';
    } else {
      dom.stepCounter.textContent = 'Langkah ' + sim.cursor + ' / ' + sim.tokens.length;
    }
  }

  /* ------------------------------- Events ------------------------------ */

  function bindEvents() {
    dom.buildBtn.addEventListener('click', buildMachine);
    dom.clearBtn.addEventListener('click', clearForm);
    dom.loadStringBtn.addEventListener('click', reloadString);

    Array.prototype.forEach.call(document.querySelectorAll('.preset-btn'), function (btn) {
      btn.addEventListener('click', function () { loadPreset(btn.getAttribute('data-preset')); });
    });

    dom.formInputs.forEach(function (input) {
      input.addEventListener('input', function () { setDirty(true); });
    });

    dom.testString.addEventListener('input', function () {
      if (state.sim) reloadString();
    });

    dom.testString.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        runAll();
      }
    });

    dom.startBtn.addEventListener('click', function () { resetSim(true); });
    dom.stepForwardBtn.addEventListener('click', stepForward);
    dom.stepBackBtn.addEventListener('click', stepBackward);
    dom.runAllBtn.addEventListener('click', runAll);

    dom.zoomInBtn.addEventListener('click', function () { state.graph.zoomBy(1.2); });
    dom.zoomOutBtn.addEventListener('click', function () { state.graph.zoomBy(1 / 1.2); });
    dom.fitBtn.addEventListener('click', function () { state.graph.fit(); });
    dom.relayoutBtn.addEventListener('click', function () { state.graph.relayout(); });

    document.addEventListener('keydown', function (event) {
      var tag = (event.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepForward();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepBackward();
      } else if (event.key === 'r' || event.key === 'R') {
        resetSim(true);
      } else if (event.key === 'f' || event.key === 'F') {
        state.graph.fit();
      }
    });
  }

  function init() {
    cacheDom();
    state.graph = new FSM.Graph(dom.svg);
    bindEvents();
    loadPreset('dfa');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.FSM);
