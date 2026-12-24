/** 134 is "2h 14m". */
export const formatRuntime = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(' ');
};

/** TMDB gives language codes such as "en"; people type names. */
export const languageName = (language: string): string => {
  if (!/^[a-z]{2,3}$/.test(language)) return language;
  return new Intl.DisplayNames('en', { type: 'language' }).of(language)!;
};

/** The same text always gives the same number (FNV-1a), so a movie keeps its drawn poster. */
export const hash = (text: string): number => {
  const mixed = [...text].reduce(
    (total, letter) => Math.imul(total ^ letter.codePointAt(0)!, 0x01000193),
    0x811c9dc5,
  );
  return (mixed ^ (mixed >>> 15)) >>> 0;
};
