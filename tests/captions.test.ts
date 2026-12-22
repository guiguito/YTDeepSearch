import { expect, it } from 'vitest';
import type { Transcript, Video } from '@/types';
import { languageName, languageOf, misheard } from '@/lib/captions';

it.each([
  ['en', 'NASA’s Parker Solar Probe is heading to the Sun. Why won’t the spacecraft melt? This is how the heat shield keeps it cool.'],
  ['fr', 'Dans cette vidéo je vous explique les réglages de base et comment les utiliser pour vos photos avec un petit appareil.'],
  ['es', 'En este video explico cómo es la masa madre y por qué el pan está más denso cuando no está bien fermentado.'],
  ['de', 'Ich zeige euch, wie das Brot gelingt und was ihr mit dem Teig nicht machen sollt. Das ist einfach und für die ganze Familie.'],
  ['it', 'In questo video vi spiego come si fa il pane e perché la farina non è tutta uguale, con il lievito della nonna.'],
  ['pt', 'Neste vídeo mostro como fazer pão em casa. Não é difícil e você também consegue com uma receita do meu avô.'],
  ['nl', 'In deze video laat ik zien hoe je het brood bakt, en dat is niet moeilijk met een goede oven. Voor het hele gezin.'],
  [null, 'iPhone 18 Pro review'],
  [null, 'https://example.com/the/and/of/to/is/that'],
  [null, '今日は人工知能について話します'],
])('is written in %s', (code, text) => expect(languageOf(text)).toBe(code));

const captions = (language: string, title: string, over: Partial<Transcript> = {}): Transcript => ({ videoId: 'v', language, auto: true, segments: [], video: { title, description: '' } as Video, ...over });

it('points out captions in another language than the description, unless a person or this app wrote them', () => {
  const english = 'How the probe will survive the Sun, and what it is for: this is the story of the heat shield';
  expect(misheard(captions('nl', english))).toBe('en');
  expect(misheard(captions('en-US', english))).toBeNull();
  expect(misheard(captions('nl', 'Parker Solar Probe'))).toBeNull();
  expect(misheard(captions('nl', english, { auto: false }))).toBeNull();
  expect(misheard(captions('nl', english, { local: true }))).toBeNull();
  // No word list to compare with, so no opinion.
  expect(misheard(captions('fi', english))).toBeNull();
  expect(misheard(captions('nl', english, { video: null }))).toBeNull();
  expect(languageName('nl')).toBe('Dutch');
});
