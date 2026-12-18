import {poems,comedy,codeJokes,puns,originals} from './anthology.js';
import {POEMS} from './poems.js';
import {jokes} from './quiz-data.js';
import {dailyJoke} from '../experience.js';
const key=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const distinct=(rows,fn)=>[...new Map(rows.map(x=>[key(fn(x)),x])).values()];
const all=distinct([...originals,...jokes,...comedy,...codeJokes,...puns,...Array.from({length:35},(_,i)=>{
  const x=dailyJoke(new Date(1704100000000+i*86400000).toISOString().slice(0,10),false);
  return [x.setup,x.punchline];
})],x=>x[0]);
const shuffleKey=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
const library=distinct(all,x=>x[1]).sort((a,b)=>shuffleKey(a[0])-shuffleKey(b[0]));
const poetry=distinct([...POEMS.filter(x=>!x.season),...poems],x=>x.title);
export function variety(n){
  const [setup,punchline]=library[n%library.length];
  return {joke:{setup,punchline,placement:'outro'},poem:poetry[(Math.floor(n/2)*11)%poetry.length]};
}

export const bonusWords=('acorn actor adapt admit adopt adore adult after again agent agile agree ahead alarm album alert alike alive allow alone along aloud alpha alter among angel angle angry ankle apple apply apron arena argue armor aroma arrow aside asset atlas audio audit avoid awake award aware awful bacon badge baker ballet basic beach beard beast begin belly below bench berry birth black blade blame blank blend blind block bloom blues board boast bonus boost boots bound brain brand brave bread break brick bride bring broad brown brush build built bunch cabin cable candy carry catch cause chain chair chalk charm chase cheap check chest chief child chill choir civil claim class clean clear clerk click climb clock close cloud coach coast color comic coral couch court cover craft cream creek crime cross crowd crown daily dance doubt dream dress drink drive early earth eight elbow empty enjoy entry equal error event exact extra faith false fault favor field fifth fifty fight final first floor flour focus force frame fresh front fruit funny giant glass glove goals grade grain grand grant grape grass great green group guard guess guest guide happy heart heavy hello honor horse hotel house human ideal image jewel judge juice knife known label large laser laugh learn leave lemon level light limit local lucky magic major mango match maybe metal meter minor model money month motor mouse mouth movie music never night noise north nurse ocean offer order other owner paint panel paper party peace pearl phone photo piano piece pilot pitch place plain plane plant plate point power press price pride print prize proud queen quick quiet radio raise reach ready river round route royal rules scale scene score sense serve seven share sharp sheet shelf shift shirt short sight skill sleep slide small smart smile sound south space speak speed sport stage stand start state steel stick still stock stone store storm story study style sugar sweet table teach thank their theme there thing think third three tiger title today topic total touch tower track trade train treat trial truck trust truth under union value video visit voice watch water wheel where white whole woman world write young zebra abbey abide abled abode above abuse abyss acute adage added adept adopt afire aging aisle alarm algae alien align alloy amble amend ample angry annex apply arise armed array ashes atlas attic audio avail awake bacon bagel banjo barge basic basil batch baton bayou beard began being bench berry bingo birch birth blade blast blaze bleak bless blind bliss blond blood bloom blunt board bonus boost booth boxer braid brake brass bread breed brick bride brief brink brisk brush cable cache camel canal canoe cargo carve cedar charm chart chase cheek cheer chess chili china cider civic clash cloak cloth clown coast cobra cocoa colon comet coral couch count cover crack crane crash creek crisp crop crown curve cycle dairy dawn dealt death delay dense diner dirty ditch diver dozen draft drama drill drink eagle early earth ebony eight elder elite empty enemy enjoy enter equal erase essay event every exact exist extra fable faith fancy feast fence ferry fiber field fiery final flame flash fleet float flood floor fluid flute focus force forge forth forty fresh front frost fruit funny ghost giant globe grace grain grape grass green grief grind guard habit handy heart heavy honey honor horse human humor ideal image inner input issue ivory jeans jelly joint joust judge knife knock known labor layer lease least lemon light limit lodge logic lunch maple march metal might model moral mount music named nerve north novel nurse ocean opera orbit order paint panel paper patch phase phone piano pilot pitch pizza place plain plant plaza point prime print prize proof queen quest quick quiet radar radio rainy raise ranch range reach ready reply ridge right river robin robot rocky rough round royal scale scene scope score scout sense serve shape share sharp shelf shell shift shirt short sight skill sleep slide smart smile solar solid space speak speed spell split sport spray stage stand stars start state steam steel stick stone storm story sugar sweet teach thank theme throw tiger title touch tower trade trail train trend truck truth urban usage valid venue voice water wheel width world worth youth').split(' ').filter(x=>x.length===5);

