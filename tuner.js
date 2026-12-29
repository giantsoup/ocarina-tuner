'use strict';
const $ = id => document.getElementById(id);
const label = $('mic').querySelector('span');
const names = 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ');
const nameOf = n => names[n%12] + '<sub>' + (Math.floor(n/12)-1) + '</sub>';
const hz = n => 440 * 2**((n-69)/12);
for(let i=-50;i<=50;i+=2){
  const color = Math.abs(i)<=8 ? '#99efc5' : '#90b6af';
  $('ticks').insertAdjacentHTML('beforeend','<path transform="rotate('+i+')" d="M0 -260v'+(i%10?14:27)+'" stroke="'+color+'" stroke-width="3" stroke-linecap="round"/>');
}

// Find the first strong periodic match, then refine its lag between samples.
function pitch(data,rate){
  const end = Math.ceil(rate/170);
  const size = data.length-end-2;
  let energy=0;
  for(let i=0;i<size;i++) energy+=data[i]*data[i];
  if(energy/size<0.000009) return;
  let sum=0, prev=1, before=1;
  for(let lag=1;lag<=end;lag++){
    let diff=0;
    for(let i=0;i<size;i++) diff+=(data[i]-data[i+lag])**2;
    sum+=diff;
    const current=diff*lag/(sum||1);
    if(lag>rate/1600 && prev<0.16 && prev<before && prev<=current){
      return rate/(lag-1+0.5*(before-current)/(before+current-2*prev));
    }
    before=prev;
    prev=current;
  }
}

let context,stream,timer,session=0,voice,quietUntil=0;
function audio(){
  context ??= new (window.AudioContext || window.webkitAudioContext)();
  return context.resume();
}
function display(freq){
  const value=69+12*Math.log2(freq/440);
  const note=Math.round(value);
  const cents=freq ? Math.round((value-note)*100) : 0;
  $('needle').setAttribute('transform','rotate('+cents+' 260 303)');
  $('needle').style.opacity=freq?1:0.55;
  $('note').innerHTML=freq?nameOf(note):'–';
  const tuning=Math.abs(cents)<=8?'In tune':cents<0?'Flat':'Sharp';
  $('reading').textContent=freq ? freq.toFixed(1)+' Hz · '+(cents>0?'+':'')+cents+' cents · '+tuning : 'Waiting for a note';
  if(tune) return;
  for(const key of $('keys').children) key.classList.toggle('heard',$('exercise').value!=='song' && Number(key.dataset.note)===note);
}
const scale=[72,74,76,77,79,81,83,84];
function fingering(n){
  $('holdLink').href='hold.html?note='+n;
  $('holdLink').textContent='How to hold '+noteText(n)+' →';
  $('lesson').hidden=false;
  $('staff').style.visibility='visible';
  const step=scale.indexOf(n);
  $('written').textContent=noteText(n);
  $('diagram').setAttribute('aria-label',noteText(n)+' fingering and sounding pitch');
  drawStaff($('staff'),n);
  drawHoles($('diagram'),n);
  $('tip').textContent=tips[n]||[
    'Cover all eight main holes and both thumbs. Leave the two tiny holes open.',
    'Lift your right pinky. Keep both thumbs down.',
    'Lift your right ring finger and pinky.',
    'Keep only your right index finger down on top. Cover all four left holes.',
    'Open all four right fingers. Keep both thumbs and all four left fingers down.',
    'Lift your left ring finger. Keep your left pinky, middle and index down.',
    'Keep your left pinky and index down, plus both thumbs.',
    'Keep only your left pinky and both thumbs down.'
  ][step];
}

