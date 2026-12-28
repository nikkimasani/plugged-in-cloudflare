// Virtual sources stay inside the player. No script is sent to a TTS endpoint.
export const deviceURL=(text,host='maya')=>'speech:'+host+':'+text;
export const localSource=url=>typeof url==='string' && url.startsWith('speech:');
export function prepareEpisode(b){
  // A show the hosts recorded never drops into the phone's voice part way through.
  if(!b || b.textOnly || b.full?.url || b.voice==='fish')return b;
  const parts=[b.intro,b.drive,...(b.stories||[]).flatMap(s=>[s,s.toss]),b.scoreboard,b.lightning,...[b.buzz,b.spark,b.trivia,b.mystery].flatMap(x=>x?.parts||[]),b.outro];
  for(const part of parts){
    if(!part?.script || part.audio?.url)continue;
    part.audio={url:deviceURL(part.script,part.host),seconds:Math.ceil(part.script.split(/\s+/).length/2.55),voice:'device'};
  }
  return b;
}
export function localVoices(){
  return (window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService && /^en[-_]/i.test(v.lang));
}
function voiceFor(host){
  const voices=localVoices();
  const maya=voices.find(v=>v.name===document.querySelector('#mayaVoice')?.value)||
    voices.find(v=>/samantha|ava|susan|zira|allison/i.test(v.name))||voices[0];
  if(host==='maya')return maya;
  return voices.find(v=>v.name===document.querySelector('#theoVoice')?.value)||
    voices.find(v=>v!==maya&&/evan|aaron|daniel|alex|david|tom/i.test(v.name))||voices.find(v=>v!==maya)||maya;
}
export function mediaPlayer(el,warn){
  const speech=window.speechSynthesis;
  let source='',paused=true,ended=false,rate=1,at=0,duration=0,run=0,clock,chunks=[],current;
  const emit=name=>el.dispatchEvent(new Event(name));
  function stop(){
    run++; clearInterval(clock);
    if(current){current=null;speech?.cancel();}
  }
  function reset(){
    stop();source='';paused=true;ended=false;at=0;
  }
  function speak(){
    stop();
    const id=run;
    const voice=voiceFor(source.split(':')[1]);
    if(!voice || !speech){
      paused=true;emit('pause');warn('Install an English device voice or make a Kokoro MP3 in You.');return;
    }
    const part=chunks.find(c=>c.end>at);
    if(!part){ended=true;paused=true;emit('ended');return;}
    const skip=Math.floor((at-part.start)*2.55);
    const line=current=new SpeechSynthesisUtterance(part.text.split(' ').slice(Math.max(0,skip)).join(' '));
    line.lang=voice.lang;line.voice=voice;line.rate=rate;
    line.pitch=source.startsWith('speech:theo:') ? 0.92 : 1.03;
    line.onstart=()=>{
      if(id!==run)return;
      const start=performance.now(), base=at;
      clock=setInterval(()=>{at=Math.min(part.end-.01,base+(performance.now()-start)*rate/1000);emit('timeupdate');},400);
    };
    line.onend=()=>{
      if(id!==run)return;
      current=null;clearInterval(clock);at=part.end;emit('timeupdate');
      if(at>=duration){paused=true;ended=true;emit('ended');}
      else if(!paused)speak();
    };
    line.onerror=()=>{if(id===run){current=null;clearInterval(clock);paused=true;emit('pause');warn('Device voice interrupted. Tap play to resume.');}};
    speech.speak(line);
  }
  const player={
    get src(){return source||el.src;},
    set src(v){
      reset();
      if(!localSource(v)){el.src=v;return;}
      el.pause();source=v;duration=0;chunks=[];
      const text=v.slice(v.indexOf(':',7)+1);
      for(const fragment of text.split(/(?<=[.!?])\s+/)){
        const words=fragment.trim().split(/\s+/);
        while(words.length){
          const piece=words.splice(0,32),start=duration;
          duration+=piece.length/2.55;
          chunks.push({start,end:duration,text:piece.join(' ')});
        }
      }
    },
    get paused(){return source?paused:el.paused;},
    get ended(){return source?ended:el.ended;},
    get readyState(){return source?1:el.readyState;},
    get duration(){return source?duration:el.duration;},
    get currentTime(){return source?at:el.currentTime;},
    set currentTime(v){
      if(!source){el.currentTime=v;return;}
      at=Math.max(0,Math.min(v,duration));ended=false;if(!paused)speak();
    },
    get playbackRate(){return source?rate:el.playbackRate;},
    set playbackRate(v){rate=v;if(!source)el.playbackRate=v;else if(!paused)speak();},
    async play(){
      if(!source)return el.play();
      if(!paused)return;
      if(ended)at=0;
      ended=false;paused=false;emit('play');speak();
    },
    pause(){if(!source)return el.pause();if(!paused){stop();paused=true;emit('pause');}},
    removeAttribute(name){if(name==='src')reset();el.removeAttribute(name);},
    load:()=>el.load(),
    addEventListener:(...args)=>el.addEventListener(...args),
    get error(){return source?null:el.error;},
    get seeking(){return !source && el.seeking;}
  };
  return player;
}
