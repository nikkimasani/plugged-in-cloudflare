/**
 * Plugged In: send your newsletters from Gmail to the morning show.
 *
 * Runs in your own Google account (script.google.com), at about 1 AM and
 * 2 PM each day. It finds the newsletters listed in SENDERS from the last day, turns
 * each one into plain text and posts it to Plugged In. Nothing is changed in
 * your inbox except a "Plugged In" label on newsletters it has sent.
 *
 * Setup (one time):
 *   1. Open https://script.google.com, click New project, paste this file.
 *   2. Project Settings (gear) → Script properties → Add:
 *        INBOX_KEY = the inbox key Claude gave you
 *   3. Pick "setup" in the function menu and click Run. Approve the Gmail
 *      permission when Google asks (it's your own script).
 *   That's it. "sendNow" sends today's newsletters immediately if you want to test.
 */

const ENDPOINT = 'https://plugged-in-six.vercel.app/api/newsletters';

// Add or remove senders here. Anything Gmail search accepts works.
const SENDERS = [
  'crew@morningbrew.com',
  'news@daily.therundown.ai',
  'theaireport@mail.beehiiv.com',
  'lenny@substack.com',
  'techscoop@substack.com',
  'dailyskimm@morning7.theskimm.com',
  'skimmhq@theskimm.com',
  'nytdirect@nytimes.com',
  'todaysheadlines-noreply@nytimes.com',
  'breakingnews@nytimes.com',
  'ascensionbrief@mail2.robly.com',
  'plotdigest@customer.robly.com',
  'emsnownews@mail2.robly.com',
  'theathletic@e1.theathletic.com',
  'news@fanrecap.com',
  'thescene@substack.com',
  'dailyjokedrop@mx.robly.com',
  'dailydigest@email.join1440.com',
  'thetechbuzz@mail.beehiiv.com',
  'bayareatimes@bayareatimes.com',
  'post@substack.com',
  // Reddit's trending / digest emails (turn on in Reddit → Settings → Emails).
  'noreply@redditmail.com',
];

const LABEL = 'Plugged In';

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendNow').timeBased().everyDays(1).atHour(1).inTimezone('America/Chicago').create();
  // Again mid-afternoon, for the drive-home show.
  ScriptApp.newTrigger('sendNow').timeBased().everyDays(1).atHour(14).inTimezone('America/Chicago').create();
  sendNow();
}

function sendNow() {
  const key = PropertiesService.getScriptProperties().getProperty('INBOX_KEY');
  if (!key) throw new Error('Add INBOX_KEY under Project Settings → Script properties first.');
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const query = `from:(${SENDERS.join(' OR ')}) newer_than:2d -label:"${LABEL}"`;
  const threads = GmailApp.search(query, 0, 80);
  const items = [];
  threads.forEach((thread) => {
    thread.getMessages().forEach((m) => {
      if (Date.now() - m.getDate().getTime() > 2 * 86400e3) return;
      const from = m.getFrom();
      items.push({
        id: m.getId(),
        from: (from.match(/<([^>]+)>/) || [null, from])[1],
        fromName: from.replace(/<[^>]+>/, '').replace(/"/g, '').trim(),
        subject: m.getSubject(),
        date: m.getDate().toISOString(),
        text: toText(m.getBody()).slice(0, 8000),
      });
    });
  });
  if (!items.length) { console.log('No new newsletters.'); return; }
  const res = UrlFetchApp.fetch(ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-inbox-key': key },
    payload: JSON.stringify({ items }),
    muteHttpExceptions: true,
  });
  console.log(res.getResponseCode(), res.getContentText());
  if (res.getResponseCode() === 200) threads.forEach((t) => t.addLabel(label));
}

// Newsletter HTML → readable text (drops styles, scripts, tracking and footers).
function toText(html) {
  let t = String(html)
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');
  const cut = t.search(/unsubscribe|update your preferences|manage your subscription/i);
  if (cut > 800) t = t.slice(0, cut);
  return t.trim();
}
