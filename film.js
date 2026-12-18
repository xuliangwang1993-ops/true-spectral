// Translucent field on top of the two static valley plates. No frame allocations of bitmaps.
window.makeField = hero => {
 const $=s=>hero.querySelector(s), valley=$('.valley'), leaves=$('.leaves'), c=$('#lifeCanvas'), ribbon=$('#spectrumCanvas'), g=c.getContext('2d'), r=ribbon.getContext('2d'), meter=$('#level');
 const {sin,cos,PI,random}=Math, clamp=n=>Math.min(1,Math.max(n,0)), tau=2*PI;
 const colors=['#3fb984','#5ce1e6','#e5a93b'];
 const sparks=colors.map(color=>{const a=document.createElement('canvas');a.width=a.height=64;const b=a.getContext('2d'),f=b.createRadialGradient(32,32,0,32,32,32);f.addColorStop(0,'#fffbea');f.addColorStop(.08,color);f.addColorStop(.2,color+'66');f.addColorStop(1,color+'00');b.fillStyle=f;b.fillRect(0,0,64,64);return a});
 const motes=Array.from({length:156},(_,i)=>[random(),.23+.64*random(),random()*tau,random()*1.2+.3,i%3]);
 let w,h,y,hover=0,stamp=-1;
 function resize(){w=c.clientWidth;h=c.clientHeight;y=h*(w<h*.91?.74:.682);const d=Math.min(devicePixelRatio||1,1.6,Math.sqrt(2500000/(w*h)));for(const a of [c,ribbon]){a.width=Math.round(w*d);a.height=Math.round(a.clientHeight*d);a.getContext('2d').setTransform(d,0,0,d,0,0)}}resize();
 hero.addEventListener('pointermove',e=>hover=clamp(1-Math.hypot(e.clientX-w/2,e.clientY-h*.45)/240));hero.addEventListener('pointerleave',()=>hover=0);
 function path(col,alpha,line,fn){g.beginPath();fn();g.strokeStyle=col;g.globalAlpha=clamp(alpha);g.lineWidth=line;g.stroke()}
 function bird(x,z,size,flap){g.save();g.translate(x,z);g.scale(size,size);g.beginPath();g.moveTo(-1,flap);g.quadraticCurveTo(-.45,-.27,0,0);g.quadraticCurveTo(.4,-.32,1,flap-.1);g.quadraticCurveTo(.48,-.17,.06,.12);g.lineTo(-.06,.17);g.quadraticCurveTo(-.5,-.11,-1,flap);g.fill();g.restore()}
 function draw(t,age,mode,data,reduced){
 const lush=mode==='ACT1_LUSH',silent=mode==='ACT1_VANISH'||mode==='ACT2_IDLE_INVITE',p=lush?6:silent?-1:age;
 const low=data?.low??(.5+.2*sin(t*2)),mid=data?.mid??(.47+.21*cos(t)),high=data?.high??(.4+.29*sin(t*3));
 const l=clamp((p-.32)/1.65),m=clamp((p-.78)/1.25),a=clamp((p-1.55)/.85);
 const b=reduced?clamp(p*2):1-(1-l)**2, rad=Math.hypot(w,h)*.58;
 valley.style.opacity=silent?'0':String(reduced?b:clamp(p*2.3));
 valley.style.clipPath=reduced||l===1||silent?'none':`circle(${(b*rad*(.97+.08*low)).toFixed(1)}px at 50% calc(48% - 20px))`;
 leaves.style.opacity=String(b);leaves.style.transform=`scale(${1.01+.03*low}) skewX(${.35*sin(t)}deg)`;
 g.clearRect(0,0,w,h);r.clearRect(0,0,w,28);
 if(silent){meter.textContent='−54 dBFS';stamp=-1;path('#f3efe6',.2+.11*hover,.65,()=>{for(let x=0;x<=w;x+=3)g.lineTo(x,y+.4*sin(t*.76+x*.03)+hover*2*sin(x*.19+4*t)*sin(PI*x/w)**8)});return}
 if(!reduced&&p<1.65){g.save();g.translate(w/2,.48*h-20);for(let j=0;j<7;j++)path(colors[j%3],(.66-.066*j)*(1-p/1.65),.85,()=>{for(let i=0;i<=320;i++){const u=tau*i/320,k=clamp((p-.037*j)/1.6),v=38+rad*(1-(1-k)**3)*(.91+.09*cos(8*u+2*p)+.014*sin(57*u+j));g.lineTo(cos(u)*v,sin(u)*v)}});g.restore()}
 g.globalCompositeOperation='lighter';
 for(let j=0;j<6;j++)path(colors[j%3],l*(.085+.18*low),.6,()=>{for(let x=0;x<=w;x+=4){const u=x/w;g.lineTo(x,y+sin(PI*u)**2*(8*sin(17*u+t+j*.35)+.8*sin(x*.29+t)+4*cos(u*50+j+t*2))*mid+j*.94)}});
 for(const [u,v,z,k,i] of motes){const x=w*u+13*cos(t*k*.39+z),q=h*v+18*sin(z+t*k*.34),s=3+k*k*5;g.globalAlpha=clamp(m*(.45+mid)*(.52+.47*sin(t*1.48+z))*(v<.51?.42:1));g.drawImage(sparks[i],x-s,q-s,s*2,s*2);
 if(v>.67&&(u<.28||u>.72))path(colors[i],.21*m,.6,()=>{g.moveTo(x,h*.94);g.quadraticCurveTo(x-8,h*.88,x+15*sin(z+t),h*v+25)})}
 for(let i=0;i<6;i++)path(colors[i%3],a*high*.42,.85,()=>{g.ellipse(w*(.18+i*.127),y,Math.min(w,h)*(.1+i*.018),h*(.08+high*.08),.12,3.45+i*.22,4.18+i*.24)});
 g.globalCompositeOperation='source-over';g.globalAlpha=a*.89;g.fillStyle='#040807';
 for(let i=0;i<6;i++)bird(((.15+i*.137+t*.013)%1)*w,h*(.28+sin(i*3.3+t*.26)*.08),6+i*1.09,.42*sin(t*(3+high)+i));
 // A single recognisable finch at the reed edge, scaled down for the portrait cut.
 const human=w*.000045;
 g.save();g.translate(w*.18,h*.676);g.scale(human,human);g.globalAlpha=a*.82;g.fillStyle='#040807';g.fill(new Path2D('M-20 12L-4 1Q-2 -7 6 -7Q9 -15 15 -10L21 -8L15 -7Q12 6 -2 5Z M-12 8L11 8L-28 36Z'));g.restore();g.globalAlpha=1;
 if(Math.floor(t*4)!==stamp){stamp=Math.floor(t*4);meter.textContent=(w>550?`${Math.round((data?.rate||48000)/1000)} kHz · `:'')+(data?`${Math.round(data.db)} dBFS`:'Visual mix')}
 const n=Math.min(460,Math.ceil(w/2.3));for(let j=0;j<n;j++){const f=150*53.333**(j/n),i=f<600?0:f<2500?1:2,bin=data?.bins[Math.round(f*2048/data.rate)]??(90+68*sin(j*41+t*4));const v=[l,m,a][i]*(bin/255)**1.8;r.fillStyle=colors[i];r.globalAlpha=.25+v*.72;r.fillRect(j*w/n,27,w/n-.72,-1-v*25)}
 }
 return {draw,resize};
};
