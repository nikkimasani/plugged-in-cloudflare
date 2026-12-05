// After-work ideas for the drive-home show. Deals and times come from
// CultureMap's fall 2026 happy hour roundup (Nov 19, 2026); spots near her
// office are listed without deal details because those change often.
// Days: 0 = Sunday ... 6 = Saturday.
export const HAPPY_HOURS = [
  { name: 'Bayou & Bottle', area: 'Downtown, in the Four Seasons at 1300 Lamar', near: true, days: [1, 2, 3, 4, 5], note: 'a bourbon bar a short walk from the office' },
  { name: 'Flying Saucer', area: 'Downtown, 705 Main', near: true, days: [1, 2, 3, 4, 5], note: 'a big draft beer list right on Main Street' },
  { name: 'Houston Watch Company', area: 'Downtown', near: true, days: [1, 2, 3, 4, 5], note: 'a vintage cocktail bar locals rave about' },
  { name: 'Main Kitchen and 806 Lounge', area: 'Downtown, in the JW Marriott on Main', near: true, days: [1, 2, 3, 4, 5], note: 'classic cocktails in a polished lounge' },
  { name: 'Exilio Latin Flair', area: 'Harlow District', days: [1, 2, 3, 4, 5], time: '3 to 6', deal: '$8 cocktails and wine, $10 house martinis, empanadas from $8' },
  { name: 'The Henry', area: 'Town and Country', days: [1, 2, 3, 4, 5], time: '3 to 6', deal: '$12 specialty cocktails, $9 wine, small bites $12 to $16' },
  { name: 'Mack Allen’s', area: 'near River Oaks', days: [1, 2, 3, 4, 5], time: '3 to 6', deal: 'a social hour with food, cocktails, wine and beer' },
  { name: 'North Italia', area: 'Houston', days: [1, 2, 3, 4, 5], time: '3 to 6', deal: '$10 spritzes, $12 cocktails, $10 wine' },
  { name: 'Juliet Steakhouse', area: 'Houston', days: [1, 2, 3, 4, 5], time: 'opening until 7:30', deal: '$11 truffle burger, $12 half-dozen oysters, $9 cocktails' },
  { name: 'Aroma', area: 'Uptown', days: [2, 3, 4, 5], time: '4 to 6', deal: '$15 pizzas, $10 cocktails and wine' },
  { name: 'Hotel Saint Augustine', area: 'Montrose', days: [0, 1, 2, 3, 4, 5, 6], time: '2 to 5', deal: '$7 bites and $7 drinks' },
  { name: 'The Branch', area: 'on a 12th floor with skyline views', days: [4, 5], time: 'Thursday 4 to 6, Friday 6 to 10 with a DJ', deal: '$7 cocktails' },
  { name: 'Sol7 at the Thompson Hotel', area: 'poolside at the Thompson', days: [4, 5, 6, 0], time: '4 to 7', deal: '$12 specialty cocktails, $10 wine' },
];

// One pick for today, rotating so the same spot doesn't repeat often.
export function happyHourFor(date = new Date(), weekday = date.getDay()) {
  const pool = HAPPY_HOURS.filter((h) => h.days.includes(weekday));
  if (!pool.length) return null;
  // Monday to Thursday lean toward spots near the office; Friday leans toward a treat.
  const pref = weekday === 5 ? pool.filter((h) => !h.near) : pool.filter((h) => h.near);
  const list = pref.length ? (Math.floor(date.getTime() / 86400e3) % 3 === 0 ? pool : pref) : pool;
  return list[Math.floor(date.getTime() / 86400e3) % list.length];
}