let sequence, position, held, candidate, frames, attempts;
function release(){
  held=candidate=null;
  frames=0;
}
function progress(){
  const free=$('exercise').value==='free';
  const complete=position===sequence.length;
  fingering(sequence[complete?position-1:position]);
  if(!free && !complete) $('written').textContent='Next · '+noteText(sequence[position]);
  $('progress').textContent=free?'Play any note':complete?
    'Complete! '+position+' correct in '+attempts+' attempts':
    position+' of '+sequence.length+' correct';
  Array.from($('keys').children).forEach((key,i)=>{
    key.classList.toggle('done',i<position);
    key.classList.toggle('target',!free && i===position);
  });
}
function noteText(n){return names[n%12]+(Math.floor(n/12)-1)}
function coach(freq){
  const value=69+12*Math.log2(freq/440);
  const n=Math.round(value);
  if($('exercise').value==='free'){
    if(fingerings[n]) fingering(n);
    else{
      $('lesson').hidden=true;
      $('staff').style.visibility='hidden';
      $('written').textContent=noteText(n);
    }
    return;
  }
  if(position===sequence.length) return;
  if(candidate!==n){candidate=n;frames=0}
  if(++frames<3 || held===n) return;
  held=n;
  attempts++;
  const target=sequence[position];
  if(n!==target){
    $('panel').dataset.result='miss';
    $('hint').textContent='Heard '+noteText(n)+'. Try '+noteText(target)+' ('+(n<target?'higher':'lower')+').';
    return;
  }
  $('panel').dataset.result='hit';
  position++;
  progress();
  const next=sequence[position];
  $('hint').textContent=next===undefined?'Finished! Restart to try again.':
    noteText(n)+' correct! '+(next===n?'Pause, then play it again.':'Next: '+noteText(next)+'.');
}
function stop(message){
  endDemo();
  release();
  delete $('panel').dataset.result;
  session++;
  clearInterval(timer);
  stream?.getTracks().forEach(track=>track.stop());
  stream=null;
  voice?.stop();
  voice=null;
  document.querySelector(".playing")?.classList.remove("playing");
  context?.close();
  context=null;
  progress();
  $('state').textContent='Mic off';
  $('panel').classList.remove('live');
  label.textContent='Start microphone';
  $('hint').textContent=message||'Allow mic access, then play a steady note.';
  display();
}
$('mic').onclick=async()=>{
  endDemo();
  if(context && (stream || label.textContent==='Cancel')) return stop();
  if(!navigator.mediaDevices?.getUserMedia) return stop('Open this page directly in Safari or Chrome using HTTPS or localhost.');
  const id=++session;
  try{
    label.textContent='Cancel';
    $('state').textContent='Requesting access';
    const ready=audio();
    const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(session!==id) return input.getTracks().forEach(t=>t.stop());
    stream=input;
    input.getAudioTracks()[0].onended=()=>{if(id===session) stop('Microphone disconnected. Reconnect it and try again.')};
    await ready;
    if(session!==id) return;
    const analyser=context.createAnalyser();
    analyser.fftSize=4096;
    context.createMediaStreamSource(input).connect(analyser);
    const data=new Float32Array(analyser.fftSize);
    progress();
    $('state').textContent='Listening';
    $('panel').classList.add('live');
    label.textContent='Stop microphone';
    $('hint').textContent='Hold one note and aim for the green center.';
    let last=0, previous;
    timer=setInterval(()=>{
      if(performance.now()<quietUntil) return;
      analyser.getFloatTimeDomainData(data);
      const freq=pitch(data,context.sampleRate);
      // Ignore brief pitch jumps when the analysis window spans two notes.
      if(freq && previous && Math.abs(Math.log2(freq/previous))<0.04){
        last=performance.now();
        display(freq);
        coach(freq);
      }else if(performance.now()-last>350) display();
      if(!freq && !previous) release();
      previous=freq;
    },55);
  }catch(error){
    if(id===session) stop(error.name==='NotAllowedError'?'Allow microphone access in your browser’s site settings and try again.':error.name==='NotFoundError'?'Connect a microphone and try again.':'Couldn’t open the microphone. Check your audio input and try again.');
  }
};
function practice(){
  endDemo();
  release();
  delete $('panel').dataset.result;
  position=attempts=0;
  const mode=$('exercise').value;
  sequence=tune?music.map(note=>note.midi):mode==='song'?[64,62,60,64,62,60,60,60,60,60,62,62,62,62,64,62,60].map(n=>n+12):scale;
  $('keys').replaceChildren();
  $('keys').classList.toggle('song',mode==='song');
  $('restart').style.visibility=mode==='free'?'hidden':'visible';
  if(!tune) $('guide').textContent=mode==='free'?'Tap a note to hear it.': 'Tap a note to hear it. Play at your own pace.'+(mode==='song'?' Leave a short gap between repeated notes.':'');
  if(stream) $('hint').textContent=mode==='free'?'Hold one note and aim for the green center.':'Play '+noteText(sequence[0])+' to begin.';
  sequence.forEach(addKey);
  progress();
}
$('exercise').onchange=practice;
$('restart').onclick=practice;
setupLesson();
practice();
function addKey(n,index){
  const key=document.createElement('button');
  key.innerHTML=nameOf(n);
  key.dataset.note=n;
  key.title='Play '+names[n%12]+(Math.floor(n/12)-1)+' · '+hz(n).toFixed(1)+' Hz';
  if(tune) addPicture(key,n,index);
  key.onclick=async()=>{
    endDemo();
    if(!stream || $('exercise').value==='free'){
      fingering(n);
      if(!stream){
        $('progress').textContent='Fingering preview';
        if(tune) $('scale').scrollIntoView({block:'nearest'});
        document.querySelector('.target')?.classList.remove('target');
        key.classList.add('target');
      }
    }
    await audio();
    if(!context) return;
    voice?.stop();
    const osc=voice=context.createOscillator();
    const gain=context.createGain();
    const now=context.currentTime;
    osc.frequency.value=hz(n);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.14,now+.04);
    gain.gain.setTargetAtTime(0,now+.7,.065);
    osc.connect(gain).connect(context.destination);
    osc.start();
    osc.stop(now+1);
    quietUntil=performance.now()+1150;
    release();
    display();
    $('reading').textContent='Reference · '+noteText(n)+' · '+hz(n).toFixed(1)+' Hz';
    document.querySelector('.playing')?.classList.remove('playing');
    key.classList.add('playing');
    osc.onended=()=>{
      if(voice!==osc) return;
      key.classList.remove('playing');
      voice=null;
      display();
    };
  };
  $('keys').append(key);
}
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden && context) stop()});
