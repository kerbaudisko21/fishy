// Words for counts, shared by the side panel and the web pages.

/** "1 confirmed scam", "1,284 confirmed scams". */
export function plural(n: number, word: string): string {
  return `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
}
