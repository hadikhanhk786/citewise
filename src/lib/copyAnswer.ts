import type { Citation } from './mock-data';

/** Plain text of an answer followed by its sources, for the clipboard. */
export const answerWithCitations = (content: string, citations: Citation[]): string => {
  if (citations.length === 0) return content;
  const lines = citations.map((c, i) => {
    const where = c.type === 'pdf'
      ? (c.page != null ? `, p. ${c.page}` : '')
      : (c.heading ? `, ${c.heading}` : '');
    return `[${i + 1}] ${c.title}${where}`;
  });
  return `${content}\n\nSources:\n${lines.join('\n')}`;
};
