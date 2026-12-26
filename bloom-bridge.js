(() => {
 if(new URLSearchParams(location.search).get('bloom')!=='1')return
 const v=location.hash.match(/^#(\d{1,4})-(\d{1,4})-(\d{1,5})-(\d{1,4})$/)
 if(!v)return
 history.replaceState(null,'',location.pathname)
 const msg='Your Bloom check-in. '+v[1]+' habits complete. '+v[2]+' scheduled today. '+v[3]+' of '+v[4]+' glasses of water logged.'
 const box=document.createElement('aside')
 box.style.cssText='position:fixed;z-index:2147483646;bottom:20px;right:12px;padding:16px;max-width:min(330px,90vw);background:#25213b;color:white;box-shadow:0 4px 30px #0005;border-radius:16px;font:16px/1.45 system-ui;box-sizing:border-box'
 box.textContent=msg;box.append(document.createElement('br'))
 for(const name of ['Listen','Close']){let b=document.createElement('button');b.style.cssText='margin:10px 8px 0 0;background:#dccaff;color:#29223d;padding:10px;border:0;border-radius:10px';b.type='button';b.textContent=name;b.onclick=()=>{if(name==='Close'){box.remove();return}if(window.speechSynthesis)speechSynthesis.speak(new SpeechSynthesisUtterance(msg));else b.textContent='Voice unavailable'};box.append(b)}
 document.body.append(box)
})()
