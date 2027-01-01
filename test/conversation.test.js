import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionOf, cleanTurns, tell, planShow, applySection, applyFrame, rundown, arrange, targetSeconds, storyCount, SECTIONS } from '../lib/showrunner.js';
import { politicalTopic } from '../lib/transitions.js';
import { showOrder } from '../lib/briefing.js';
import { publicEdition } from '../lib/public-edition.js';
import { checkShow } from '../lib/showcheck.js';
import { settleLineup, unrecorded } from '../lib/studio-show.js';
import { continuity } from '../lib/production.js';
import { prepareEpisode } from '../device-player.js';

const story = (id, cat, headline) => ({ id, cat, headline, gist: headline + '.', full: '', tone: 'light', sources: [{ name: 'KHOU', url: 'https://x.test/' + id }] });
const show = () => ({ date: '2026-12-28', when: 'Monday, December 28', freeMode: true,
  games: { riddle: { q: 'What tastes better than it smells?', a: 'Your tongue.' }, joke: { setup: 'Why did the computer put on glasses?', punchline: 'It wanted to improve its web sight.', placement: 'outro' },
    word: { answer: 'crane' }, mystery: { title: 'Before Book Club', scene: 'The host was found in her library.', reveal: 'Barry.', suspects: [] }, spark: { poem: { title: 'Youth', author: 'Langston Hughes' } } },
  intro: { id: 'intro', host: 'maya' }, outro: { id: 'outro', host: 'maya' }, drive: { id: 'drive', script: 'Take ROAD-X.', wx: {}, trip: { minutes: 26 } }, weatherOnly: { id: 'weather', script: 'Forty degrees.' },
  spark: { id: 'spark', parts: [{ script: 'Youth, by Langston Hughes.' }, { script: 'A fact.' }] },
  mystery: { id: 'mystery', parts: [{ script: 'Scene.' }, { script: 'Suspects.' }, { script: 'Clues.' }, { script: 'Solution.' }] },
  scoreboard: { id: 'scoreboard', script: 'Final score. Rockets, 102. Spurs, 99.' }, stories: [story('a', 'top', 'City council passes budget'), story('b', 'culture', 'New museum opens downtown')] });
const sections = (b) => SECTIONS.map((s) => ({ ...s, stories: b.stories.filter((x) => s.cats.includes(x.cat)) })).filter((s) => s.stories.length);

