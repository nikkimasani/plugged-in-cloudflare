import { hash } from './util.js';

// Nikki's reading taste, from her Book Nook library (Drive: TheBookNook/book-nook-library.json).
// Some days the book pick comes from her own shelf (books she hasn't finished);
// other days it's a new suggestion that leans toward what she reads.
export const OWNED = [
  "We'll Always Have Summer — Jenny Han", 'The Summer I Turned Pretty — Jenny Han', "Archer's Voice — Mia Sheridan",
  'A Short Stay in Hell — Steven L. Peck', 'I Wrote This for You — Iain S. Thomas', 'Animal Farm — George Orwell',
  'Anxious People — Fredrik Backman', 'Maybe Not — Colleen Hoover',
];
// Already finished and rated: never picked again from the shelf.
export const FINISHED = ["We'll Always Have Summer — Jenny Han"];
export const TASTE = 'emotional contemporary fiction and romance (Colleen Hoover, Jenny Han, Mia Sheridan), warm, funny, big-hearted novels (Fredrik Backman), short mind-bending speculative fiction (A Short Stay in Hell), modern poetry and prose for the heart (Iain S. Thomas), and sharp classics (Orwell).';

export const BOOK_FEEDBACK_PREFIX = 'games/book-feedback/';
export const bookFeedbackPath = (id) => `${BOOK_FEEDBACK_PREFIX}${id}.json`;
export const BOOK_ACTIONS = ['more', 'less', 'read'];
export const BOOK_GENRES = ['contemporary fiction', 'romance', 'speculative fiction', 'mystery', 'memoir', 'poetry', 'historical fiction', 'nonfiction'];

function bookName(text) {
  return String(text || '').toLowerCase().normalize('NFKC').replace(/[’']/g, '').match(/[\p{L}\p{N}]+/gu)?.join(' ') || '';
}

export function bookKey(title, author) {
  const name = bookName(title);
  const by = bookName(author);
  return name && by ? hash(`${name}|${by}`, 24) : '';
}

export function bookPair(entry) {
  const text = String(entry || '');
  const shelf = text.split(' — ');
  if (shelf.length === 2) return shelf;
  const past = /^(.*) \(([^()]*)\)$/.exec(text);
  return past ? past.slice(1) : [text, ''];
}

export function preferredGenre(feedback, recent, day) {
  const rotation = BOOK_GENRES.map((_, n) => BOOK_GENRES[(day + n) % BOOK_GENRES.length]);
  const available = rotation.filter((genre) => !recent.slice(-3).includes(genre));
  const weights = Object.values(feedback).reduce((scores, item) => {
    if (item?.genre && ['more', 'less'].includes(item.action)) {
      scores[item.genre] = (scores[item.genre] || 0) + (item.action === 'more' ? 1 : -1);
    }
    return scores;
  }, {});
  return available.sort((a, b) => (weights[b] || 0) - (weights[a] || 0))[0] || rotation[0];
}

// Optional: her Goodreads shelves (public profile), via GOODREADS_USER_ID.
export async function goodreadsShelf(fetchWithTimeout) {
  const id = process.env.GOODREADS_USER_ID;
  if (!id) return [];
  const shelves = ['read', 'currently-reading', 'to-read'];
  const out = [];
  for (const shelf of shelves) {
    try {
      const r = await fetchWithTimeout(`https://www.goodreads.com/review/list_rss/${id}?shelf=${shelf}`, {}, 8000);
      if (!r.ok) continue;
      const xml = await r.text();
      for (const m of xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>[\s\S]*?<author_name>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/author_name>[\s\S]*?(?:<user_rating>(\d)<\/user_rating>)?[\s\S]*?<\/item>/g)) {
        out.push({ shelf, title: m[1].trim(), author: m[2].trim(), rating: Number(m[3] || 0) });
      }
    } catch {}
  }
  return out.slice(0, 150);
}
