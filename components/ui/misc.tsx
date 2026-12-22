'use client';

import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { AlertTriangle, Loader2, type LucideIcon } from 'lucide-react';
import { backend } from '@/lib/backend';
import { cn } from '@/lib/utils';

/** Opens in the user's browser. The app window itself never leaves the app. */
export function External({ href, onClick, ...props }: ComponentProps<'a'> & { href: string }) {
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onClick?.(e);
    void backend.openUrl(href);
  };
  return <a href={href} onClick={open} {...props} />;
}

/** The dark drawing has dark facets and lighter lines: the white ones glare on a dark window. */
export const Logo = ({ className }: { className: string }) => (
  <>
    <img src="/logo.svg" alt="" className={cn(className, 'dark:hidden')} />
    <img src="/logo-dark.svg" alt="" className={cn(className, 'hidden dark:block')} />
  </>
);

export function Page({ title, description, actions, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-8 py-8">
      <header className="no-print mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl">{title}</h1>
          {description && <p className="mt-1 text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
      <Icon className="mb-3 size-7 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <h2 className="text-base">{title}</h2>
      <p className="mt-1 max-w-md text-muted-foreground">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Notice({ tone = 'warning', children, action, className }: { tone?: 'warning' | 'error'; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-md px-4 py-3', tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-warning-surface text-warning', className)}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Busy({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-md bg-muted px-4 py-3">
      <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn('h-9 rounded-md border border-input bg-background px-2 text-sm', className)} {...props} />;
}

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="block font-medium">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
    </label>
  );
}