test('without any writer the show still has titles, handoffs, a hello and a goodbye', () => {
  const b = show(), secs = sections(b);
  secs.forEach((s, i) => applySection(s, null, s.stories.map((x) => ({ facts: x.headline, outlet: 'KHOU' }))));
  applyFrame(b, null, secs, false);
  b.rundown = rundown(b, secs);
  assert.match(b.stories[0].script, /^This is Nation and World\. /); assert.equal(b.stories[0].turns.length, 2);
  assert.match(b.intro.script, /Nation and World and The Lighter Side, and we’ll finish with a poem and today’s mystery/);
  assert.match(b.spark.parts[0].script, /^Last segment: Before You Go/); assert.match(b.scoreboard.script, /^This is The Sports Desk\. /);
  assert.match(b.stories[1].script, /^This is The Lighter Side\. /);
    assert.ok(continuity(b, false));
  assert.deepEqual(b.rundown.map((x) => x.id), ['intro', 'drive', 'a', 'scoreboard', 'b', 'spark', 'mystery', 'outro']);
});
test('invented facts, crowd talk and unanswered questions are cut, and hosts alternate', () => {
  const { turns, removed } = cleanTurns([{ host: 'maya', text: 'The museum opens downtown.' }, { host: 'theo', text: 'How many rooms?' }, { host: 'maya', text: 'It has 40 rooms.' },
    { host: 'theo', text: 'Hey folks, go see it.' }, { host: 'theo', text: 'That sounds like a good afternoon.' }, { host: 'maya', text: 'Anything else?' }], 'New museum opens downtown.');
  assert.equal(removed, 2);
  assert.deepEqual(turns.map((t) => t.script), ['The museum opens downtown.', 'That sounds like a good afternoon.']);
});
test('the show is long enough for the drive', () => {
  assert.equal(targetSeconds(20, false), 1800); assert.equal(targetSeconds(35, false), 43 * 60 > 2400 ? 2400 : 43 * 60);
  assert.ok(storyCount(1800) >= 11 && storyCount(1800) <= 14);
  assert.equal(arrange(Array.from({ length: 9 }, () => ({ cat: 'top' })).concat({ cat: 'houston' }, { cat: 'tech' }), 8).filter((g) => g.cat === 'top').length, 4);
  const cuba = arrange([{ title: 'US strikes military targets in Cuba', cat: 'top' }, { title: 'Airspace closes over Cuba for flights', cat: 'tech' }, { title: 'What officials say about Cuba now', cat: 'top' }], 5);
  assert.deepEqual(cuba.map((g) => sectionOf(g)), ['big', 'money']);
});
test('a locked phone gets the whole recorded show with no commute in it, and never the phone voice', () => {
  const b = { ...show(), voice: 'fish', full: { url: 'https://f/secret.mp3' }, fullPublic: { url: 'https://f/open.mp3', seconds: 1500 } };
  b.weatherOnly.audio = { url: 'https://f/w.mp3' };
  const seen = publicEdition(b);
  assert.equal(seen.full.url, 'https://f/open.mp3');
  assert.doesNotMatch(JSON.stringify(seen), /ROAD-X|secret|"trip"|"minutes"/);
  assert.equal(seen.drive.audio.url, 'https://f/w.mp3');
  assert.equal(prepareEpisode({ voice: 'fish', intro: { script: 'Hi.' }, stories: [] }).intro.audio, undefined);
});
test('half-recorded parts wait for the next pass, and the health check says so', () => {
  const a = { audio: { url: 'x' } }, b = show();
  b.rundown = [{ id: 'intro', sting: 'open' }, { id: 'a', sting: 'between' }, { id: 'mystery', sting: 'mystery' }, { id: 'outro' }];
  Object.assign(b.intro, a); Object.assign(b.outro, a); b.mystery.parts[0].audio = a.audio;
  assert.deepEqual(showOrder(b).map((x) => x.id || x.sting), ['open', 'intro', 'outro', 'close']);
  assert.equal(unrecorded([{ script: 'x y', turns: [{ script: 'x', ...a }, { script: 'y' }] }]).length, 1);
  b.stories = Array.from({ length: 6 }, (_, i) => ({ ...story('s' + i, 'top', 'Headline ' + i), gist: 'Detail.', script: 'Words.' }));
  assert.ok(checkShow(b, { date: b.date }).some((p) => p.fix === 'record'));
});
test('two stories about the same bill are one story', () => {
  assert.equal(settleLineup([{ title: 'Trump warns Republicans that chip export bill would create warlike setting', cat: 'tech' }, { title: 'Trump says he will not sign bill that puts tight limits on AI chip exports', cat: 'top' },
    { title: 'Korea Box Office: Avengers retains lead', cat: 'culture' }]).length, 1);
});
test('the story most outlets are covering leads, told by a straight report', async (t) => {
  const { rankLineup } = await import('../lib/studio-show.js');
  const titles = ['Museum adds hours', 'What we know about the strike on Cuba', 'US strikes targets in Cuba', 'Markets fall after Cuba strike', 'Leaders react to Cuba attack', 'Parks open trails', 'Library hires staff', 'Bakery wins prize', 'Rates rise again', 'Schools set calendar', 'Ferry returns', 'Airport adds gates'];
  const pool = titles.map((title) => ({ title, cat: 'top', outlet: 'A', published: new Date().toISOString() }));
  t.mock.method(globalThis, 'fetch', async (url) => String(url).includes('chat/completions')
    ? Response.json({ choices: [{ message: { content: JSON.stringify({ order: [0, 1, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ id: 'c' + i, section: 'big' })), dropped: [{ id: 'c2', why: 'x' }] }) } }] }) : new Response('', { status: 404 }));
  const { list } = await rankLineup({ headers: { 'x-vercel-oidc-token': 't' } }, pool, { want: 8 });
  assert.match(list[0].title, /Cuba/);
});

test('the lighter side stays short, grim local news is limited, and the Big Story is not repeated', () => {
  const light = Array.from({ length: 6 }, (_, i) => ({ title: 'Thing number ' + i, section: 'light' }));
  assert.equal(arrange(light, 12).length, 2);
  const grim = ['Man shot in Katy', 'Crash closes freeway', 'Fire damages units', 'Teen arrested after chase'].map((title) => ({ title, section: 'houston' }));
  assert.equal(arrange(grim, 12).length, 2);
  const list = arrange([{ title: 'US strikes targets in Cuba', section: 'deep' }, { title: 'Flights over Cuba canceled', section: 'money' }, { title: 'Rates rise again', section: 'money' }], 12);
  assert.deepEqual(list.map((g) => sectionOf(g)), ['deep', 'money']);
});

test('filler questions and home life are cut, and the two that matter stay', () => {
  const src = 'The city opened the pool. The pool cost money. The pool closes at night. The pool has a slide.';
  const { turns } = cleanTurns([{ host: 'maya', text: 'The city opened the pool.' }, { host: 'theo', text: 'What happened?' }, { host: 'maya', text: 'The pool cost money.' }, { host: 'theo', text: 'How so?' },
    { host: 'maya', text: 'The pool closes at night.' }, { host: 'theo', text: 'So who actually gets to use it after work, if the gates are already locked?' }, { host: 'maya', text: 'The pool has a slide.' }, { host: 'theo', text: 'Not before my morning coffee.' }], src);
  assert.equal(turns.filter((t) => t.script.includes('?')).length, 2);
  assert.ok(turns.some((t) => /after work/.test(t.script)));
  assert.ok(!turns.some((t) => /coffee|How so/.test(t.script)));
});

