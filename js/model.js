/* ==========================================================================
   FSM Simulator — model.js
   Parsing & validasi definisi formal mesin (Q, Σ, δ, q0, F).
   Menghasilkan objek "machine" yang dipakai oleh layout, graph, dan simulator.
   ========================================================================== */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  /* Simbol-simbol yang dikenali sebagai epsilon / lambda. */
  var EPSILON_TOKENS = ['ε', 'ϵ', 'ɛ', 'λ', 'eps', 'epsilon', 'lambda', '@'];

  /* Kunci internal untuk transisi epsilon (tidak mungkin bentrok dengan simbol asli). */
  var EPS_KEY = '\u0000eps\u0000';
  FSM.EPS_KEY = EPS_KEY;
  FSM.EPSILON_DISPLAY = 'ε';

  function trim(value) {
    return String(value === null || value === undefined ? '' : value).trim();
  }

  function isEpsilon(token) {
    var t = trim(token);
    if (!t) return false;
    var lower = t.toLowerCase();
    for (var i = 0; i < EPSILON_TOKENS.length; i++) {
      if (t === EPSILON_TOKENS[i] || lower === EPSILON_TOKENS[i]) return true;
    }
    return false;
  }
  FSM.isEpsilon = isEpsilon;

  /* Memecah daftar dipisah koma / titik-koma / baris baru.
     Jika tidak ada pemisah tersebut, spasi dipakai sebagai pemisah. */
  function splitList(text) {
    var raw = trim(text);
    if (!raw) return [];
    var parts = /[,\n;]/.test(raw) ? raw.split(/[,\n;]+/) : raw.split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = trim(parts[i]);
      if (p) out.push(p);
    }
    return out;
  }
  FSM.splitList = splitList;

  /* ----------------------------------------------------------------------
     Parsing baris transisi
     Bentuk yang diterima:
       q0, a -> q1
       q0,a->q1, q2
       q0 a -> q1                (pemisah spasi)
       s0, eps -> s1             (epsilon)
     ---------------------------------------------------------------------- */
  function parseTransitions(text) {
    var result = { rows: [], errors: [] };
    var lines = String(text || '').split(/\r?\n|;/);

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/#.*$/, '').trim();
      if (!line) continue;

      var norm = line.replace(/-->|==>|→|⟶|⇒|=>|->/g, '->');
      var arrowAt = norm.indexOf('->');
      if (arrowAt < 0) {
        result.errors.push('Transisi "' + line + '" tidak valid: tanda "->" tidak ditemukan.');
        continue;
      }

      var lhs = norm.slice(0, arrowAt).trim();
      var rhs = norm.slice(arrowAt + 2).trim();
      if (!lhs || !rhs) {
        result.errors.push('Transisi "' + line + '" tidak valid: state asal atau tujuan kosong.');
        continue;
      }

      var from;
      var symbol;
      if (lhs.indexOf(',') >= 0) {
        var left = lhs.split(',');
        from = trim(left[0]);
        symbol = trim(left.slice(1).join(','));
      } else {
        var leftTokens = lhs.split(/\s+/);
        from = leftTokens[0];
        symbol = trim(leftTokens.slice(1).join(' '));
      }

      if (!from) {
        result.errors.push('Transisi "' + line + '" tidak valid: state asal kosong.');
        continue;
      }
      if (!symbol) {
        result.errors.push('Transisi "' + line + '" tidak valid: simbol input kosong. Gunakan ε untuk transisi epsilon.');
        continue;
      }

      var targets = [];
      var rawTargets = rhs.split(',');
      for (var j = 0; j < rawTargets.length; j++) {
        var t = trim(rawTargets[j]);
        if (t) targets.push(t);
      }
      if (!targets.length) {
        result.errors.push('Transisi "' + line + '" tidak valid: state tujuan kosong.');
        continue;
      }

      result.rows.push({ from: from, symbol: symbol, targets: targets, raw: line });
    }

    return result;
  }
  FSM.parseTransitions = parseTransitions;

  /* ----------------------------------------------------------------------
     build(raw) -> { ok, machine, errors[], warnings[] }
     raw = { states, initial, accepting, alphabet, transitions }
     ---------------------------------------------------------------------- */
  function build(raw) {
    raw = raw || {};
    var errors = [];
    var warnings = [];

    /* --- State --- */
    var states = [];
    var stateSeen = Object.create(null);
    splitList(raw.states).forEach(function (s) {
      if (stateSeen[s]) {
        errors.push('State "' + s + '" terdaftar lebih dari sekali pada himpunan state.');
        return;
      }
      stateSeen[s] = true;
      states.push(s);
    });
    if (!states.length) errors.push('Himpunan state tidak boleh kosong.');

    /* --- Alfabet --- */
    var alphabet = [];
    var alphabetSeen = Object.create(null);
    var alphabetRaw = splitList(raw.alphabet);
    alphabetRaw.forEach(function (sym) {
      if (isEpsilon(sym)) {
        errors.push('Alfabet tidak boleh memuat simbol epsilon ("' + sym + '"). Epsilon hanya ditulis pada fungsi transisi.');
        return;
      }
      if (alphabetSeen[sym]) {
        errors.push('Simbol "' + sym + '" terdaftar lebih dari sekali pada alfabet.');
        return;
      }
      alphabetSeen[sym] = true;
      alphabet.push(sym);
    });
    if (!alphabetRaw.length) errors.push('Alfabet (himpunan simbol input) tidak boleh kosong.');

    /* --- State awal --- */
    var initialState = trim(raw.initial);
    if (!initialState) errors.push('State awal harus diisi.');
    else if (!stateSeen[initialState]) {
      errors.push('State awal "' + initialState + '" tidak terdapat pada himpunan state.');
    }

    /* --- State akhir --- */
    var accepting = [];
    splitList(raw.accepting).forEach(function (s) {
      if (!stateSeen[s]) {
        errors.push('State akhir "' + s + '" tidak terdapat pada himpunan state.');
        return;
      }
      if (accepting.indexOf(s) < 0) accepting.push(s);
    });

    /* --- Transisi --- */
    var parsed = parseTransitions(raw.transitions);
    parsed.errors.forEach(function (e) { errors.push(e); });

    var transitions = [];
    var transitionIdByKey = Object.create(null);
    var transitionByKey = Object.create(null);
    var counter = 0;
    var hasEpsilon = false;

    parsed.rows.forEach(function (row) {
      if (!stateSeen[row.from]) {
        errors.push('Transisi "' + row.raw + '": state asal "' + row.from + '" belum terdaftar pada himpunan state.');
      }

      var symbol = null; /* null berarti epsilon */
      if (isEpsilon(row.symbol)) {
        hasEpsilon = true;
      } else {
        symbol = row.symbol;
        if (!alphabetSeen[symbol]) {
          errors.push('Transisi "' + row.raw + '": simbol "' + symbol + '" belum terdaftar pada alfabet.');
        }
      }

      var symbolKey = symbol === null ? EPS_KEY : symbol;
      var symbolDisplay = symbol === null ? FSM.EPSILON_DISPLAY : symbol;

      row.targets.forEach(function (target) {
        if (!stateSeen[target]) {
          errors.push('Transisi "' + row.raw + '": state tujuan "' + target + '" belum terdaftar pada himpunan state.');
          return;
        }
        var key = row.from + '\u0000' + symbolKey + '\u0000' + target;
        if (transitionByKey[key]) return; /* duplikat diabaikan */

        var tr = {
          id: 't' + (counter++),
          key: key,
          from: row.from,
          to: target,
          symbol: symbol,
          symbolKey: symbolKey,
          symbolDisplay: symbolDisplay,
          isEpsilon: symbol === null
        };
        transitions.push(tr);
        transitionByKey[key] = tr;
        transitionIdByKey[key] = tr.id;
      });
    });

    if (errors.length) {
      return { ok: false, machine: null, errors: errors, warnings: warnings };
    }

    /* --- Tabel transisi δ --- */
    var delta = Object.create(null);
    transitions.forEach(function (tr) {
      if (!delta[tr.from]) delta[tr.from] = Object.create(null);
      if (!delta[tr.from][tr.symbolKey]) delta[tr.from][tr.symbolKey] = [];
      delta[tr.from][tr.symbolKey].push(tr.to);
    });

    var stateIndex = Object.create(null);
    states.forEach(function (s, i) { stateIndex[s] = i; });

    /* --- Determinisme --- */
    var deterministic = !hasEpsilon;
    if (deterministic) {
      outer:
      for (var si = 0; si < states.length; si++) {
        var row = delta[states[si]];
        if (!row) continue;
        for (var ai = 0; ai < alphabet.length; ai++) {
          var targets = row[alphabet[ai]];
          if (targets && targets.length > 1) { deterministic = false; break outer; }
        }
      }
    }

    /* --- Peringatan --- */
    var reachable = computeReachable(states, initialState, delta);
    var unreachable = states.filter(function (s) { return !reachable[s]; });
    if (unreachable.length) {
      warnings.push('State berikut tidak dapat dicapai dari state awal: ' + unreachable.join(', ') + '.');
    }

    if (!accepting.length) {
      warnings.push('Tidak ada state akhir yang didefinisikan, sehingga bahasa mesin ini kosong (semua string akan REJECTED).');
    }

    if (deterministic) {
      var incomplete = [];
      states.forEach(function (s) {
        alphabet.forEach(function (sym) {
          var row2 = delta[s];
          if (!row2 || !row2[sym] || !row2[sym].length) incomplete.push(s + '×' + sym);
        });
      });
      if (incomplete.length) {
        warnings.push('Mesin bersifat DFA tetapi transisi untuk ' + incomplete.slice(0, 6).join(', ') +
          (incomplete.length > 6 ? ', …' : '') + ' belum didefinisikan (DFA parsial). Simulasi akan berhenti pada state kosong.');
      }
    } else if (!hasEpsilon) {
      warnings.push('Mesin ini non-deterministik: terdapat state + simbol yang memiliki lebih dari satu tujuan.');
    }

    var machine = {
      states: states,
      stateIndex: stateIndex,
      initialState: initialState,
      accepting: accepting,
      acceptingSet: (function () {
        var set = Object.create(null);
        accepting.forEach(function (s) { set[s] = true; });
        return set;
      })(),
      alphabet: alphabet,
      transitions: transitions,
      delta: delta,
      transitionIdByKey: transitionIdByKey,
      hasEpsilon: hasEpsilon,
      isDeterministic: deterministic,
      type: deterministic ? 'DFA' : 'NFA',
      errors: [],
      warnings: warnings
    };

    return { ok: true, machine: machine, errors: [], warnings: warnings };
  }

  /* State yang dapat dicapai dari state awal (BFS, termasuk transisi epsilon). */
  function computeReachable(states, initialState, delta) {
    var seen = Object.create(null);
    if (!initialState || !delta) return seen;
    var queue = [initialState];
    seen[initialState] = true;
    while (queue.length) {
      var current = queue.shift();
      var row = delta[current];
      if (!row) continue;
      for (var sym in row) {
        var targets = row[sym];
        for (var i = 0; i < targets.length; i++) {
          if (!seen[targets[i]]) {
            seen[targets[i]] = true;
            queue.push(targets[i]);
          }
        }
      }
    }
    return seen;
  }

  /* Tujuan transisi langsung untuk satu state & satu simbol. */
  function targetsOf(machine, state, symbolKey) {
    var row = machine.delta[state];
    if (!row) return [];
    return row[symbolKey] || [];
  }
  FSM.targetsOf = targetsOf;

  /* ε-closure dari sekumpulan state.
     Mengembalikan { states:[...], usedIds:[...] } dengan urutan state stabil
     mengikuti urutan pada himpunan state mesin. */
  function epsilonClosure(machine, startStates) {
    var seen = Object.create(null);
    var stack = [];
    var usedIds = [];
    var seenUsed = Object.create(null);

    startStates.forEach(function (s) {
      if (!seen[s]) { seen[s] = true; stack.push(s); }
    });

    while (stack.length) {
      var current = stack.pop();
      var targets = targetsOf(machine, current, EPS_KEY);
      for (var i = 0; i < targets.length; i++) {
        var next = targets[i];
        var id = machine.transitionIdByKey[current + '\u0000' + EPS_KEY + '\u0000' + next];
        if (id && !seenUsed[id]) { seenUsed[id] = true; usedIds.push(id); }
        if (!seen[next]) { seen[next] = true; stack.push(next); }
      }
    }

    var states = machine.states.filter(function (s) { return !!seen[s]; });
    return { states: states, usedIds: usedIds };
  }
  FSM.epsilonClosure = epsilonClosure;

  /* Satu langkah: closure( move(activeStates, symbol) ) */
  function step(machine, activeStates, symbolKey) {
    var moved = [];
    var movedSeen = Object.create(null);
    var usedIds = [];

    activeStates.forEach(function (state) {
      var targets = targetsOf(machine, state, symbolKey);
      for (var i = 0; i < targets.length; i++) {
        var next = targets[i];
        var id = machine.transitionIdByKey[state + '\u0000' + symbolKey + '\u0000' + next];
        if (id && usedIds.indexOf(id) < 0) usedIds.push(id);
        if (!movedSeen[next]) { movedSeen[next] = true; moved.push(next); }
      }
    });

    var closure = epsilonClosure(machine, moved);
    return {
      states: closure.states,
      movedStates: machine.states.filter(function (s) { return !!movedSeen[s]; }),
      usedIds: usedIds.concat(closure.usedIds)
    };
  }
  FSM.step = step;

  FSM.model = {
    build: build,
    parseTransitions: parseTransitions,
    splitList: splitList,
    isEpsilon: isEpsilon
  };
})(window.FSM);
