/**
 * Feedback context v8.2 (opening v8.13, release 44): the sentences of appreciation and
 * encouragement a student has already read in the openings of earlier mini-tests. The opening is
 * generated afresh for every mini-test, so without them the model settles on the same few
 * phrases ("well done", "Keep up the great work!") across a course with twenty or more
 * mini-tests. The prompt asks it to word its own appreciation and sign-off differently.
 *
 * Only the student's own earlier openings are read, and only these short sentences are passed:
 * a sentence of appreciation among the first six, and the final sentence when it is a sign-off
 * rather than the closing invitation ("…, or stop here.").
 */
const APPRECIATION = /\b(?:well done|nice (?:work|job)|nicely done|great (?:work|job|result|effort)|good (?:work|job)|excellent|impressive|congratulations|congrats|terrific|wonderful|fantastic|outstanding|bravo|way to go|strong (?:work|result|performance|showing)|you nailed)\b/i;
const INVITATION = /\bstop here\b|\bask about\b/i;
const MAX_SENTENCE_LENGTH = 220;

/** How many earlier openings are read, most recent first, and how many sentences are passed. */
export const EARLIER_OPENINGS_READ = 12;
export const EARLIER_ENCOURAGEMENT_MAX = 16;

function sentences(text: string) {
  return text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
}

/** The appreciation and sign-off sentences of one opening message. */
export function encouragementSentences(opening: string): string[] {
  const all = sentences(opening);
  const found = all.slice(0, 6).filter((sentence) => APPRECIATION.test(sentence));
  const last = all.at(-1);
  if (last && all.length > 1 && !INVITATION.test(last) && !last.includes("?")) found.push(last);
  return found.filter((sentence) => sentence.length <= MAX_SENTENCE_LENGTH);
}

/** Sentences from earlier openings, most recent first, without duplicates. */
export function earlierEncouragement(openingsMostRecentFirst: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const opening of openingsMostRecentFirst.slice(0, EARLIER_OPENINGS_READ)) {
    for (const sentence of encouragementSentences(opening)) {
      const key = sentence.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(sentence);
      if (result.length === EARLIER_ENCOURAGEMENT_MAX) return result;
    }
  }
  return result;
}
