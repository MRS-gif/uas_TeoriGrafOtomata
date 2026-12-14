/* ==========================================================================
   FSM Simulator — simulator.js
   Mesin simulasi langkah demi langkah untuk DFA maupun NFA.
   Mendukung:
     - ε-closure untuk NFA dengan transisi epsilon
     - himpunan state aktif (untuk DFA himpunan ini selalu berisi satu state)
     - riwayat langkah penuh (step trace) yang bisa dimajukan / dimundurkan
     - penjelasan status akhir ACCEPTED / REJECTED
   ========================================================================== */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  function formatStates(list) {
    if (!list || !list.length) return '∅';
    return '{' + list.join(', ') + '}';
  }
  FSM.formatStates = formatStates;

  /* ---------------------------------------------------------------------
     Memecah string uji menjadi daftar simbol (token).
     - Jika masukan memuat koma atau spasi, string dianggap sudah dipisah
       (berguna untuk simbol multi-karakter).
     - Jika tidak, dilakukan pencocokan terpanjang terhadap alfabet,
       sehingga string "aabb" pada Σ={a,b} otomatis terpecah per karakter.
     --------------------------------------------------------------------- */
  function tokenize(machine, raw) {
    var text = String(raw === null || raw === undefined ? '' : raw);
    if (!text.trim()) return { tokens: [], error: null };

    var alphabet = machine.alphabet.slice().sort(function (a, b) { return b.length - a.length; });
    var lookup = Object.create(null);
    alphabet.forEach(function (sym) { lookup[sym] = true; });

    var tokens = [];

    if (/[,\s]/.test(text.trim())) {
      var parts = text.trim().split(/[,\s]+/);
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!part) continue;
        if (!lookup[part]) {
          return {
            tokens: [],
            error: 'Simbol "' + part + '" (token ke-' + (i + 1) + ') tidak ada pada alfabet mesin (' +
              formatStates(machine.alphabet) + ').'
          };
        }
        tokens.push({ key: part, display: part });
      }
      return { tokens: tokens, error: null };
    }

    var position = 0;
    while (position < text.length) {
      var matched = null;
      for (var a = 0; a < alphabet.length; a++) {
        var candidate = alphabet[a];
        if (candidate && text.substr(position, candidate.length) === candidate) {
          matched = candidate;
          break;
        }
      }
      if (!matched) {
        return {
          tokens: [],
          error: 'Karakter "' + text.charAt(position) + '" pada indeks ' + position +
            ' tidak ada pada alfabet mesin (' + formatStates(machine.alphabet) + ').'
        };
      }
      tokens.push({ key: matched, display: matched });
      position += matched.length;
    }

    return { tokens: tokens, error: null };
  }
  FSM.tokenize = tokenize;

  /* --------------------------------------------------------------------- */

  function Simulator() {
    this.machine = null;
    this.input = '';
    this.tokens = [];
    this.error = null;
    this.history = [];
    this.cursor = 0;
  }

  Simulator.prototype.load = function (machine, input) {
    this.machine = machine;
    this.input = String(input === null || input === undefined ? '' : input);
    var result = tokenize(machine, this.input);
    this.tokens = result.tokens;
    this.error = result.error;
    this.reset();
    return this;
  };

  Simulator.prototype.reset = function () {
    var start = FSM.epsilonClosure(this.machine, [this.machine.initialState]);
    this.history = [{
      index: 0,
      states: start.states,
      usedIds: start.usedIds,
      symbolKey: null,
      symbolDisplay: null,
      fromStates: [],
      moveStates: start.states.slice(),
      note: start.usedIds.length
        ? 'ε-closure dari state awal ' + this.machine.initialState
        : 'Mulai dari state awal ' + this.machine.initialState
    }];
    this.cursor = 0;
    return this;
  };

  Simulator.prototype.current = function () {
    return this.history[this.cursor];
  };

  Simulator.prototype.canStepForward = function () {
    return !this.error && this.cursor < this.tokens.length;
  };

  Simulator.prototype.canStepBackward = function () {
    return this.cursor > 0;
  };

  Simulator.prototype.isFinished = function () {
    return !this.error && this.cursor >= this.tokens.length;
  };

  Simulator.prototype.stepForward = function () {
    if (!this.canStepForward()) return null;

    var token = this.tokens[this.cursor];
    var current = this.history[this.cursor];
    var result = FSM.step(this.machine, current.states, token.key);

    var closureOnly = result.states.filter(function (s) {
      return result.movedStates.indexOf(s) < 0;
    });

    var note;
    if (!current.states.length) {
      note = 'Tidak ada state aktif, tidak ada transisi yang dapat dilalui.';
    } else if (!result.movedStates.length) {
      note = 'Baca "' + token.display + '": tidak ada transisi dari ' + formatStates(current.states) +
        ' → himpunan state aktif menjadi kosong.';
    } else {
      note = 'Baca "' + token.display + '": ' + formatStates(current.states) + ' → ' +
        formatStates(result.movedStates);
      if (closureOnly.length) note += ', ε-closure → ' + formatStates(result.states);
    }

    var next = {
      index: this.cursor + 1,
      states: result.states,
      usedIds: result.usedIds,
      symbolKey: token.key,
      symbolDisplay: token.display,
      fromStates: current.states.slice(),
      moveStates: result.movedStates,
      note: note
    };

    /* Jika pengguna mundur lalu maju lagi, cabang riwayat lama dibuang. */
    this.history = this.history.slice(0, this.cursor + 1);
    this.history.push(next);
    this.cursor += 1;
    return next;
  };

  Simulator.prototype.stepBackward = function () {
    if (!this.canStepBackward()) return null;
    this.cursor -= 1;
    return this.current();
  };

  Simulator.prototype.jumpTo = function (index) {
    var target = Math.max(0, Math.min(index, this.history.length - 1));
    this.cursor = target;
    return this.current();
  };

  Simulator.prototype.runAll = function () {
    var guard = 0;
    while (this.canStepForward() && guard < 10000) {
      this.stepForward();
      guard += 1;
    }
    return this.status();
  };

  Simulator.prototype.activeStates = function () {
    var config = this.current();
    return config ? config.states : [];
  };

  Simulator.prototype.usedIds = function () {
    var config = this.current();
    return config ? config.usedIds : [];
  };

  Simulator.prototype.status = function () {
    if (this.error) {
      return { status: 'error', title: 'String Uji Tidak Valid', message: this.error };
    }

    var total = this.tokens.length;
    if (this.cursor < total) {
      if (this.cursor === 0) {
        return {
          status: 'running',
          title: 'Siap Dijalankan',
          message: 'String uji "' + this.input + '" terdiri dari ' + total + ' simbol. ' +
            'Gunakan Step Forward untuk maju satu langkah, atau Run All untuk menyelesaikan sekaligus.'
        };
      }
      return {
        status: 'running',
        title: 'Simulasi Berjalan',
        message: 'Sudah membaca ' + this.cursor + ' dari ' + total + ' simbol (' +
          formatStates(this.current().states) + '). Lanjutkan dengan Step Forward atau Run All.'
      };
    }

    var config = this.current();
    var active = config.states;
    var acceptingActive = active.filter(function (s) { return !!this.machine.acceptingSet[s]; }, this);
    var inputLabel = this.input.trim() === '' ? 'ε (string kosong)' : '"' + this.input + '"';

    if (!active.length) {
      return {
        status: 'rejected',
        title: 'REJECTED',
        message: 'Setelah membaca ' + inputLabel + ', himpunan state aktif kosong — tidak ada transisi ' +
          'yang dapat dilalui, sehingga string ditolak.'
      };
    }

    if (acceptingActive.length) {
      return {
        status: 'accepted',
        title: 'ACCEPTED',
        message: 'Setelah membaca seluruh ' + inputLabel + ', himpunan state aktif ' +
          formatStates(active) + ' memuat state akhir ' + formatStates(acceptingActive) + '.'
      };
    }

    return {
      status: 'rejected',
      title: 'REJECTED',
      message: 'Setelah membaca seluruh ' + inputLabel + ', himpunan state aktif ' +
        formatStates(active) + ' tidak memuat satupun state akhir dari ' +
        formatStates(this.machine.accepting) + '.'
    };
  };

  FSM.Simulator = Simulator;
})(window.FSM);