test('the better writer switches off when the month is running ahead of the limit', async () => {
  const { onPace } = await import('../lib/ai.js');
  assert.equal(onPace({ cost: 0.4, cap: 3 }, new Date('2027-01-10T12:00:00Z')), true);
  assert.equal(onPace({ cost: 2.1, cap: 3 }, new Date('2027-01-10T12:00:00Z')), false);
  assert.equal(onPace({ cost: 2.9, cap: 3 }, new Date('2027-01-31T12:00:00Z')), false);
});
test('a story whose first line was cut still gets set up', () => {
  const s = { id: 'a', headline: 'Pool opens', gist: 'The city opened the pool on Main Street.', sources: [{ name: 'KHOU' }] };
  const sec = { ...SECTIONS.find((x) => x.key === 'houston'), stories: [s] };
  const line = 'The pool on Main Street is open and the city opened it for the summer with a slide and long hours for families.';
  applySection(sec, { open: [], close: [], stories: [{ id: 'a', turns: [{ host: 'maya', text: 'Mayor Zzyzx opened 900 pools.' }, { host: 'theo', text: line }, { host: 'maya', text: line }] }] }, [{ facts: 'The city opened the pool on Main Street.', outlet: 'KHOU' }], { index: 0 });
  assert.match(s.script, /The city opened the pool on Main Street\./);
});

test('loaded words need a source, and a mystery guess must be about a real clue', () => {
  const src = 'The panel will hold a classified hearing on the pool next week with the director.';
  assert.equal(cleanTurns([{ host: 'maya', text: 'The panel will hear answers under oath.' }], src).turns.length, 0);
  assert.equal(cleanTurns([{ host: 'maya', text: 'The panel will hold a classified hearing.' }], src).turns.length, 1);
  const guess = (line) => { const b = show(); b.mystery.parts[2].script = 'The clues. The hood of the car was cold to the touch.';
    applyFrame(b, { guess: [{ host: 'theo', text: line }] }, sections(b), false); return b.mystery.parts.map((x) => x.script).join(' '); };
  assert.doesNotMatch(guess('That clue about the missing key changes everything.'), /missing key/);
  assert.match(guess('That cold hood is bothering me.'), /cold hood/);
});
test('a section does not open on a shooting when it has something else', () => {
  const list = arrange([{ title: 'Man shot in Katy', section: 'houston' }, { title: 'Rental rules start Friday', section: 'houston' }], 5);
  assert.match(list[0].title, /Rental/);
});

test('hosts never announce the time', () => {
  const src = 'The library opened at seven and has 40 rooms.';
  assert.equal(cleanTurns([{ host: 'maya', text: 'It’s just past seven.' }], src).turns.length, 0);
  assert.equal(cleanTurns([{ host: 'maya', text: 'It’s seven rooms smaller than before.' }], src).turns.length, 1);
});

test('neither host takes a side on a political story', () => {
  const src = 'Congress sent the bill to the president. The president said the bill is misguided. Senator Lee said the bill protects jobs. Cuba said it has no weapons.';
  const lines = (t, political = true) => cleanTurns([{ host: 'theo', text: t }], src, { political }).turns.map((x) => x.script).join(' ');
  for (const t of ['Which means he gets to wash his hands of it.', 'Let me guess, Congress is arguing again.', 'The bill just took a very strange turn.', 'Unfortunately the bill is moving.', 'You have to feel for the president.', 'Good for them.']) assert.equal(lines(t), '', t);
  assert.equal(lines('The president claimed the bill is misguided.'), 'The president said the bill is misguided.');
  assert.equal(lines('Senator Lee said the bill protects jobs.'), 'Senator Lee said the bill protects jobs.');
  assert.match(lines('The bill took a strange turn.', false), /strange turn/);
});
test('political stories are recognized and everyday ones are not', () => {
  for (const headline of ['U.S. launches military strike on Cuba', 'Trump refuses to sign AI export bill', 'Houston City Council delays vote', 'Fed: Trump calls Federal Reserve an enemy', 'Conservation groups ask Texas to open bidding on Boca Chica State Park']) assert.ok(politicalTopic({ headline }), headline);
  for (const headline of ['Carter’s closes nearly 40 stores', 'Harry Potter series breaks record', 'Texans beat the Colts', 'Steam locomotive leaves Los Angeles']) assert.ok(!politicalTopic({ headline }), headline);
  assert.ok(politicalTopic({ headline: 'Hasina’s homecoming tests India', material: 'The government fell after an uprising. Protesters filled the streets. Bangladesh wants her extradited to face the new prime minister.' }));
  assert.ok(politicalTopic({ cat: 'politics', headline: 'A quiet week' }));
});

test('a sentence is never said twice in a story', () => {
  const line = 'The library opens on Sundays starting in March for the summer.';
  const { turns } = cleanTurns([{ host: 'maya', text: line }, { host: 'theo', text: line }, { host: 'theo', text: 'That helps on a busy week.' }], line);
  assert.deepEqual(turns.map((t) => t.script), [line, 'That helps on a busy week.']);
});

