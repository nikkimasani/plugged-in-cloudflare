import {sensitiveTopic,lightStory,transitionScript} from './transitions.js';

const positive=/\b(rescued|reunited|scholarships?|restored|donates?|fundraiser|volunteers?|breakthrough|wins award|community garden|free meals)\b/i;
const science=/\b(spacecraft|nasa|telescope|asteroid|scientists?|researchers?|astronom\w+|discovery|fossils?|oceanography)\b/i;
export function desk(x) {
  if(x.life)return 'life';
  if(x.cat==='sports'||x.cat==='politics')return x.cat;
  if(positive.test(x.title)&&!sensitiveTopic(x.title))return 'good';
  if(science.test(x.title))return 'science';
  return x.cat;
}

export function context(lines){
  const fields={};
  for(const line of lines.slice(1)){
    for(const [key,pattern] of [
      ['Who is affected',/\b(?:residents|customers|families|students|drivers|employees|workers|patients|eligible|commuters|households)\b/i],
      ['What led up to it',/\b(?:previously|last year|last month|began in|stemmed from|following|years ago|since \d{4})\b/i],
      ['What happens next',/\b(?:next week|will begin|set to|deadline|takes effect|scheduled|will vote|expected to|will open)\b/i],
      ['Why it matters',/\b(?:will cost|means that|because|will affect|could lead|must pay|will receive|as a result)\b/i]
    ])if(!fields[key]&&pattern.test(line)){fields[key]=line;break;}
  }
  return fields;
}

const lines=[
 [/free admission|free entry/i,'That leaves more room in the budget for snacks.','Free admission, yes. My snack budget is a separate conversation.','I like the ticket price. Now let’s talk parking.'],
 [/festival|concert|tour dates/i,'Time to check the group chat.','I need a friend who actually buys the tickets before we talk ourselves out of it.','Let’s settle the important question. Who’s driving?'],
 [/cookbook|recipe|bakery/i,'How many dishes does that leave in the sink?','You handle the recipe. I volunteer for quality control.','I’m listening, especially if someone else does the cleanup.'],
 [/premiere|movie theater|box office/i,'Sweet or salty popcorn?','I’d like a trailer that leaves at least one surprise.','My favorite seat is wherever I can put my feet up.'],
 [/book club|novel|bookshelf/i,'Another one for the nightstand.','At this point my reading list needs its own calendar.','I’ll read one chapter. We both know how that ends.'],
 [/space telescope|meteor shower/i,'Here’s hoping for clear skies.','I’m setting an alarm for that one.','How far out of town do you think we need to drive to see the stars?'],
 [/museum|exhibition/i,'I can already see myself getting lost in the gift shop.','I always start with a plan and spend an hour in the first room.'],
 [/puppy|puppies|kittens/i,'I already know which photo is going in the group chat.','I’m going to need a few more pictures. For research.'],
 [/coffee|espresso/i,'You’ve got my attention. I’m on cup number two.','I’m still working on the whole one cup a day thing.'],
 [/marathon|fun run|5k\b/i,'I’ll cheer from the breakfast spot at the finish line.','That’s a pretty good reason to dust off the running shoes.'],
 [/garden|wildflower/i,'My windowsill could use a little inspiration.','I’m starting small. One plant, one reminder to water it.'],
 [/album|playlist/i,'That’s one for the ride home.','I’ll give it the car speaker test.']
];
export function handoffs(stories,seed,mood){
  const used=new Set();
  for(const [i,s] of stories.entries()){
    delete s.toss;
    const next=stories[i+1];
    if(!lightStory(s)||!lightStory(next)||mood==='informative'||mood==='relaxing')continue;
    const row=lines.find(([p])=>p.test(s.headline));
    if(!row||used.has(row)||used.size>=(mood==='funny'?4:2))continue;
    const script=transitionScript(row[1+(seed+i)%(row.length-1)]);
    if(script){s.toss={id:'toss-'+s.id,toStoryId:next.id,host:next.host,script};used.add(row);}
  }
}
