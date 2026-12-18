// Local only. Nothing leaves the browser, including the name, digest and notes.
(() => {
 const $=s=>document.querySelector(s),form=$('#intakeForm'),input=$('#audioFile'),drop=$('#dropzone'),msg=$('#fileError'),meta=$('#fileMeta'),job=$('#jobType'),submit=$('#submitButton'),receipt=$('#receipt');
 let file,version=0,timer,seconds=0;
 function clear(){version++;clearInterval(timer);receipt.hidden=true;submit.disabled=false;$('#hashValue').textContent='';$('#receiptMessage').textContent='';$('#caseId').textContent=''}
 function error(text){msg.hidden=!text;msg.textContent=text;input.setCustomValidity(text);drop.classList.toggle('is-invalid',!!text)}
 function describe(){if(!file)return;meta.hidden=false;meta.textContent=`${seconds.toFixed(1)} s · ${(file.size/1048576).toFixed(2)} MB`+(job.value==='blind'&&seconds>30?' · Blind test: first 30 seconds':'')}
 function duration(f){return new Promise((resolve,reject)=>{
   const a=document.createElement('audio'),url=URL.createObjectURL(f);a.preload='metadata';
   const done=()=>{clearTimeout(timeout);URL.revokeObjectURL(url);a.onloadedmetadata=a.onerror=null;a.removeAttribute('src')};
   const fail=()=>{done();reject(new Error('Cannot read this recording. Try a supported PCM WAV file.'))};
   const timeout=setTimeout(fail,12000);
   a.onloadedmetadata=()=>{const n=a.duration;if(!Number.isFinite(n)||n<=0)return fail();done();resolve(n)};a.onerror=fail;a.src=url;
 })}
 async function choose(list){
   clear();const v=version,f=list?.[0];file=null;meta.hidden=true;error('');$('#dropTitle').textContent='Choose a source recording';
   if(!f)return;
   if(list.length!==1||!f.size||!(/\.(wav|mp3|flac|m4a)$/i.test(f.name)))return error('Select one non-empty WAV, MP3, M4A or FLAC file.');
   submit.disabled=true;$('#dropTitle').textContent='Checking duration…';
   try{const n=await duration(f);if(v!==version)return;if(n>3600)throw Error('Over 60 minutes. Select a shorter recording.');file=f;seconds=n;$('#dropTitle').textContent=f.name;describe()}
   catch(e){if(v===version){$('#dropTitle').textContent='Choose another recording';error(e.message)}}finally{if(v===version)submit.disabled=!file||!form.querySelector('#clientType').value||!form.querySelector('#nonEvidence').checked}
 }
 input.required=false;input.setAttribute('aria-required','true');input.onchange=()=>choose(input.files);
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-dragging')};drop.ondragleave=()=>drop.classList.remove('is-dragging');drop.ondrop=e=>{e.preventDefault();drop.ondragleave();input.value='';choose(e.dataTransfer.files)};
 form.oninput=e=>{if(e.target!==input){clear();describe();submit.disabled=!file||!form.querySelector('#clientType').value||!form.querySelector('#nonEvidence').checked}};
 form.onreset=()=>{input.value='';choose(null);submit.disabled=true;form.querySelectorAll('select').forEach(q=>q.selectedIndex=0);form.querySelector('#nonEvidence').checked=false;form.querySelector('#notes').value='';form.querySelector('#dropTitle').textContent='Choose a source recording';form.querySelector('#fileHelp').textContent='Choose one audio file on this device. No upload will occur.';input.focus()};
 document.querySelectorAll('[data-job]').forEach(el=>el.onclick=()=>{clear();job.value=el.dataset.job;describe();if(el.tagName==='BUTTON')location.hash='intake'});
 const hex=a=>Array.from(a,n=>n.toString(16).padStart(2,'0')).join('');const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
 form.onsubmit=async e=>{
   e.preventDefault();if(!file){error('Choose a recording before preparing a preview.');input.focus();return}
   clear();const v=version;submit.disabled=true;const f=file;
   let hash,kind='SHA-256 · local';
   try{if(f.size>32*1024*1024||!crypto.subtle)throw Error();hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())))}catch{hash=random(32);kind='SHA-256 · simulated'}
   if(v!==version)return;
   $('#caseId').textContent='TS-'+random(5).toUpperCase();$('#hashValue').textContent=hash;$('#kind').textContent=kind;
   $('#receiptMessage').textContent=`Local demonstration only. No file or client details were sent or retained. ${job.selectedOptions[0].text} · ${$('#clientType').value}. The timer is illustrative, not a service-level agreement.`;
   const deadline=Date.now()+86400000;
   function update(){const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('#targetValue').textContent=[Math.floor(left/3600),Math.floor(left%3600/60),left%60].map(n=>String(n).padStart(2,'0')).join(':');if(!left)clearInterval(timer)}
   update();timer=setInterval(update,1000);receipt.hidden=false;receipt.scrollIntoView({block:'center'});requestAnimationFrame(()=>$('#receiptTitle').focus({preventScroll:true}));
 };
})();