test('Theo reads the quick hits himself, and only a bad one is read plainly', () => {
  const b = show(); b.lightning = { id: 'lightning', host: 'theo', items: [
    { outlet: 'AP News', line: 'Mongolia enthrones an 11-year-old boy as spiritual leader', about: 'The ceremony was held at a monastery and broadcast across the country.' },
    { outlet: 'KHOU', line: 'Rental rules start Friday', about: 'Owners must register each property.' }] };
  applyFrame(b, { headlines: ['Mongolia has a new spiritual leader, and he’s an 11-year-old boy. AP News says the ceremony was broadcast across the country.', 'Owners face 900 lawsuits from Mayor Zzyzx.'] }, sections(b), false);
  assert.equal(b.lightning.turns.length, 1);
  assert.match(b.lightning.script, /he’s an 11-year-old boy/); assert.match(b.lightning.script, /From KHOU: Rental rules start Friday\./);
});
test('no host voice calls politics chaos, and hosts never tested a gadget', () => {
  assert.equal(cleanTurns([{ host: 'theo', text: 'Tariff chaos led into the summer.' }], 'Tariff chaos led into the summer.', { political: true }).turns.length, 0);
  assert.equal(cleanTurns([{ host: 'theo', text: 'Which you tested for a week.' }], 'I tested it for a week.').turns.length, 0);
});

test('one host tells the story and the other only comments', () => {
  const parts = [{ say: 'First part of the story.', reply: 'No way.' }, { say: 'Second part of the story.', reply: 'The company said it sold 4,000 units and will open three more shops across the whole state by the end of next summer, according to them.' }, { say: 'Third part.', reply: 'So what happens now?' }];
  assert.deepEqual(tell({ parts }, 'theo').map((t) => t.host), ['theo', 'maya', 'theo', 'theo']);
  assert.ok(tell({ parts }, 'theo', { political: true }).every((t) => t.host === 'theo'));
  assert.ok(tell({ parts }, 'maya', { somber: true }).every((t) => t.host === 'maya'));
  assert.equal(tell({ parts: [{ say: 'A.', reply: 'Classic Congress.' }] }, 'maya').length, 1);
  assert.equal(tell({ parts: [{ say: 'A.', reply: '' }, { say: 'Exactly. The code ran for weeks.', reply: '' }] }, 'maya')[1].text, 'The code ran for weeks.');
});
test('one handoff per story, no filler, and no swearing', () => {
  const s = { id: 'a', headline: 'Pool opens', gist: 'The city opened the pool.', sources: [{ name: 'KHOU' }] };
  const facts = 'The city opened the pool on Main Street for the summer with a slide and long hours for families who live nearby and want to swim after work or on weekends.';
  const sec = { ...SECTIONS.find((x) => x.key === 'houston'), stories: [s] };
  applySection(sec, { stories: [{ id: 'a', turns: [{ host: 'theo', text: 'Moving right along to Around Houston now. ' + facts + ' That’s all for the local news.' }, { host: 'maya', text: 'A slide. Sold.' }, { host: 'theo', text: 'The city opened the pool for the summer, and what a shit show.' + ' The slide is on Main Street and the long hours are for families who live nearby.' }] }] }, [{ teller: 'theo', facts, outlet: 'KHOU' }]);
  assert.doesNotMatch(s.script, /Moving right|all for|shit/); 
  assert.deepEqual(s.turns.map((t) => t.host), ['theo', 'maya', 'theo']);
});
test('one host leads each segment, and nothing carries over between segments', async () => {
  const secs = [{ key: 'big', title: 'Nation and World', stories: [{ id: 'a', headline: 'A' }, { id: 'b', headline: 'B' }] }, { key: 'light', title: 'The Lighter Side', stories: [{ id: 'c', headline: 'C' }] }];
  const plan = await planShow({ headers: {} }, secs);
  assert.deepEqual(['a', 'b', 'c'].map((id) => plan.get(id).teller), ['theo', 'theo', 'maya']);
  assert.equal(plan.get('b').prev.id, 'a'); assert.equal(plan.get('c').prev, null);
});

test('a score always says which sport it was', async () => {
  const { scoreLines } = await import('../lib/free-show.js');
  const lines = scoreLines([{ league: 'college-football', houston: true, state: 'final', teams: [{ name: 'Oregon Ducks', score: '38' }, { name: 'Houston Cougars', score: '16' }] }, { league: 'nba', houston: true, state: 'upcoming', houstonTime: '9:00 PM', teams: [{ name: 'Houston Rockets' }, { name: 'Golden State Warriors' }] }]);
  assert.deepEqual(lines, ['In college football, the Oregon Ducks beat the Houston Cougars, 38 to 16.', 'In the NBA, the Houston Rockets play the Golden State Warriors at 9:00 PM Houston time.']);
});
test('a sentence that leans on a cut one goes with it', () => {
  const src = 'Ambassador Waltz spoke at the council. He called on Cubans to choose their leaders. The talks continue.';
  const { turns } = cleanTurns([{ host: 'maya', text: 'Ambassador Zzyzx spoke to Qwerty at the council. He called on Cubans to choose their leaders. The talks continue.' }], src);
  assert.equal(turns[0].script, 'The talks continue.');
});

