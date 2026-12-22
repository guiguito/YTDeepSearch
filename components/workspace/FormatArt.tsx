import type { ReactNode } from 'react';

// Little pages that show how each format is laid out. Cyan dots are the citations.
const Title = ({ x, y, w }: { x: number; y: number; w: number }) => <rect x={x} y={y} width={w} height={4} rx={1} className="fill-foreground" />;
const Lines = ({ x, y, w, n, gap = 5, dot }: { x: number; y: number; w: number; n: number; gap?: number; dot?: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * gap} width={i === n - 1 ? w * 0.62 : w} height={1.8} rx={0.9} className="fill-foreground/25" />)}
    {dot !== undefined && <circle cx={x + (dot === n - 1 ? w * 0.62 : w) + 3.2} cy={y + dot * gap + 0.9} r={1.7} className="fill-moment-dot" />}
  </>
);
const Sheet = ({ x = 30, y = 12, w = 60, h = 90, children }: { x?: number; y?: number; w?: number; h?: number; children?: ReactNode }) => (
  <><rect x={x} y={y} width={w} height={h} rx={3} className="fill-background stroke-input dark:fill-popover" strokeWidth={0.75} />{children}</>
);
const Photo = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx={1.5} className="fill-primary/20" />
    <circle cx={x + w * 0.74} cy={y + h * 0.32} r={h * 0.11} className="fill-primary/60" />
    <path d={`M${x} ${y + h}l${w * 0.34} ${-h * 0.5}l${w * 0.24} ${h * 0.3}l${w * 0.14} ${-h * 0.15}l${w * 0.28} ${h * 0.35}z`} className="fill-primary/60" />
  </>
);
const Face = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={4} className="fill-primary/60" />;

const ART: Record<string, ReactNode> = {
  'comprehensive-report': (
    <>
      <Sheet x={39} y={8} /><Sheet x={34.5} y={11} />
      <Sheet y={14}>
        <Title x={37} y={22} w={34} /><Lines x={37} y={31} w={42} n={3} dot={1} />
        <rect x={37} y={50} width={20} height={3} rx={1} className="fill-primary" /><Lines x={37} y={58} w={42} n={3} dot={0} />
        <rect x={37} y={77} width={24} height={3} rx={1} className="fill-primary" />
      </Sheet>
    </>
  ),
  'comparison-analysis': (
    <Sheet x={20} w={80}>
      <Title x={27} y={20} w={40} />
      <rect x={27} y={31} width={30} height={5} rx={1.5} className="fill-primary" /><rect x={63} y={31} width={30} height={5} rx={1.5} className="fill-primary/35" />
      <Lines x={27} y={42} w={24} n={3} dot={1} /><Lines x={63} y={42} w={24} n={3} dot={0} />
      <path d="M27 60.5h66M60 31v60" className="stroke-input" strokeWidth={0.75} />
      <Lines x={27} y={66} w={24} n={4} dot={0} /><Lines x={63} y={66} w={24} n={4} dot={2} />
    </Sheet>
  ),
  'executive-summary': (
    <Sheet>
      <Title x={37} y={20} w={28} />
      <rect x={37} y={30} width={46} height={20} rx={2} className="fill-primary/20" /><Lines x={41} y={35} w={34} n={3} />
      {[57, 66, 75].map((y, i) => <g key={y}><rect x={37} y={y - 1} width={4} height={4} rx={1} className="fill-primary" /><Lines x={45} y={y} w={28} n={1} dot={i === 1 ? undefined : 0} /></g>)}
    </Sheet>
  ),
  'research-summary': (
    <Sheet>
      <Title x={42} y={19} w={36} /><rect x={51} y={26} width={18} height={1.8} rx={0.9} className="fill-foreground/25" />
      <Lines x={43} y={33} w={32} n={3} gap={4} />
      <path d="M37 48h46" className="stroke-input" strokeWidth={0.75} />
      <Lines x={37} y={53} w={16} n={8} gap={4} dot={1} /><Lines x={62} y={53} w={16} n={8} gap={4} dot={3} />
      <circle cx={56.2} cy={69.9} r={1.7} className="fill-moment-dot" />
    </Sheet>
  ),
  'blog-post': (
    <Sheet>
      <Photo x={30} y={12} w={60} h={27} />
      <Title x={37} y={46} w={42} /><Title x={37} y={52.5} w={26} />
      <Lines x={37} y={63} w={42} n={5} dot={1} />
    </Sheet>
  ),
  tutorial: (
    <Sheet>
      <Title x={37} y={20} w={32} />
      <path d="M41 36v48" className="stroke-primary/35" strokeWidth={1} />
      {[36, 54, 72].map((y, i) => (
        <g key={y}>
          <circle cx={41} cy={y} r={4.6} className="fill-primary" />
          <text x={41} y={y + 2.2} textAnchor="middle" fontSize={6.2} fontWeight={700} className="fill-primary-foreground">{i + 1}</text>
          <Lines x={50} y={y - 3} w={28} n={2} dot={i === 1 ? 1 : 0} />
        </g>
      ))}
    </Sheet>
  ),
  'news-article': (
    <Sheet x={24} w={72}>
      <path d="M31 19h58M31 21h58" className="stroke-foreground/40" strokeWidth={0.6} />
      <rect x={31} y={26} width={58} height={5.5} rx={1} className="fill-foreground" /><rect x={31} y={34} width={38} height={5.5} rx={1} className="fill-foreground" />
      <Photo x={56} y={46} w={33} h={22} />
      <Lines x={31} y={46} w={18} n={9} dot={2} /><Lines x={56} y={73} w={28} n={3} dot={0} />
    </Sheet>
  ),
  'twitter-thread': (
    <>
      <path d="M31 20v64" className="stroke-primary/35" strokeWidth={1.2} />
      {[10, 36, 62].map((y, i) => (
        <g key={y}><Face x={31} y={y + 10} /><Sheet x={40} y={y} w={56} h={22}><Lines x={45} y={y + 5} w={40} n={3} dot={i === 1 ? 1 : 0} /></Sheet></g>
      ))}
    </>
  ),
  'linkedin-post': (
    <Sheet x={24} y={14} w={72} h={64}>
      <Face x={34} y={24} /><rect x={42} y={21} width={24} height={2.6} rx={1} className="fill-foreground" /><rect x={42} y={26} width={16} height={1.8} rx={0.9} className="fill-foreground/25" />
      <Lines x={30} y={36} w={54} n={2} dot={0} /><Lines x={30} y={49} w={54} n={2} />
      <path d="M24 65h72" className="stroke-input" strokeWidth={0.75} />
      {[30, 52, 74].map((x) => <rect key={x} x={x} y={70} width={15} height={3} rx={1.5} className="fill-primary/60" />)}
    </Sheet>
  ),
  'instagram-caption': (
    <Sheet x={36} y={10} w={48}>
      <Face x={43} y={17.5} /><rect x={50} y={16.4} width={16} height={2.2} rx={1} className="fill-foreground" />
      <Photo x={36} y={25} w={48} h={36} />
      <Lines x={41} y={66} w={38} n={2} />
      {[41, 54, 65].map((x, i) => <rect key={x} x={x} y={77} width={[11, 9, 13][i]} height={2.4} rx={1.2} className="fill-primary" />)}
    </Sheet>
  ),
};

/** `id` is a content type's id. */
export const FormatArt = ({ id }: { id: string }) => (
  <svg viewBox="0 0 120 84" aria-hidden className="block w-full">{ART[id]}</svg>
);
