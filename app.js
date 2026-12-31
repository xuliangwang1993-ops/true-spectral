// Single transport for the opening film, with no delayed callbacks left over on replay.
(() => {
 'use strict';
 const $=q=>document.querySelector(q), hero=$('#home'), sky=window.makeField(hero), audio=new SpectralAudio(), reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const invite=$('#invitation'),mute=$('#muteButton'),replay=$('#replayButton'),freeze=$('#freeze'),header=$('#topbar'),menu=$('#mobileNav'),menuKey=$('#menuToggle'),fallback=$('#fallbackAudio');
 const [LUSH,CUT,IDLE,BLOOM,LIVE]=['ACT1_LUSH','ACT1_VANISH','ACT2_IDLE_INVITE','ACT3_BLOOMING','ACT4_REVEALED'];
 let state,origin,raf,then=0,paused=false,muted=false,visible=true,lostAt=0,focusReveal=false,navReady=true,hold=false,lastAway=false;
 const playing=()=>state===BLOOM||state===LIVE;
 function navigation(){
   const y=scrollY, trigger=hero.offsetHeight*0.72;
   const away = lastAway ? y > trigger * 0.78 : y > trigger;
   lastAway = away;
   header.inert = false;
   header.classList.toggle('is-visible', true);
   header.classList.toggle('solid', away || playing());
   if (away && !menu.hidden) toggle(false);
 }
 function toggle(open){menu.hidden=!open;menuKey.setAttribute('aria-expanded',String(open));menuKey.setAttribute('aria-label',open?'Close navigation':'Open navigation')}
 menuKey.onclick=()=>toggle(menu.hidden);menu.onclick=()=>toggle(false);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){toggle(false);menuKey.focus()}});
 addEventListener('scroll',navigation,{passive:true});
 function change(next){
   state=hero.dataset.state=next;
   hero.classList.toggle('cut',state===CUT);hero.classList.toggle('idle',state===IDLE||state===BLOOM);hero.classList.toggle('playing',playing()||state===BLOOM);hero.classList.toggle('reading',state===LIVE);
   $('#heroCopy').inert=state!==LIVE;invite.disabled=state!==IDLE;replay.hidden=state!==LIVE;freeze.hidden=state!==LIVE||reduce.matches;
   if(state===IDLE)$('#sceneStatus').textContent='The lake is silent. Select Click to unmask to uncover the soundscape.';
   if(state===LIVE){$('#sceneStatus').textContent='True Spectral. Working-copy audio enhancement.';if(focusReveal&&visible)$('h1').focus({preventScroll:true})}
 }
 function frame(now){
   if(!visible||document.hidden||paused)return;
   const age=Math.max(0,(now-origin)/1000),reduced=reduce.matches;
   if(state===LUSH){hero.classList.toggle('step',age>=2.2&&age<2.6);if(age>=2.6)change(CUT)}
   if(state===CUT&&age>=4.2)change(IDLE);
   if(state===BLOOM&&age>=(reduced?.25:.6)){change(LIVE);markOpening();}
   if(state===LIVE&&!navReady){navReady=true;navigation()}
   const interval=state===IDLE||state===CUT?65:reduced&&state===LIVE?300:15;
   if(now-then>=interval||state===CUT&&age<2.66||then===0){
     then=now;sky.draw(reduced?1:age,age,state,reduced&&state===LIVE?null:audio.read(),reduced);
   }
   if(reduced&&state===LIVE)return;
   raf=requestAnimationFrame(frame);
 }
 function wake(){cancelAnimationFrame(raf);then=0;frame(performance.now())}
 function pauseMotion(value){paused=value;freeze.setAttribute('aria-label',paused?'Resume motion':'Pause motion');freeze.textContent=paused?'▷':'Ⅱ';if(!paused)wake()}
 const OPENING_KEY='tsOpeningSeen';
 function openingSeen(){try{return sessionStorage.getItem(OPENING_KEY)==='1'}catch{return false}}
 function markOpening(){try{sessionStorage.setItem(OPENING_KEY,'1')}catch{}}
 function reset(){audio.stop();if(fallback){fallback.pause();fallback.currentTime=0;}hold=false;navReady=true;hero.classList.remove('step');origin=performance.now();change(openingSeen()?LIVE:IDLE);navigation();pauseMotion(false)}
 function begin(e){
   if(state!==IDLE)return;
   focusReveal=e.detail===0;origin=performance.now();change(BLOOM);
   audio.start(muted).then(ok=>{if(!ok){if(fallback&&!muted){fallback.currentTime=0;fallback.play().catch(()=>{});}if(playing())$('#sceneStatus').textContent='Using the local generated ambience track.';}});wake();
 }
 invite.onclick=begin;hero.addEventListener('click',e=>{if(state!==IDLE||e.target.closest('a,button'))return;begin(e)});
 const skip=document.querySelector('.skip-link');
 if(skip)skip.addEventListener('click',e=>{e.preventDefault();audio.stop();if(fallback)fallback.pause();navReady=true;origin=performance.now();change(LIVE);wake();navigation();const target=document.getElementById('workflow');if(target){target.setAttribute('tabindex','-1');target.scrollIntoView();target.focus({preventScroll:true});}});
 mute.onclick=()=>{muted=!muted;audio.mute(muted);if(fallback){if(muted)fallback.pause();else if(playing())fallback.play().catch(()=>{});}if(!muted&&playing())audio.resume();mute.setAttribute('aria-pressed',String(muted));mute.setAttribute('aria-label',muted?'Unmute sound':'Mute sound');mute.querySelector('span').textContent=muted?'Unmute':'Mute'};
 replay.onclick=()=>{hero.focus({preventScroll:true});reset()};freeze.onclick=()=>pauseMotion(!paused);
 function suspend(){
   const off=document.hidden||!visible;
   if(off&&!lostAt){lostAt=performance.now();cancelAnimationFrame(raf);audio.suspend();fallback?.pause()}
   if(!off&&lostAt){origin+=performance.now()-lostAt;lostAt=0;if(playing()&&!hold){audio.resume();if(!muted&&fallback?.paused)fallback.play().catch(()=>{})}wake()}
 }
 document.addEventListener('visibilitychange',suspend);
 document.addEventListener('study:play',()=>{hold=true;audio.suspend()});
 document.addEventListener('study:pause',()=>{hold=false;if(visible&&!document.hidden&&playing())audio.resume()});
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;suspend()}).observe(hero);
 new ResizeObserver(()=>{sky.resize();if(paused)sky.draw(1,6,state,null,true);else wake()}).observe(hero);
 reduce.addEventListener('change',()=>{if(!playing())reset();else{freeze.hidden=reduce.matches||state!==LIVE;pauseMotion(false)}});
 document.querySelectorAll('details[name="team"]').forEach(el=>el.ontoggle=()=>{if(el.open)document.querySelectorAll('details[name="team"][open]').forEach(x=>{if(el!==x)x.open=false})});
 reset();
})();