test('a story never opens by reading the last headline again', () => {
  const s = { id: 'a', headline: 'Pool opens', gist: 'The city opened the pool.', sources: [{ name: 'KHOU' }] };
  const facts = 'The city opened the pool on Main Street for the summer with a slide and long hours for families who live nearby and want to swim after work or on weekends.';
  const sec = { ...SECTIONS.find((x) => x.key === 'houston'), stories: [s] };
  applySection(sec, { stories: [{ id: 'a', turns: [{ host: 'theo', text: 'Single mother discovers person living in basement below room in Arkansas. ' + facts + ' The slide is on Main Street and the hours are long.' }] }] }, [{ teller: 'theo', facts, outlet: 'KHOU', prevHead: 'Single mother discovers person living in basement below room in Arkansas.', prevFacts: 'Single mother discovers person living in basement below room in Arkansas.' }]);
  assert.doesNotMatch(s.script, /basement/);
});

test('customers who were ripped off stay ripped off', () => {
  const src = 'The bosses said customers were ripped off. The senator ripped the plan.';
  assert.equal(cleanTurns([{ host: 'theo', text: 'The bosses said customers were ripped off.' }], src, { political: true }).turns[0].script, 'The bosses said customers were ripped off.');
});

test('each section has its own music, always the same one, and stories in a section get none', () => {
  const b = show(); b.lightning = { id: 'lightning' };
  const cues = (title) => Object.fromEntries(rundown(b, [{ key: 'houston', stories: [{ id: 'a', headline: title, gist: '' }, { id: 'c', headline: 'Pool opens', gist: '' }] }, { key: 'light', stories: [{ id: 'b', headline: 'New museum', gist: '' }] }]).map((x) => [x.id, x.sting]));
  const day = cues('Rental rules start');
  assert.deepEqual([day.a, day.c, day.scoreboard, day.b, day.lightning, day.spark, day.mystery], ['houston', 'breath', 'sports', 'light', 'quick', 'poem', 'mystery']);
  assert.equal(cues('Man killed in shooting').a, 'houston');
});
test('every cue has a file in the format the voices use', async () => {
  const { existsSync } = await import('node:fs');
  for (const n of ['open', 'close', 'breath', 'deep', 'news', 'houston', 'money', 'sports', 'light', 'quick', 'poem', 'mystery', 'think', 'reveal'])
    for (const br of [64, 96, 128, 160, 192, 256]) assert.ok(existsSync(new URL(`../assets/sound/${n}-44100-1-${br}.mp3`, import.meta.url)), `${n} ${br}`);
});

test('the mystery gets a clock after the clues and a note before the answer, without empty parts', () => {
  const b = show(); applyFrame(b, null, sections(b), false);
  assert.ok(b.mystery.parts.every((p) => p.script));
  for (const x of [b.intro, b.outro, ...b.mystery.parts]) x.audio = { url: 'x' };
  b.rundown = [{ id: 'intro', sting: 'open' }, { id: 'mystery', sting: 'mystery' }, { id: 'outro', sting: 'breath' }];
  const order = showOrder(b).map((x) => x.sting || x.script);
  assert.equal(order[order.indexOf('Clues.') + 1], 'think'); assert.equal(order[order.indexOf('reveal') + 1], 'Solution.');
});

