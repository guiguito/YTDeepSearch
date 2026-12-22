/** A passage with the matched words marked. */
export const HitText = ({ text }: { text: string }) => (
  <>{text.split(/\u0002([^\u0003]*)\u0003/).map((part, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-primary/15 px-0.5 text-foreground">{part}</mark> : part))}</>
);