const settings=['bakery','theater','gallery','hotel','studio','bookshop','arena','museum','craft fair','office','library','restaurant','station','warehouse','café','workshop','observatory'];
const objects=['silver key','signed photo','prize envelope','antique clock','bronze medal','sealed letter','gift basket','vintage camera','gold watch','blue notebook','travel journal','pearl necklace','glass trophy','ticket roll','leather satchel','painted vase','red umbrella','coin collection','framed sketch'];
const marks=['badge','wristband','uniform','lanyard','visor','apron','cap','jacket','scarf','armband'];
export function mysteryFor(n){
  const place=settings[n%17],item=objects[n%19],mark=marks[n%10];
  const names=['Jo','Drew','Sal','Kit','Nora','Ben','Kai','Priya','Lee','April','Cam'];
  const colors=['red','green','blue','gold','purple'];
  const suspects=[0,1,2].map(i=>({name:names[(n+i)%11],who:'Staff member',color:colors[(Math.floor(n/3)+i)%5]}));
  for(const s of suspects)s.statement='My '+mark+' was '+s.color+'.';
  // A shuffled block of three guarantees equal odds and never more than two in a row.
  const culprit=(Math.floor(n/3)*17%7+n*(Math.floor(n/3)%2+1))%3;
  const a=suspects[culprit],b=suspects[(culprit+1)%3],c=suspects[(culprit+2)%3];
  const time=(n%9+1)+' o’clock';
  const alibis=[
    'was in the audience of a live show across town',
    'was on a train between stations several miles away',
    'was signing books on a live stream in another city',
    'was running a race on the other side of town',
    'was inside a stalled elevator in the next building',
    'was on a flight over the Gulf',
    'was playing in a televised tennis match out of state',
    'was diving with an instructor out at sea'
  ];
  const alibi=alibis[Math.floor(n/4)%alibis.length];
  const cluesFor=[
    ['A cyclist riding past saw a '+a.color+' '+mark+' on the thief.','A second witness confirmed the color.'],
    ['The camera rules out the person in '+b.color+'.',c.name+' '+alibi+' at the time.'],
    ['The thief wore either '+c.color+' or '+a.color+'.','A verified time stamp confirms '+c.name+' '+alibi+' throughout the theft.'],
    [b.name+' '+alibi+' when it happened.','An unbroken recording shows the person wearing '+c.color+' never entered the building.']
  ];
  const variant=n%4;
  const clues=cluesFor[variant],reason=[
    'Only '+a.name+' wore that color.',
    'The camera clears '+b.name+' and the alibi clears '+c.name+'.',
    c.name+' has a verified alibi, leaving only '+a.color+'.',
    b.name+' was away and '+c.name+' never went inside.'
  ][variant];
  if(variant===0)clues[0]=['A cyclist','A delivery driver','A reporter','A passing jogger','A dog walker','A tourist','A crossing guard','A bus driver'][Math.floor(n/4)%8]+' saw a '+a.color+' '+mark+' on the thief.';
  return {v:2,type:'minute',title:'The missing '+item+' at the '+place,scene:'At '+time+', the '+item+' vanished from the '+place+'. One of these three people took it alone. The camera confirms their colors and nobody changed clothes.',suspects,clues,culprit,question:'Who took the '+item+'?',reveal:a.name+'. '+reason};
}

const choices=[
 ['free concerts for life','free flights for a year','Flights. I’ve already got the window seat picked out.','Concerts for me. No packing required.'],
 ['pause time','rewind ten minutes','Rewind. Especially after I hit send.','Pause. I could finish my coffee while it’s hot.'],
 ['own a bookstore','run a bakery','Bookstore. I’d eat the bakery inventory.','Bakery. Quality control is important.'],
 ['front row at every game','dinner with your favorite player','Front row, easily.','Dinner. I’ve got questions about that last play.'],
 ['a chef','a chauffeur','A chauffeur. Have you seen rush hour?','Chef. I’m ready to retire from deciding what’s for dinner.'],
 ['a beach sunrise','a mountain sunset','Sunset. We can sleep in.','Sunrise. First dibs on the beach.'],
 ['a surprise weekend trip','a perfectly planned day off','The trip. Just tell me what shoes to pack.','Day off. My plan has a nap in it.']
];
export function challengeFor(n,truths){
  const i=Math.floor(n*0.61803398875)%3;
  const [a,b,theo,maya]=choices[n%choices.length];
  return {claim:truths.statements[i],answer:i!==truths.lie,why:i===truths.lie?truths.explain:truths.statements[i],a,b,theo,maya};
}