test('a story from earlier in the week comes back as a follow-up, and unrelated ones do not', async () => {
  const { followUps } = await import('../lib/free-show.js');
  const week = [{ date: '2026-12-28', headline: 'Nvidia supplier Megaspeed investigated in Singapore over chips', gist: 'Officials opened a case.' }, { date: '2026-12-28', headline: 'Parks open new trails' }];
  const [a, b] = followUps([{ headline: 'Megaspeed charged in Singapore over Nvidia servers', gist: '' }, { headline: 'Library hires staff', gist: '' }], week, '2026-12-30');
  assert.equal(a.heard.day, 'Monday'); assert.equal(b.heard, undefined);
});
test('weekend plans cover Friday night to Sunday, once each, without noon placeholders or things nobody means', async () => {
  const { weekendEvents } = await import('../lib/specials.js');
  const e = (title, date, more = {}) => ({ title, date, venue: 'Venue ' + title, source: 'Ticketmaster', ...more });
  const list = weekendEvents([e('Rockets vs. Mavericks', '2027-01-02T01:30:00.000Z'), e('Rockets vs. Mavericks', '2027-01-02T01:30:00.000Z'), e('Sunday Service', '2027-01-03T16:00:00.000Z'), e('NYE Ball', '2027-01-01T03:00:00.000Z'),
    e('Salsa Party Sat 01/02', '2027-01-03T03:00:00.000Z', { source: 'Eventbrite · followed organizers', priceMin: 23.3 }), e('Caribbean Brunch', '2027-01-02T18:00:00.000Z', { source: 'Eventbrite' }), e('Monday Show', '2027-01-05T02:00:00.000Z')], new Date('2027-01-01T09:00:00Z'));
  assert.deepEqual(list.map((x) => x.title), ['Salsa Party', 'Rockets vs. Mavericks', 'Caribbean Brunch']);
  assert.deepEqual([list[0].day, list[0].time, list[0].price, list[2].time], ['Saturday', '9 PM', 'from $23', '']);
});
test('Longhorns facts say who, what sport, when and the score the right way round', async () => {
  const { hornsFacts, isHorns } = await import('../lib/specials.js');
  assert.match(hornsFacts({ state: 'post', won: false, opponent: 'Ohio State Buckeyes', utScore: '20', oppScore: '27', sport: 'football', when: 'yesterday' }), /lost to Ohio State Buckeyes 27 to 20 in football yesterday/);
  assert.match(hornsFacts({ state: 'pre', opponent: 'Wake Forest', sport: 'football', when: 'today', time: '4:00 PM', note: 'Rose Bowl' }), /play Wake Forest in football today at 4:00 PM Houston time, at a neutral site/);
  assert.ok(isHorns('Arch Manning leads Texas into Rose Bowl')); assert.ok(!isHorns('Texas A&M hires a coach')); assert.ok(!isHorns('Texas executions set to decline'));
});

test('contractions stay where people use them', () => {
  const say = (t) => cleanTurns([{ host: 'theo', text: t }], t).turns[0].script;
  assert.equal(say('The real takeaway here is the bigger picture.'), 'The real takeaway here is the bigger picture.');
  assert.equal(say('That is the catch, and there is more.'), 'That’s the catch, and there’s more.');
});
test('nothing cheerful follows a massacre', async () => {
  const { TRAGIC } = await import('../lib/studio-show.js');
  assert.ok(TRAGIC.test('34 Christians found beheaded after being abducted during service'));
});

test('a blockbuster trade reaches the top of the sports table even though no team is from here', async () => {
  const { sportsTable, bigSports } = await import('../lib/specials.js');
  const x = (title, outlet) => ({ title, outlet, link: 'https://x.test/' + outlet + title.length, published: '2026-12-29T19:00:00Z', summary: '' });
  const items = [x('Warriors trade Draymond Green to Wizards for Anthony Davis', 'ESPN'), x('Reports: Wizards trade Anthony Davis to Warriors', 'NBA.com'), x("What's next for Draymond Green after Wizards trade?", 'CBS Sports'), x('Anthony Davis to Warriors: Draymond Green era ends', 'SF Chronicle'),
    x('Rockets fall to Lakers', 'ESPN'), x('Best bets for Warriors and Wizards with Anthony Davis', 'Action'), x('Bruins edge Sabres in overtime', 'ESPN')];
  const table = sportsTable(items);
  assert.match(table[0].title, /Davis/); assert.equal(table[0].heat, 4); assert.ok(bigSports(table[0])); assert.ok(!bigSports(table.find((g) => /Bruins/.test(g.title))));
  assert.ok(!sportsTable(items, [{ headline: 'Warriors land Anthony Davis from Wizards' }]).some((g) => /Davis/.test(g.title)));
});
test('NFL facts keep winners, records and Houston times straight', async () => {
  const { nflFacts } = await import('../lib/specials.js');
  const t = nflFacts({ week: 17, games: [{ state: 'post', day: 'Thursday', away: { name: 'Detroit Lions', record: '12-3', score: 30 }, home: { name: 'Chicago Bears', record: '12-3', score: 20 } }, { state: 'pre', day: 'Sunday', time: '12 PM', away: { name: 'Houston Texans', record: '6-9' }, home: { name: 'Green Bay Packers', record: '9-6' } }] });
  assert.match(t, /Thursday: the Detroit Lions \(12-3\) beat the Chicago Bears \(12-3\) 30 to 20/); assert.match(t, /Sunday at 12 PM Houston time: the Houston Texans \(6-9\) at the Green Bay Packers/);
});

test('a group is told by its main headline, not a side story', async () => {
  const { sportsTable } = await import('../lib/specials.js');
  const x = (title, outlet, summary = '') => ({ title, outlet, link: 'https://x.test/' + outlet, published: '2026-12-29T19:00:00Z', summary });
  const [g] = sportsTable([x('Wake Forest unveils Rose Bowl helmets with red rose through logo', 'ESPN', 'A very long summary about helmets and roses and paint.'), x('Texas, Wake Forest prepare for Rose Bowl quarterfinal', 'WFAA'), x('Longhorns face Wake Forest in Rose Bowl quarterfinal with storm coming', 'Statesman')]);
  assert.equal(g.heat, 3); assert.doesNotMatch(g.title, /helmets/);
});

