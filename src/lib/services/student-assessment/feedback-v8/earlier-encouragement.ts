/**
 * Feedback context v8.2 (opening v8.13, release 44): the sentences of appreciation and
 * encouragement a student has already read in the openings of earlier mini-tests. The opening is
 * generated afresh for every mini-test, so without them the model settles on the same few
 * phrases ("well done", "Keep up the great work!") across a course with twenty or more
 * mini-tests. The prompt asks it to word its own appreciation and sign-off differently. Thirty
 * earlier openings cover such a course; the sentences are short, so the list adds only a few
 * hundred tokens.
 *
 * Only the student's own earlier openings are read, and only these short sentences are passed:
 * a sentence of appreciation (or one saying every answer was correct) among the first six, and
 * the final sentence when it is a sign-off rather than the closing invitation ("…, or stop here.").
 */

/**
 * Words of appreciation, including the quieter forms the model uses once the usual ones are taken
 * ("I'm pleased to see…", "It's a pleasure to see…"). Shared with the evaluation's measures.
 */
export const APPRECIATION = /\b(?:well done|nice (?:work|job|result)|nicely done|great (?:work|job|result|effort|to see)|good (?:work|job|to see)|excellent|impressive|congratulations|congrats|terrific|wonderful|fantastic|outstanding|superb|brilliant|bravo|way to go|strong (?:work|result|performance|showing)|you nailed|pleased|pleasure|pleasing|glad|delighted|proud|lovely)\b/i;
/** A sentence saying every answer was correct, which carries the appreciation of an all-correct mini-test. */
const ALL_CORRECT = /\b(?:every|all|each)\b[^.!?]*\b(?:correct(?:ly)?|right)\b|\b(?:correct(?:ly)?|right)\b[^.!?]*\b(?:every|all|each) (?:item|question|answer)s?\b/i;
const INVITATION = /\bstop here\b|\bask about\b/i;
const MAX_SENTENCE_LENGTH = 220;

/** How many earlier openings are read, most recent first, and how many sentences are passed. */
export const EARLIER_OPENINGS_READ = 30;
export const EARLIER_ENCOURAGEMENT_MAX = 48;

function sentences(text: string) {
  return text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
}

/** The appreciation and sign-off sentences of one opening message. */
export function encouragementSentences(opening: string): string[] {
  const all = sentences(opening);
  const found = all.slice(0, 6).filter((sentence) => APPRECIATION.test(sentence) || ALL_CORRECT.test(sentence));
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
