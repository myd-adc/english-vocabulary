/** Ukrainian typed into the capture field is looked up, not added. */
export const isUkrainian = (text: string): boolean => /\p{Script=Cyrillic}/u.test(text);