test('a Longhorns win never pushes out the biggest national story', async () => {
  const { starSports, sportsTable, bigSports } = await import('../lib/specials.js');
  const g = (title, heat, score) => ({ title, heat, score, move: true });
  const pool = [g('No. 2 Texas cruises past East Texas A&M', 3, 13), g('Texas prepares for the Rose Bowl', 6, 17), g('Sources: Davis to Warriors, Draymond to Wizards', 3, 10)];
  const stars = starSports(pool);
  assert.equal(stars.length, 2); assert.match(stars[0].title, /Davis/); assert.match(stars[1].title, /Rose Bowl/);
});

test('football headlines never decide the Big Story, and Cuba and Cuban count as one subject', async () => {
  const { dayTopic, CRASS } = await import('../lib/studio-show.js');
  const g = (title, cat = 'top') => ({ title, cat });
  const pool = [g('Oregon Ducks beat Cougars', 'sports'), g('Oregon State loses star', 'sports'), g('Oregon rolls in Alamo Bowl', 'sports'), g('Sister of woman killed by Oregon cop speaks out'),
    g('White House notifies Congress on Cuba'), g('Cuban regime remains entrenched'), g('Strikes on Cuba draw questions')];
  assert.deepEqual(dayTopic(pool), { topic: 'cuba', times: 3 });
  assert.ok(CRASS.test('He Rejects Idea He Married His Daughter')); assert.ok(!CRASS.test('Texas teachers could get $1,000 a year'));
});
test('the NFL race story is told once', async () => {
  const { isNflRace, starSports } = await import('../lib/specials.js');
  assert.ok(isNflRace('NFL Week 17 playoff picture: Clinching scenarios for postseason spots, divisions'));
  assert.ok(!isNflRace('Sources: Warriors land Anthony Davis, ship Draymond Green to Wizards'));
  assert.equal(starSports([{ title: 'NFL playoff picture: Week 17 clinching scenarios', heat: 5, score: 15 }]).length, 0);
});

test('a second report on the Big Story is spotted from its article', async () => {
  const { sameSubject } = await import('../lib/free-show.js');
  const s = { headline: 'Rubio spoke with Castro grandson', sectionKey: 'big', material: 'Cuba said. In Cuba. Cuban leaders. Cuba denied. The Cuban envoy.' };
  assert.ok(sameSubject(s, 'cuba')); assert.ok(!sameSubject({ ...s, deep: true }, 'cuba')); assert.ok(!sameSubject({ ...s, material: 'Cuba once.' }, 'cuba')); assert.ok(!sameSubject(s, undefined));
});

test('a segment opens with its name and its stories, and only when that list is still right', async () => {
  const { opener, cleanStart } = await import('../lib/showrunner.js');
  const stories = [{ id: 'a', headline: 'Houston seniors stranded by broken elevators', gist: 'Both elevators are out.' }, { id: 'b', headline: 'Fire near Bryan is out', gist: 'The evacuation was lifted.' }];
  const sec = { key: 'houston', title: 'Around Houston', stories, menu: { ids: 'a,b', line: 'seniors stranded by broken elevators, and the fire near Bryan' } };
  assert.equal(opener(sec), 'This is Around Houston. Two stories: seniors stranded by broken elevators, and the fire near Bryan.');
  assert.equal(opener({ ...sec, stories: stories.slice(0, 1) }), 'This is Around Houston.');
  assert.equal(cleanStart('While California deals with that storm delay, the sports world is waiting on news.'), 'The sports world is waiting on news.');
  assert.equal(cleanStart('The pool opened.'), 'The pool opened.');
});

test('a look back at the year is never the Big Story', async () => {
  const { ROUNDUP } = await import('../lib/studio-show.js');
  for (const x of ['2026: a year in art on The Verge', '4 tiny tweaks to help you', 'You may qualify for more help. Here\'s how']) assert.ok(ROUNDUP.test(x), x);
  assert.ok(!ROUNDUP.test('Oil prices jump 6% on report Trump is weighing major new strikes on Iran'));
});

test('the sports segment says the scores come first', async () => {
  const { opener } = await import('../lib/showrunner.js');
  const sec = { key: 'sports', title: 'The Sports Desk', scores: true, stories: [{ id: 'a', headline: 'Cowboys receiver fined $100K for skipping interviews', gist: '' }], menu: { ids: 'a', line: 'a Cowboys receiver fined for skipping interviews' } };
  assert.equal(opener(sec), 'This is The Sports Desk. The scores first, then a Cowboys receiver fined for skipping interviews.');
});

test('claiming lives is not a claim', async () => {
  const { plainVerbs } = await import('../lib/transitions.js');
  assert.equal(plainVerbs('the crash, claiming the lives of twenty-eight skaters'), 'the crash, claiming the lives of twenty-eight skaters');
  assert.equal(plainVerbs('claiming the vote was unfair'), 'saying the vote was unfair');
});

