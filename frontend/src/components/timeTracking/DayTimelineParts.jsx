// Anzeige der Abschnitte zwischen den Buchungen eines Tages (Arbeit, Pause, abwesend)
// und der Werte, mit denen die Pausenprüfung rechnet. Berechnung: utils/dayTimeline.js

const INTERVAL_STYLES = {
  work: { label: 'Arbeit', bar: 'bg-green-500/60', text: 'text-gray-500 dark:text-gray-400' },
  break: { label: 'Pause', bar: 'bg-yellow-500/60', text: 'text-yellow-600 dark:text-yellow-500/80' },
  gap: { label: 'abwesend', bar: 'bg-gray-400/60', text: 'text-gray-500 dark:text-gray-400' }
};

function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${m.toString().padStart(2, '0')}`;
}

function intervalNote(interval) {
  if (interval.kind === 'break' && interval.short) return 'unter 15 min, der Block am Stück läuft weiter';
  if (interval.kind === 'gap') return interval.short ? 'unter 15 min, zählt nicht als Pause' : 'zählt als Pause';
  return null;
}

// Zeile zwischen zwei Buchungen; die Dauer steht unter der Uhrzeitspalte
export function IntervalLine({ interval }) {
  if (!interval) return null;
  const style = INTERVAL_STYLES[interval.kind];
  const note = intervalNote(interval);
  return (
    <div className={`flex items-center gap-3 px-3 text-xs ${style.text}`}>
      <span className="w-[5ch] flex justify-center text-sm">
        <span className={`w-0.5 h-4 rounded ${style.bar}`} />
      </span>
      <span>
        <span className="font-mono">{formatDuration(interval.minutes)}</span> {style.label}
        {note && <span className="text-gray-400 dark:text-gray-500"> – {note}</span>}
      </span>
    </div>
  );
}

// Fußzeile unter den Buchungen: längster Block und Pause für die Prüfung
export function TimelineSummary({ timeline }) {
  if (!timeline.hasWork) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 pt-2 mt-1 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
      <span>Längster Block am Stück: <strong className="text-gray-700 dark:text-gray-300">{formatDuration(timeline.longestBlockMinutes)}</strong></span>
      <span>
        Pause für die Prüfung: <strong className="text-gray-700 dark:text-gray-300">{formatDuration(timeline.breakMinutes + timeline.gapMinutes)}</strong>
        {timeline.gapMinutes > 0 && ` (${formatDuration(timeline.breakMinutes)} gestempelt + ${formatDuration(timeline.gapMinutes)} abwesend)`}
      </span>
    </div>
  );
}
