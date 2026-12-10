// Abschnitte zwischen den Buchungen eines Tages – nur für die Anzeige.
// Gleiche Regeln wie die Tagesberechnung im Backend (getDayStats in timeEntriesController.js):
// Lücken Gehen → Kommen zählen ab GAP_MIN_MINUTES als Pause, Unterbrechungen darunter
// beenden den Arbeitsblock nicht.
export const GAP_MIN_MINUTES = 15;

const WORK_START = ['clock_in', 'break_end'];
const WORK_END = ['break_start', 'clock_out'];

function intervalKind(from, to) {
  if (WORK_START.includes(from) && WORK_END.includes(to)) return 'work';
  if (from === 'break_start' && to === 'break_end') return 'break';
  if (from === 'clock_out' && to === 'clock_in') return 'gap';
  return null; // unvollständige oder doppelte Buchung – kein Abschnitt
}

// entries: nach Zeit sortiert. Liefert je Buchung den Abschnitt bis zur nächsten (oder null)
// und eine Zusammenfassung für die Pausenprüfung.
export function dayTimeline(entries) {
  const intervals = [];
  let breakMs = 0;
  let gapMs = 0;
  let longestMs = 0;
  let blockMs = 0;
  let lastWorkEnd = null;

  for (let i = 0; i < entries.length - 1; i++) {
    const from = entries[i];
    const to = entries[i + 1];
    const kind = intervalKind(from.entry_type, to.entry_type);
    const start = new Date(from.timestamp);
    const end = new Date(to.timestamp);
    const ms = end - start;
    const minutes = Math.round(ms / 60000);

    if (kind === 'work') {
      const sinceLast = lastWorkEnd ? (start - lastWorkEnd) / 60000 : Infinity;
      blockMs = sinceLast < GAP_MIN_MINUTES ? blockMs + ms : ms;
      longestMs = Math.max(longestMs, blockMs);
      lastWorkEnd = end;
    } else if (kind === 'break') {
      breakMs += ms;
    } else if (kind === 'gap' && ms / 60000 >= GAP_MIN_MINUTES) {
      gapMs += ms;
    }

    intervals.push(kind ? { kind, minutes, short: kind !== 'work' && ms / 60000 < GAP_MIN_MINUTES } : null);
  }

  return {
    intervals,
    breakMinutes: Math.round(breakMs / 60000),
    gapMinutes: Math.round(gapMs / 60000),
    longestBlockMinutes: Math.round(longestMs / 60000),
    hasWork: longestMs > 0
  };
}
