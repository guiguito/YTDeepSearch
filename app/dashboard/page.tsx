import { redirect } from 'next/navigation';

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DashboardRedirect({ searchParams }: PageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolvedParams)) {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, item));
    } else if (typeof value === 'string') {
      params.set(key, value);
    }
  }

  if (!params.has('tab')) {
    params.set('tab', 'selection');
  }

  const queryString = params.toString();
  const redirectUrl = queryString ? `/workspace?${queryString}` : '/workspace?tab=selection';

  redirect(redirectUrl);
}
