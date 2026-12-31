// One actual, locally generated synthetic voice. Its samples are reused, never invented as recovered case speech.
(() => {
  const $=s=>document.querySelector(s), play=$('#play'), seek=$('#seek'), wave=$('#wave'), plot=$('#plot'), g=wave.getContext('2d');
  const sr=16000;
  let speech=null, length=0, duration=0, pcmReady=false;
  let c,tracks,frame,scene=0,mix=0,offset=0,base=0,playing=false,peaks=[],seed=859,far, near;
  let pcmLoading=null;
  function ensurePCM(){
    if(pcmReady)return Promise.resolve();
    if(pcmLoading)return pcmLoading;
    pcmLoading=(window.speechPCM?Promise.resolve():new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='voice.js';s.async=true;
      s.onload=()=>window.speechPCM?resolve():reject(new Error('sample missing'));
      s.onerror=()=>reject(new Error('sample failed to load'));document.head.appendChild(s);
    })).then(()=>{
      const raw=Uint8Array.from(atob(window.speechPCM),c=>c.charCodeAt(0));
      speech=new Int16Array(raw.buffer);length=speech.length;duration=length/sr;
      pcmReady=true;build();return true;
    }).catch(()=>{$('#hint').textContent='The sample clip could not be loaded. Try again, or email '+ 'info@truecite.com.au';return false;});
    return pcmLoading;
  }
  const clamp=n=>Math.min(1,Math.max(-1,n));
  function build(){
    far=new Float32Array(length);near=new Float32Array(length);let rumble=0,hiss=0;seed=859;
    const narrow=[980,150,275][scene],hum=[407,0,157][scene];
    for(let j=0;j<length;j++){
      const t=j/sr,n=(((seed=Math.imul(seed,16807)>>>0)/2147483648)-1);
      rumble+=.039*(n-rumble);hiss+=.48*(n-hiss);
      const noise=scene===0 ? .33*rumble*(.95+.61*Math.sin(t*3))+.064*hiss+.021*Math.sin(hum*t+7*Math.sin(t*2)):
                  scene===1 ? .036*rumble+.021*hiss+.017*n:
                  .095*Math.sin(t*narrow*2*Math.PI)+.041*Math.sin(t*narrow*4*Math.PI)+.024*Math.sin(t*narrow*12*Math.PI)+.018*n;
      const voice=speech[j]/32768;
      far[j]=clamp(voice*[.57,.19,.65][scene]+noise);
      near[j]=clamp(voice*.78+noise*.06);
    }
    envelope();
  }
  function envelope(){
    if(!near||!far)return;
    tracks?.forEach((track,k)=>{if(track.level)track.level.gain.setTargetAtTime(k===mix ? .75:0,c?.currentTime||0,.012)});
    const vals=new Float32Array(460),hop=Math.floor(length/vals.length);for(let i=0;i<vals.length;i++){let top=0;for(let j=i*hop;j<(i+1)*hop;j++)top=Math.max(top,Math.abs(mix?near[j]:far[j]));vals[i]=top}peaks=vals;paint();
  }
  function pos(){return playing?Math.min(duration||0,c.currentTime-base):offset}
  function paint(){
    const w=wave.width,h=wave.height;
    if(!duration){g.clearRect(0,0,w,h);return}
    const t=pos(),p=t/duration;g.clearRect(0,0,w,h);
    const fill=g.createLinearGradient(0,0,w,0);['#3FB984','#5CE1E6','#E5A93B'].forEach((col,i)=>fill.addColorStop(i/2,col));
    peaks.forEach((amp,i)=>{const x=i*w/peaks.length,k=Math.min(h*.94,2+h*amp*1.35);g.fillStyle=playing&&x<w*p?fill:'#d0cec7';g.fillRect(x,(h-k)/2,Math.max(1,.64*w/peaks.length),k)});
    g.fillStyle='#f3efe6';g.fillRect(w*p,0,2,h);seek.value=Math.round(1000*p);plot?.style.setProperty('--seek-p',String(p));$('#time').textContent=`${t.toFixed(1)} / ${duration.toFixed(1)} s`;seek.setAttribute('aria-valuetext',`${t.toFixed(1)} seconds`);
  }
  function tick(){paint();if(pos()>=duration){pause();offset=0;return}frame=requestAnimationFrame(tick)}
  function stop(){cancelAnimationFrame(frame);tracks?.forEach(track=>{track.source.stop();track.source.disconnect();track.level.disconnect()});tracks=null}
  function pause(){if(!playing)return;offset=pos();stop();playing=false;play.setAttribute('aria-label','Play sample');document.dispatchEvent(new Event('study:pause'));paint()}
  function start(){
    try{
      c??=new(window.AudioContext||window.webkitAudioContext)();c.resume().catch(pause);stop();if(offset>=duration)offset=0;
      const at=c.currentTime+.012;base=at-offset;playing=true;tracks=[];
      // Generated noise bed, followed by the original mono speech at the original sample rate.
      for(let k=0;k<2;k++){const buffer=c.createBuffer(1,length,sr);buffer.copyToChannel(k?near:far,0);const source=c.createBufferSource(),level=c.createGain();source.buffer=buffer;source.connect(level);level.gain.value=k===mix ? .75:0;level.connect(c.destination);source.start(at,offset);tracks.push({source,level})}
      play.setAttribute('aria-label','Pause sample');document.dispatchEvent(new Event('study:play'));frame=requestAnimationFrame(tick);
    }catch{pause();$('#hint').textContent='Audio playback is unavailable in this browser.'}
  }
  play.onclick=()=>{if(playing){pause();return}ensurePCM().then(ok=>{if(ok)start()})};seek.oninput=()=>{if(!duration)return;offset=seek.value/1000*duration;if(playing)start();else paint()};
  const actions=el=>[...document.querySelectorAll(el)];
  actions('.switches button').forEach((button,i)=>button.onclick=()=>{ensurePCM().then(ok=>{if(!ok)return});actions('.switches button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));if(scene!==i){offset=pos();scene=i;build();if(playing)start()}});
  actions('#ab button').forEach((button,i)=>button.onclick=()=>{ensurePCM().then(ok=>{if(!ok)return});mix=i;actions('#ab button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));envelope()});
  function resize(){wave.width=Math.round(wave.clientWidth*Math.min(devicePixelRatio||1,1.5));wave.height=Math.round(wave.clientHeight*Math.min(devicePixelRatio||1,1.5));if(duration)envelope()}
  new ResizeObserver(resize).observe(wave);new IntersectionObserver(([e])=>{if(e.isIntersecting)ensurePCM();else pause()}).observe($('#study'));document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
})();
