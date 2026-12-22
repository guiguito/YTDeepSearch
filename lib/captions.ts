import type { Transcript } from '@/types';

/** The commonest short words, which any few sentences contain. Words two languages share are left out. */
const WORDS: Record<string, string> = {
  en: 'the and of to is that it for with this you was are on be have what how from they we',
  fr: 'le les des et est une du que dans pour qui sur pas vous nous avec ce cette au sont',
  es: 'el los las y es una del para por como más pero esta este muy todo cuando está qué lo',
  de: 'der die das und ist nicht ein eine zu mit für auf den dem sich auch wie ich wir sind',
  it: 'il gli di è che per sono della nel con più anche questo questa come non alla dei ma sul',
  pt: 'os uma do da em não para com é mais como isso você são na dos pelo muito também seu',
  nl: 'het een van en dat niet zijn voor met deze wordt naar ook bij maar om hoe wij jullie dit',
};
const LISTS = Object.entries(WORDS).map(([code, words]) => [code, new Set(words.split(' '))] as const);

/** The language a text is written in, or null when that is not clear. */
export function languageOf(text: string): string | null {
  const words = text.toLowerCase().replace(/https?:\/\/\S+/g, ' ').match(/\p{L}+/gu) ?? [];
  const [first, second] = LISTS.map(([code, list]) => ({ code, hits: words.filter((w) => list.has(w)).length })).sort((a, b) => b.hits - a.hits);
  return first.hits >= 5 && first.hits >= second.hits * 2 ? first.code : null;
}

/**
 * YouTube sometimes mishears the language of a whole video and writes nonsense in another one. A title and
 * description in one language over captions in another is a hint, not proof: people do describe videos in English
 * and speak something else. Returns the language they are described in.
 */
export function misheard(t: Transcript): string | null {
  const captions = t.language.split('-')[0];
  if (!t.auto || t.local || !t.video || !(captions in WORDS)) return null;
  const described = languageOf(`${t.video.title}. ${t.video.description}`);
  return described && described !== captions ? described : null;
}

export const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames('en', { type: 'language' }).of(code) ?? code;
  } catch {
    return code; // YouTube has a few codes of its own.
  }
};
