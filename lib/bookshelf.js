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
export const TASTE = 'emotional contemporary fiction and romance (Colleen Hoover, Jenny Han, Mia Sheridan), warm, funny, big-hearted novels (Fredrik Backman), short mind-bending speculative fiction (A Short Stay in Hell), modern poetry and prose for the heart (Iain S. Thomas), and sharp classics (Orwell). She loved We\'ll Always Have Summer (5 stars).';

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
