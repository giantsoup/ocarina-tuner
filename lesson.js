const params=new URLSearchParams(location.search);
const tune=songs.find(s=>s.id===params.get('song'));
const full=params.get('full')==='1';
const music=tune && (full?tune.full.flat():tune.simple);

// Front holes from the player's left to right, then the two thumbs.
// The subholes stay open throughout these arrangements.
const fingerings={
  72:'1111111111',74:'1111111011',76:'1111110011',77:'1111100011',
  78:'1111001011',79:'1111000011',81:'1011000011',82:'1001001011',
  83:'1001000011',84:'1000000011',85:'1000001001',86:'1000000001',
  88:'1000000000',89:'0000000000'
};
const tips={
  78:'Keep the left hand and thumbs down. Cover only the ring finger on the right.',
  82:'Use B5 with your right ring finger down. Keep both thumbs covered.',
  85:'Cover the left pinky, right ring finger and right thumb.',
  86:'Cover only your left pinky and right thumb. Lift your left thumb.',
  88:'Keep just the left pinky down. Support the instrument with your right hand.',
  89:'Leave every hole open. Balance the instrument securely at the edges.'
};
// Player's view. The two subholes sit below the left ring and above the right middle.
const holes=[
  [45,109,8], [81,98,11], [120,84,10], [154,68,10],
  [185,120,11], [218,99,7], [257,89,8], [290,92,7],
  [88,120,5], [214,81,4]
];
const front=holes.slice(0,8);
document.getElementById('fingerLabels').innerHTML=front.map(([x],i)=>
  '<text x="'+x+'" y="40">'+'PRMIIMRP'[i]+'</text>').join('');
document.getElementById('guides').setAttribute('d',front.map(([x,y,r],i)=>
  'M'+x+' 47V'+(i===5?holes[9][1]-9:y-r-5)).join(' '));
function drawHoles(svg,n,mini=false){
  const mask=fingerings[n];
  const points=[...holes,[53,165,11],[193,165,11]];
  svg.querySelector('.holes').innerHTML=points.map(([x,y,r],i)=>{
    const covered=i<8?mask[i]==='1':i>=10 && mask[i-2]==='1';
    const size=mini && i!==8 && i!==9 ? Math.max(r,10) : r;
    return '<circle cx="'+x+'" cy="'+y+'" r="'+size+'" class="'+(covered?'covered':'open')+'"/>';
  }).join('');
}
function drawStaff(svg,n){
  const step='CDEFGAB'.indexOf(names[n%12][0])+(n>=84?7:0);
  const y=60-step*6;
  const lines=[];
  for(let h=30;h>=y;h-=12) lines.push('M59 '+h+'H87');
  svg.querySelector('.ledger').setAttribute('d',lines.join(' '));
  svg.querySelector('.staffNote').setAttribute('transform','translate(73 '+y+')');
  svg.querySelector('.sharp').textContent=names[n%12].includes('♯')?'♯':'';
}
function addPicture(key,n,index){
  const staff=$('staff').cloneNode(true);
  const diagram=$('diagram').cloneNode(true);
  for(const svg of [staff,diagram]){
    svg.removeAttribute('id');
    svg.removeAttribute('style');
    svg.setAttribute('aria-hidden','true');
    svg.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  }
  diagram.querySelectorAll('text, path[stroke-dasharray]').forEach(el=>el.remove());
  diagram.setAttribute('viewBox','0 45 360 143');
  drawStaff(staff,n);
  drawHoles(diagram,n,true);
  const title=document.createElement('span');
  title.textContent=noteText(n);
  const number=document.createElement('small');
  number.textContent=index+1;
  const beat=document.createElement('small');
  const {length,gap}=music[index];
  const duration={0.25:'¼',0.5:'½',0.75:'¾',1.5:'1½',4.5:'4½',0.333:'⅓',0.334:'⅓'}[length]||length;
  beat.textContent=duration+(length>1?' beats':' beat')+(gap?' + rest':'');
  key.replaceChildren(number,title,staff,diagram,beat);
  key.setAttribute('aria-label','Note '+(index+1)+', '+noteText(n)+', '+beat.textContent);
}
function setupLesson(){
  if(!tune) return;
  document.body.classList.add('songbook');
  document.title=tune.title+' · '+(full?'Full':'Simple')+' · Alto C';
  document.querySelector('h1').textContent=tune.title;
  $('modes').hidden=false;
  $('modes').append($('restart'));
  $('nextSong').hidden=false;
  $('sheet').append($('nextSong'));
  $('exercise').hidden=true;
  $('exercise').add(new Option('Lesson','zelda',true,true));
  $('exercise').value='zelda';
  $('simple').href='?song='+tune.id;
  $('full').href='?song='+tune.id+'&full=1';
  $(full?'full':'simple').setAttribute('aria-current','page');
  $('advice').textContent=tune.tip+(full && tune.change?' '+tune.change:'');
  $('sheet').hidden=false;
  $('lesson').after(document.querySelector('.listen'));
  $('nextSong').before($('keys'));
  $('guide').textContent='Play one note at a time. Pause briefly between repeated notes. The mic checks pitch and order at your pace.';
  $('play').onclick=demo;
  const next=songs[(songs.indexOf(tune)+1)%songs.length];
  $('nextSong').textContent=full?'Next · '+next.title+' →':'Try the full melody →';
  $('nextSong').href=full?'?song='+next.id:$('full').href;
}
let demoTimers=[],demoNodes=[],demoActive=false;
function endDemo(){
  if(!demoActive) return;
  demoActive=false;
  demoTimers.forEach(clearTimeout);
  demoNodes.forEach(node=>node.stop());
  demoTimers=[];
  demoNodes=[];
  $('play').textContent='▶ Listen';
  $('tempo').disabled=false;
  document.querySelector('.demo')?.classList.remove('demo');
  quietUntil=performance.now()+300;
  release();
  progress();
  display();
  $('hint').textContent=stream?'Your turn. Play the highlighted note.':'Start the microphone to try it yourself.';
}
async function demo(){
  if(demoActive) return endDemo();
  await audio();
  if(!context || demoActive) return;
  voice?.stop();
  demoActive=true;
  quietUntil=Infinity;
  $('play').textContent='■ Stop';
  $('scale').scrollIntoView({block:'nearest'});
  $('tempo').disabled=true;
  $('hint').textContent='Playing the melody. Scoring is paused.';
  const seconds=60/Number($('tempo').value);
  let offset=.06;
  const start=context.currentTime;
  music.forEach(({midi,length,gap},i)=>{
    const osc=context.createOscillator(),gain=context.createGain();
    const time=start+offset;
    const duration=length*seconds*.9;
    osc.frequency.value=hz(midi);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(.13,time+.018);
    gain.gain.setValueAtTime(.13,time+duration-.035);
    gain.gain.linearRampToValueAtTime(0,time+duration);
    osc.connect(gain).connect(context.destination);
    osc.start(time);
    osc.stop(time+duration);
    demoNodes.push(osc);
    demoTimers.push(setTimeout(()=>{
      document.querySelector('.demo')?.classList.remove('demo');
      $('keys').children[i].classList.add('demo');
      fingering(midi);
      $('reading').textContent='Reference · '+noteText(midi);
      $('progress').textContent='Listening · '+(i+1)+' of '+music.length;
    },offset*1000));
    offset+=(length+gap)*seconds;
  });
  demoTimers.push(setTimeout(endDemo,offset*1000));
}
