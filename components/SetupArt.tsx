import { cn } from '@/lib/utils';

/** Thirty videos, the ones in `lit` picked out. Decoration: the text beside it says the same. */
function Videos({ lit = [], className }: { lit?: number[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-6 gap-3', className)}>
      {Array.from({ length: 30 }, (_, i) => {
        const on = lit.indexOf(i);
        return (
          <span
            key={i}
            style={on < 0 ? undefined : { animationDelay: `${0.4 + on * 0.35}s` }}
            className={cn('relative aspect-video rounded-md bg-secondary', on < 0 ? 'opacity-55' : 'story scale-110 bg-primary')}
          >
            {/* How far into the video. */}
            <span className={cn('absolute inset-x-1.5 bottom-1.5 h-0.5 rounded-full', on < 0 ? 'bg-muted-foreground/30' : 'bg-primary-foreground/40')} />
            {on >= 0 && <span className="absolute bottom-1 size-1.5 rounded-full bg-moment-dot ring-2 ring-primary" style={{ left: `${25 + on * 20}%` }} />}
          </span>
        );
      })}
    </div>
  );
}

/** One of them answers a question, at 1:07. The words are those of the example project. */
function Answer() {
  return (
    <div className="relative w-full max-w-lg">
      <Videos className="absolute inset-x-0 top-1/2 -translate-y-1/2 scale-150 opacity-60" />
      <div className="relative space-y-4">
        <p className="story ml-auto w-fit rounded-xl bg-secondary px-4 py-2.5 shadow-lg">How does the spacecraft survive the heat?</p>
        <div className="story overflow-hidden rounded-xl border bg-card shadow-2xl" style={{ animationDelay: '0.45s' }}>
          <svg viewBox="0 0 480 230" className="block w-full bg-[#120b26]">
            <circle cx="60" cy="250" r="205" fill="#ff7a3d" />
            <circle cx="60" cy="250" r="180" fill="#ffa53d" />
            <circle cx="60" cy="250" r="150" fill="#ffd166" />
            {[[300, 34], [352, 92], [430, 48], [452, 150], [256, 70], [398, 196]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.6" fill="#efedfa" opacity=".6" />)}
            {/* The probe, behind its shield. */}
            <g transform="translate(335 108) rotate(-26)">
              <rect x="-6" y="-34" width="11" height="68" rx="4" fill="#f4f3fa" />
              <path d="M7 -20 38 -11V11L7 20Z" fill="#8d84b8" />
              <rect x="38" y="-8" width="26" height="16" rx="2" fill="#5f5b7a" />
              <path d="M20 -16 34 -44M20 16 34 44" stroke="#a98cff" strokeWidth="7" strokeLinecap="round" />
            </g>
            <g className="story" style={{ animationDelay: '2.5s' }}>
              <rect x="86" y="188" width="308" height="26" rx="4" fill="#000" opacity=".85" />
              <text x="240" y="205.5" textAnchor="middle" fontSize="13" fill="#fff" fontFamily="inherit">“carbon/carbon composite heat shield”</text>
            </g>
          </svg>
          <div className="relative mx-4 h-7">
            <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-border" />
            {/* 1:07 of 3:32. */}
            <span className="story-seek absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-moment-dot ring-4 ring-moment-surface" style={{ left: '31.6%' }} />
          </div>
        </div>
        <p className="story w-fit rounded-xl border bg-card px-4 py-3 text-base shadow-lg" style={{ animationDelay: '1s' }}>
          It hides behind a carbon heat shield. <span className="ml-0.5 rounded bg-moment-surface px-1.5 text-xs leading-5 font-medium text-moment">1:07</span>
        </p>
      </div>
    </div>
  );
}

/** From docs/quality.md: $0.0010 an answer, $0.0042 a report and $0.036 a research run, on average. */
function Prices() {
  return (
    <div className="w-full max-w-md tracking-tight">
      <p className="story text-xl text-muted-foreground">$5 buys about</p>
      <p className="story mt-3 text-6xl leading-none font-bold" style={{ animationDelay: '0.12s' }}>5,000 answers</p>
      <p className="story mt-5 text-4xl leading-none font-semibold" style={{ animationDelay: '0.24s' }}>or 1,100 long reports</p>
      <p className="story mt-4 text-2xl leading-none font-medium" style={{ animationDelay: '0.36s' }}>or 130 deep research runs</p>
      <p className="story mt-8 text-sm tracking-normal text-muted-foreground" style={{ animationDelay: '0.48s' }}>Measured with Mistral 5 Flash. Each deep research run read 18 or 19 videos.</p>
    </div>
  );
}

export function SetupArt({ step }: { step: 'welcome' | 'key' | 'topic' }) {
  return (
    <div aria-hidden={step !== 'key' || undefined} className="relative grid h-full place-items-center overflow-hidden border-l bg-surface px-10 py-8">
      {step === 'welcome' ? <Answer /> : step === 'key' ? <Prices /> : <Videos lit={[8, 15, 22]} className="w-full max-w-lg" />}
    </div>
  );
}
