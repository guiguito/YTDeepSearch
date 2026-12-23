import { cn } from '@/lib/utils';

/** A company's logo. On white in both themes, as they were drawn for it. The name is always written beside it. */
export const Brand = ({ src, className }: { src: string; className?: string }) => (
  <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-lg border bg-white', className)}><img src={src} alt="" className="size-[68%]" /></span>
);
