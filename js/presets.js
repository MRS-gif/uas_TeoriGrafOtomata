/* FSM Simulator — Preset mesin siap pakai */
window.FSM = window.FSM || {};
(function (FSM) {
  'use strict';

  FSM.presets = {
    dfa: {
      label: 'DFA — jumlah kemunculan "a" genap',
      form: {
        states: 'q0, q1',
        initial: 'q0',
        accepting: 'q0',
        alphabet: 'a, b',
        transitions: [
          'q0, a -> q1',
          'q1, a -> q0',
          'q0, b -> q0',
          'q1, b -> q1'
        ].join('\n')
      },
      testString: 'aabb'
    },

    nfa: {
      label: 'NFA — string diakhiri "ab"',
      form: {
        states: 'q0, q1, q2',
        initial: 'q0',
        accepting: 'q2',
        alphabet: 'a, b',
        transitions: [
          'q0, a -> q0, q1',
          'q0, b -> q0',
          'q1, b -> q2'
        ].join('\n')
      },
      testString: 'aab'
    },

    enfa: {
      label: 'NFA dengan epsilon — bahasa a* ∪ b*',
      form: {
        states: 's0, s1, s2, s3',
        initial: 's0',
        accepting: 's3',
        alphabet: 'a, b',
        transitions: [
          's0, ε -> s1',
          's0, ε -> s2',
          's1, a -> s1',
          's2, b -> s2',
          's1, ε -> s3',
          's2, ε -> s3'
        ].join('\n')
      },
      testString: 'aa'
    }
  };

  FSM.presetNames = ['dfa', 'nfa', 'enfa'];
})(window.FSM);
