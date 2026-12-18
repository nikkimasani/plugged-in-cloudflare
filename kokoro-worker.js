// Optional foreground render. Downloads code and model files only. No remote
// inference. Cache each completed clip by content so a retry can resume.
export async function encode(text,voice,model,Encoder) {
  const encoder=new Encoder(1,24000,64);
  const buffers=[];
  const push=data=>{if(data.length)buffers.push(data.slice());};
  const write=samples=>{
    for(let i=0;i<samples.length;i+=1152)push(encoder.encodeBuffer(samples.subarray(i,i+1152)));
  };
  for(const sentence of text.split(/(?<=[.?!])\s+/)){
    const tokens=sentence.trim().split(/\s+/);
    while(tokens.length){
      const piece=tokens.splice(0,30).join(' ');
      if(!/[a-z0-9]/i.test(piece))continue;
      const result=await model.generate(piece,{voice});
      if(!result.audio?.length || result.sampling_rate!==24000)throw Error('Unexpected voice data');
      write(Int16Array.from(result.audio,x=>Math.max(-1,Math.min(1,x))*32767));
      write(new Int16Array(4000));
    }
  }
  write(new Int16Array(8400));push(encoder.flush());
  return new Blob(buffers,{type:'audio/mpeg'});
}
if(typeof self!=='undefined')self.onmessage=async({data})=>{
  try{
    const cache=await caches.open('pi-audio-v1');
    const output=[],sizes=[];let reused=0;
    let model,Encoder;
    for(const [i,clip] of data.entries()){
      const voice=clip.host==='theo'?'am_michael':'af_heart';
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(voice+clip.script));
      const key='/speak/local-v1/'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      const hit=await cache.match(key);
      let blob=hit && await hit.blob();
      if(!blob){
        if(!model){
          self.postMessage({status:'Loading the local voice model…'});
          const [{KokoroTTS},{Mp3Encoder}]=await Promise.all([
            import('https://esm.sh/kokoro-js@1.2.1'),
            import('https://cdn.jsdelivr.net/npm/@breezystack/lamejs@1.2.7/dist/lamejs.js')]);
          Encoder=Mp3Encoder;
          if(typeof Encoder!=='function')throw Error('MP3 encoder missing');
          // Load the two official voice embeddings from the pinned npm release.
          const voices=await caches.open('kokoro-voices');
          const embeddings=new Map();
          for(const id of ['af_heart','am_michael']){
            const path='https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/'+id+'.bin';
            const existing=await voices.match(path);
            let buf=existing && await existing.arrayBuffer();
            for(const url of ['https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/voices/'+id+'.bin',path]){
              if(buf?.byteLength===522240)break;
              const r=await fetch(url).catch(()=>null);
              if(r?.ok)buf=await r.arrayBuffer();
            }
            if(buf?.byteLength!==522240)throw Error('Could not load the '+id+' voice.');
            embeddings.set(id,new Float32Array(buf));
            if(!existing)await voices.put(path,new Response(buf)).catch(()=>{});
          }
          model=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm'});
          // esm.sh exposes a stub Node filesystem in a browser. Supply the
          // length-specific speaker vector directly to the on-device model.
          model.generate_from_ids=async (ids,{voice,speed=1})=>{
            const row=Math.min(509,Math.max(0,ids.dims.at(-1)-2));
            const vector=embeddings.get(voice).slice(row*256,(row+1)*256);
            const Tensor=Object.getPrototypeOf(ids).constructor;
            const result=await model.model({input_ids:ids,style:new Tensor('float32',vector,[1,256]),
              speed:new Tensor('float32',new Float32Array([speed]),[1])});
            return {audio:result.waveform.data,sampling_rate:24000};
          };
        }
        self.postMessage({status:'Making clip '+(i+1)+' of '+data.length+'…'});
        blob=await encode(clip.script,voice,model,Encoder);
        await cache.put(key,new Response(blob,{headers:{'X-Rendered':String(Date.now())}})).catch(()=>{});
      }
      if(hit)reused++;
      output.push(blob);sizes.push(blob.size);
      self.postMessage({status:'Prepared '+(i+1)+' of '+data.length+' clips',done:i+1,total:data.length});
    }
    const keys=(await cache.keys()).filter(k=>k.url.includes('/speak/local-v1/'));
    for(const k of keys.slice(0,Math.max(0,keys.length-120)))await cache.delete(k);
    self.postMessage({sizes,reused,file:new Blob(output,{type:'audio/mpeg'})});
   }catch(err){self.postMessage({error:String(err?.message||err).replace(/https?:\/\/\S+/g,'asset').slice(0,160)});}
};