test('a weather alert is said plainly, and English soccer is not the day\'s big sports story', async () => {
  const { alertLine } = await import('../lib/free-show.js'); const { starSports } = await import('../lib/specials.js');
  assert.equal(alertLine({ event: 'Dense Fog Advisory', headline: 'Dense Fog Advisory issued January 1 at 1:04AM CST until January 1 at 9:00AM CST by NWS Houston/Galveston TX' }), 'There’s a dense fog advisory until 9 AM');
  assert.equal(starSports([{ title: 'Key transfer questions Man United must answer this January', outlet: 'ESPN', heat: 6, score: 20, move: true }]).length, 0);
});

test('"World" is not a news subject, and a year-ahead piece is never the Big Story', async () => {
  const { nameWords, ROUNDUP } = await import('../lib/studio-show.js');
  assert.ok(!nameWords('What the World Can Expect in 2027').has('world')); assert.ok(ROUNDUP.test('The year ahead: What the world can expect in 2027'));
  assert.ok(nameWords('Trump weighs strikes on Iran').has('iran'));
});
test('magazine stories get their own segment, skip shopping and dieting, and come from different outlets', async () => {
  const { LIFE_JUNK } = await import('../lib/free-show.js'); const { desk } = await import('../lib/editor.js');
  const { arrange, sectionOf } = await import('../lib/showrunner.js');
  assert.equal(desk({ life: true, cat: 'culture', title: 'Scientists say naps help' }), 'life');
  for (const x of ['This Sculpting Brush Is On Sale', 'The Best Running Shoes for 2027', 'A 7-Day Detox Plan']) assert.ok(LIFE_JUNK.test(x), x);
  assert.ok(!LIFE_JUNK.test('This Nighttime Habit Could Be a Key Indicator of Dementia'));
  const s = (title, name) => ({ title, headline: title, section: 'life', sources: [{ name }] });
  const got = arrange([s('Naps and memory', 'Prevention'), s('Walking after dinner', 'Prevention'), s('Strange galaxy found', 'Live Science')], 9);
  assert.deepEqual(got.map((x) => x.sources[0].name), ['Prevention', 'Live Science']); assert.ok(got.every((x) => sectionOf(x) === 'life'));
});

test('essays about the year to come are not news', async () => {
  const { AHEAD } = await import('../lib/studio-show.js');
  assert.ok(AHEAD.test('If 2026 was a hinge year, 2027 will be a test of endurance')); assert.ok(!AHEAD.test('Medicaid work rules start in 2027'));
});

test('the Longhorns football game is read first and a failed scores request is tried again', async () => {
  const { scoreLines } = await import('../lib/free-show.js');
  const g = (league, a, b, x) => ({ league, houston: true, teams: [{ name: a, score: '70' }, { name: b, score: '50' }], ...x });
  const lines = scoreLines([g('NBA', 'Dallas Mavericks', 'Houston Rockets', { state: 'upcoming', houstonTime: '7:30 PM' }), g('NCAAW', 'Texas Longhorns', 'Georgia Lady Bulldogs', { state: 'final' }),
    g('NCAAW', 'Houston Christian Huskies', 'Islanders', { state: 'final' }), g('CFB', 'Missouri Tigers', 'Baylor Bears', { state: 'final' }), g('CFB', 'Texas Longhorns', 'Wake Forest Demon Deacons', { state: 'upcoming', houstonTime: '7:00 PM', big: true })]);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /Longhorns play the Wake Forest Demon Deacons at 7:00 PM/);
  const { board } = await import('../lib/scores.js');
  const real = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; return calls === 1 ? new Response('', { status: 503 }) : Response.json({ events: [] }); };
  try { assert.deepEqual(await board({ sport: 'football', league: 'college-football', label: 'CFB' }, '20270101', { wait: 1 }), []); assert.equal(calls, 2); } finally { globalThis.fetch = real; }
});

test('a Longhorns game that moves to tomorrow is told as news', async () => {
  const { longhornsStory, isHorns } = await import('../lib/specials.js');
  assert.ok(isHorns('Rose Bowl moved to Saturday as Texas waits out the storm'));
  const real = globalThis.fetch, now = Date.parse('2027-01-01T20:00:00Z');
  const team = (displayName, homeAway) => ({ homeAway, score: '0', team: { displayName, shortDisplayName: displayName } });
  globalThis.fetch = async (u) => Response.json({ events: String(u).includes('college-football') ? [{ id: '77', date: '2027-01-02T21:00Z', status: { type: { state: 'pre' } }, competitions: [{ notes: [{ headline: 'College Football Playoff Quarterfinal at the Rose Bowl Game Pres. by Prudential' }], competitors: [team('Wake Forest Demon Deacons', 'home'), team('Texas Longhorns', 'away')] }] }] : [] });
  try {
    const s = await longhornsStory([], { pm: true, told: '77:pre', earlier: { gist: 'They play today at 7:00 PM.' }, now });
    assert.match(s.headline, /moved to tomorrow at 3:00 PM/);
    assert.match(s.change, /^Rose Bowl Game: This game was due to be played today/);
    assert.match(s.material, /out of date/);
  } finally { globalThis.fetch = real; }
});
