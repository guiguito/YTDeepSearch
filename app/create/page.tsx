import { redirect } from 'next/navigation';

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CreateRedirect({ searchParams }: PageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolvedParams)) {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, item));
    } else if (typeof value === 'string') {
      params.set(key, value);
    }
  }

  const tab = params.get('tab');
  if (tab === 'generate') {
    params.set('tab', 'write');
  } else if (!tab) {
    params.set('tab', 'chat');
  }

  const queryString = params.toString();
  const redirectUrl = queryString ? `/workspace?${queryString}` : '/workspace?tab=chat';

  redirect(redirectUrl);
}
