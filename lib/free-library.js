import { catalog } from './reading.js';
import { words } from './lexicon.js';
import { places } from './quiz-data.js';
import {variety,bonusWords,mysteryFor,challengeFor} from './variety.js';
import { bookKey, bookFeedbackPath } from './bookshelf.js';
import { loadJSON } from './store.js';
import { jokeLine } from '../experience.js';

const entries=Object.keys(words);
const five=[...new Set([...entries.filter(x=>x.length===5),...bonusWords])];
const clues=entries.filter(x=>x.length>=5 && x.length<10 && words[x].length<130);
const longer=entries.filter(x=>x.length>6);
const pick=(a,n)=>a[n%a.length];
const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const shelf=[...catalog,
  ['Funny Story','Emily Henry','romance','Two people dumped by their partners end up sharing a home and invent a relationship for the benefit of their exes.'],
  ['The Measure','Nikki Erlick','speculative fiction','Everyone receives a box holding a string that reveals how long they will live. Eight strangers have to decide whether to look.'],
  ['Anxious People','Fredrik Backman','contemporary fiction','A failed bank robbery spills into an apartment viewing. The hostages turn out to have quite a few secrets of their own.'],
  ['The Thursday Murder Club','Richard Osman','mystery','Four retirement village friends trade case files for a real investigation when a developer turns up dead.'],
  ['Book Lovers','Emily Henry','romance','A literary agent agrees to a small-town getaway with her sister and keeps running into a particularly irritating editor.'],
  ['Before the Coffee Gets Cold','Toshikazu Kawaguchi','speculative fiction','One chair in a Tokyo café lets visitors revisit a moment in their past. The coffee sets the time limit.'],
  ['The Vanishing Half','Brit Bennett','historical fiction','Twin sisters leave their Louisiana hometown and build very different lives. Their daughters eventually cross paths.'],
  ['Crying in H Mart','Michelle Zauner','memoir','The musician retraces her relationship with her mother through Korean cooking, memory and the work of grieving.'],
  ['The Flatshare','Beth O’Leary','romance','Two strangers split the rent on one bed by keeping opposite schedules. Their notes around the apartment start to get personal.'],
  ['The Guest List','Lucy Foley','mystery','A wedding on a remote Irish island brings old grudges together just as a storm cuts the guests off.'],
  ['Remarkably Bright Creatures','Shelby Van Pelt','contemporary fiction','A widow working the night shift at an aquarium strikes up a friendship with an octopus who knows more than she realizes.'],
  ['The Seven Year Slip','Ashley Poston','romance','A book publicist meets a man in her late aunt’s apartment. In his version of the apartment, it is seven years earlier.'],
  ['The Midnight Library','Matt Haig','speculative fiction','A library between life and death gives Nora a chance to enter lives shaped by decisions she never made.'],
  ['The Book Thief','Markus Zusak','historical fiction','In wartime Germany, a girl shares stolen books with neighbors sheltering from air raids. Death narrates her story.'],
  ['Devotions','Mary Oliver','poetry','A collection spanning decades of close attention to ordinary encounters with birds, trees and the changing seasons.'],
  ['The Inheritance Games','Jennifer Lynn Barnes','mystery','A teenager inherits a fortune from a stranger, along with a mansion full of puzzles and the family he left out.'],
  ['A Man Called Ove','Fredrik Backman','contemporary fiction','A widower with strict rules for his neighborhood finds himself needed when a family moves in across the street.'],
  ['The Hating Game','Sally Thorne','romance','Two assistants turn their shared office into a competition. A promotion forces them to reconsider what they want.'],
  ['Educated','Tara Westover','memoir','Raised outside the school system in rural Idaho, Westover pieces together an education and questions the history her family taught her.'],
  ['Dark Matter','Blake Crouch','speculative fiction','A Chicago physicist wakes up in a life where he chose his career over his family and tries to find a way home.']
];
const prompts=['Which small win would you like to repeat tomorrow?', 'What book would you love to read for the first time again?', 'What would you do with a completely free Saturday?', 'Which meal reminds you of a person you miss?', 'What is one thing you learned this week that surprised you?', 'Which song belongs on the soundtrack to your drive home?', 'What hobby would you try if being bad at it were part of the fun?'];
const riddles=[
 ['What gets wetter as it dries?', 'A towel.'],['What has keys and space but no rooms?', 'A keyboard.'],
 ['What can travel around the world without leaving its corner?', 'A postage stamp.'],
 ['What disappears the moment you say its name?', 'Silence.'],['What belongs to you but other people use more often?', 'Your name.'],
 ['What has a spine and many leaves but no branches?', 'A book.'],['What has a head and a tail but no body?', 'A coin.'],
 ['What gets bigger the more you take away?', 'A hole.'],['What has a neck but no head and wears a cap?', 'A bottle.'],
 ['What has cities but no buildings and rivers but no water?', 'A map.'],['What can fill a room without taking up space?', 'Light.']
];
export function vocabulary(text){
  const term=(text.toLowerCase().match(/[a-z]{7,}/g)||[]).find(w=>Object.hasOwn(words,w));
  return term?{term,definition:'Webster’s historical definition: '+words[term],inContext:text.split(/(?<=[.!?]) /).find(l=>l.toLowerCase().includes(term))}:null;
}
function quiz(q,correct,pool,n,why){
  const options=[...new Set(pool.filter(x=>x!==correct))].slice(0,3);
  const answer=(n*7+Math.floor(n/5))%4;
  options.splice(answer,0,correct);
  return {q,answer,options,why};
}
const rotate=(a,n)=>[...a.slice(n%a.length),...a.slice(0,n%a.length)];
export function puzzleSet(n){
  const rows=rotate(places,n);
  const [country,city,region]=rows[0];
  const [other,capital]=rows[7];
  const term=pick(longer,n);
  const novel=pick(catalog,n*71);
  const authors=[...new Set(rotate(catalog,n).map(x=>x[1]).filter(x=>x!==novel[1]))];
  const questions=[
    quiz('Which city is the capital of '+country+'?',city,rows.slice(1).map(x=>x[1]),n,city+' is the capital of '+country+', in '+region+'.'),
    quiz('Which word fits this historical dictionary clue? '+words[term],term,rotate(longer,n+1),n+1,'Webster’s gives this meaning for '+term+'.'),
    quiz('Which country has its capital in '+capital+'?',other,rows.slice(8).map(x=>x[0]),n+2,capital+' is the capital of '+other+'.')
  ];
  const lie=(n+1)%3, facts=rows.slice(12,15);
  const truths={topic:'Capital cities · '+facts[0][0],statements:facts.map(([name,c],i)=>(i===lie?rows[16][1]:c)+' is the capital of '+name+'.'),lie,explain:facts[lie][1]+' is the capital of '+facts[lie][0]+'.'};
  if(n%2===0){
    const extra=pick(longer,n+900);
    questions[2]=quiz('Which definition does Webster’s give for '+extra+'?',words[extra],rotate(longer,n+902).slice(0,8).map(x=>words[x]),n+2,extra+'. '+words[extra]);
  }
  if(n%3!==0)questions[2]=quiz('Who wrote '+novel[0]+'?',novel[1],authors,n+2,novel[1]+' wrote '+novel[0]+'. '+novel[3]);
  if(n%5===0){
    const a=n%19+12,b=n%7+3,total=a*b;
    questions[1]=quiz('A theater has '+a+' rows with '+b+' seats each. How many tickets can it sell?',String(total),[total+b,total-b,total+a].map(String),n+1,a+' times '+b+' is '+total+'.');
  }
  const answer=pick(five,n);
  const word={answer,hint:words[answer]||'Starts with '+answer[0].toUpperCase()+'. Vowels in order: '+(answer.match(/[aeiou]/g)||[]).join(' '),why:words[answer]?'From Webster’s historical dictionary.':'Daily five-letter challenge.'};
  const target=pick(clues,n+97);
  const [q,a]=n%89===0?pick(riddles,Math.floor(n/89)):['I have '+target.length+' letters. I start with '+target[0].toUpperCase()+' and end with '+target.at(-1).toUpperCase()+'. My dictionary clue is '+words[target]+' What word am I thinking of?',target+'.'];
  return {truths,word,riddle:{q,a},trivia:{questions},fact:{title:'A stop in '+rows[4][2],text:rows[4][1]+' is the capital of '+rows[4][0]+'.'}};
}
async function bookFor(day,genre,recent){
  if(!genre&&recent.length&&day%3!==0){
    const votes=await Promise.all(recent.slice(0,3).map(id=>loadJSON(bookFeedbackPath(id)).catch(()=>null)));
    genre=votes.find(x=>x?.action==='more'&&x.genre)?.genre;
  }
  const choices=shelf.filter(x=>x[2]===genre), rest=shelf.filter(x=>x[2]!==genre);
  const ranked=choices.length && day%3 ? [...rotate(choices,day),...rotate(rest,day)] : rotate(shelf,(day*137)%shelf.length);
  for(const [title,author,category,blurb] of [...ranked.filter(x=>!recent.includes(bookKey(x[0],x[1]))),...ranked].slice(0,5)){
    const id=bookKey(title,author);
    const entry=await loadJSON(bookFeedbackPath(id)).catch(()=>null);
    if(!['read','less'].includes(entry?.action))return {title,author,genre:category,blurb,id};
  }
}
export async function extrasFor(date,pm,profile,prior){
  const day=Math.floor(Date.parse(date+'T12:00:00Z')/86400000), n=day*2+Number(pm);
  const {riddle,word,trivia,truths,fact}=puzzleSet(n);
  const {joke,poem:verse}=variety(n);
  const challenge=challengeFor(n,truths);
  const title=pick(catalog,17*n+13);
  const alternate=pick(catalog,17*n+19);
  if(n%3!==0 && alternate[1]!==title[1]){
    challenge.answer=n%2===0;
    challenge.claim=(challenge.answer?title:alternate)[1]+' wrote '+title[0]+'.';
    challenge.why=title[0]+' was written by '+title[1]+'.';
  }
  const mystery=mysteryFor(n);
  const poem=profile.moment==='off'||pm||profile.moment==='question'||profile.moment==='reflection'?null:verse;
  const mood=String(profile.mood||'');
  const preference=profile.genre||(/funny|cozy|love/i.test(mood)?'romance':/suspense|thrill/i.test(mood)?'mystery':/future|escape/i.test(mood)?'speculative fiction':'');
  const book=prior?.games?.spark?.book||await bookFor(n,preference,profile.recentBooks||[]);
  const spark={poem,book,fact};
  const games={challenge,word,trivia,truths,joke,riddle,mystery,spark};
  const group=(id,lines)=>({id,parts:lines.filter(Boolean).map((script,i)=>({id:id+'-'+i,host:script===challenge.theo?'theo':script===challenge.maya||script.startsWith('Would you rather')?'maya':i%2?'theo':'maya',script}))});
  const prompt=pick(prompts,day);
  return {games,
    intro:{id:'intro',host:'maya',script:(pm?'Good evening, Nikki. Welcome to the drive home.':'Good morning, Nikki.')+' You’re plugged in with Maya and Theo. Here’s today’s riddle. '+riddle.q+' We’ll have the answer at the end.'},
    spark:group('spark',[poem?poem.title+', by '+poem.author+'. '+poem.lines.join(' '):profile.moment!=='off'&&prompt,
      'A quick trip around the world. '+fact.text,book&&'On the bookshelf, '+book.title+' by '+book.author+'. '+book.blurb,
      ...(['informative','relaxing'].includes(profile.showMood)?[]:['Would you rather choose '+challenge.a+' or '+challenge.b+'?',challenge.theo,challenge.maya])]),
    trivia:group('trivia',trivia.questions.flatMap((x,i)=>['Question '+(i+1)+'. '+x.q+' '+x.options.map((o,j)=>letters[j]+'. '+o+'.').join(' '),'The answer is '+letters[x.answer]+'. '+x.why])),
    mystery:group('mystery',[mystery.title+'. '+mystery.scene,mystery.suspects.map(x=>x.name+' says, '+x.statement).join(' '),mystery.clues.join(' ')+' '+mystery.question,'The solution. '+mystery.reveal]),
    outro:{id:'outro',host:'maya',script:'The answer to our riddle is '+riddle.a+' And one last laugh. '+jokeLine(joke)+(pm?' Enjoy your evening.':' Have a good day, Nikki.')}};
}
