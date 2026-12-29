'use strict';
const get=id=>document.getElementById(id);
const noteName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
const masks={...fingerings,69:'1111111111',70:'1111111111',71:'1111111111',
  73:'1111111011',75:'1111110011',80:'1101001011',87:'0001001000'};
const lessons=[
  [72,'Basic hold','Start with both thumbs',
   'Put on the neck strap and sit over a cushion. With the mouthpiece toward you, curl your left fingers over the far edge. Reach in from the tail with your right hand. Both thumbs go underneath. Let the pads seal the holes with a gentle curve. Rest the mouthpiece lightly at your lips.',
   'Without blowing, alternate C5 and D5. Lift just the right pinky, then put it back. Notice how little pressure you need.'],
  [79,'Tail support','Give the pinky a new job',
   'As the right fingers come off, move the right pinky onto the narrow tail beyond its hole. Let the right thumb carry the weight from below. Let the other lifted fingers hover near their holes.',
   'Alternate F5 and G5. On G5, touch the tail with your pinky and hover the other right fingertips. Check that the pinky hole stays completely clear.'],
  [86,'Thumb release','Brace before you lift',
   'Before opening the left thumb, place the side of your left index finger against the rounded left end beside its hole. Keep it upright so the instrument cannot roll forward. Keep your right thumb underneath and right pinky on the tail. On E6, roll the right thumb off its hole without losing contact.',
   'Alternate C6 and D6. Move the left index to the rim as the left thumb opens. Keep your left pinky sealed. Next, try E6 by rolling the right thumb onto the ceramic beside its hole.'],
  [89,'All holes open','Keep three points of contact',
   'Start on D6. Keep the right pinky on the tail and left index against the rounded left end. Straighten the right thumb slightly to roll its pad off the hole while it still supports the underside. That gives you E6. Lift only the left pinky for F6.',
   'Move silently through D6, E6, F6 and back. Keep the mouthpiece lightly at your lips. If the instrument tips, put your fingers back down and reset over a cushion.']
];
const fingerNames=['index','middle','ring','pinky','index','middle','ring','pinky'];
const shell='<path d="'+instrumentOutline+'" fill="url(#ceramic)" stroke="#174b47" stroke-width="1.8"/>';
function hole(x,y,r){
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#162d36" stroke="#b5e0cd" stroke-width="1.6"/>';
}
function mark(x,y,type){
  const path=type==='support'?'<rect x="-6" y="-6" width="12" height="12" rx="2" fill="#ffb438" stroke="#743f0e" transform="rotate(45)"/>':'<circle r="6" fill="#167abd" stroke="white"/>';
  return '<g transform="translate('+x+' '+y+')" stroke-width="1.6" data-contact="'+type+'">'+path+'</g>';
}
// The two orthographic renders share the hole chart’s coordinate system.
function grip(n,side){
  return `<image class="skin" href="grips/${side}${n}.webp?v=2" x="-60" y="-92" width="480" height="364"/>`;
}
function draw(n,mask,sub){
  const support={};
  if(n>=79) support[7]=[326,87];
  if(n>=85) support[0]=[21,105];
  get('body').innerHTML=shell+holes.map(([x,y,r],i)=>hole(x,y,(i<8?mask[i]==='1':sub[i-8])?Math.min(r,6):r)).join('');
  get('fingers').innerHTML=grip(n,'f');
  get('marks').innerHTML=holes.map(([x,y],i)=>{
    if(i<8 && support[i]) return mark(...support[i],'support');
    return (i<8?mask[i]==='1':sub[i-8])?mark(x,y,'seal'):'';
  }).join('');
  get('brace').hidden=n<85;
  const L=mask[8]==='1',R=mask[9]==='1';
  get('back').innerHTML=grip(n,'b')+'<g opacity=".46">'+shell+'</g>'+
    hole(84,98,13)+hole(220,99,11)+
    '<path d="M143 116l10 -12 10 12-10 5Z" fill="#132f32"/>'+
    (L?mark(84,98,'seal'):'')+mark(R?220:250,99,R?'seal':'support');
  get('thumbText').innerHTML='<p><b>Left</b> · '+(L?'Seal the thumb hole.':'Lift clear of the hole.')+'</p><p><b>Right</b> · '+(R?'Seal the hole and carry the weight.':'Roll onto solid ceramic beside the hole. Keep supporting the body.')+'</p>';
  get('back').setAttribute('aria-label',get('thumbText').innerText);
  const list=start=>fingerNames.slice(start,start+4).filter((f,i)=>mask[i+start]==='1').join(', ')||'none';
  get('frontText').innerHTML='<b>Seal on top</b><br>Left · '+list(0)+'<br>Right · '+list(4)+
    (n>=79?'<br><b>Brace</b> · Right pinky on the tail'+(n>=85?' and side of the left index against the rounded end':'')+(R?'.':'. Keep the right thumb on solid ceramic underneath.'):'')+
    '<br><b>Tiny holes</b> · '+(sub[0]?(sub[1]?'Slide both middle fingers over the tiny holes while sealing their main holes.':'Cover the left tiny hole with the left middle pad as well. Leave the right tiny hole open.'):sub[1]?'Slide the right middle pad over both its main hole and the tiny one. Leave the left tiny hole open.':'Leave both open.');
  get('hands').setAttribute('aria-label',noteName(n)+'. '+get('frontText').innerText);
}
function link(n,label,current=false){
  return '<a href="?note='+n+'"'+(current?' aria-current="page"':'')+'>'+label+'</a>';
}
function render(){
  const query=Number(new URLSearchParams(location.search).get('note'));
  const n=Object.hasOwn(masks,query)?query:72;
  const stage=n<79?0:n<85?1:n<89?2:3;
  const [,title,heading,message,drill]=lessons[stage];
  get('steps').innerHTML=lessons.map(([note,name],i)=>link(note,(i+1)+' · '+name,i===stage)).join('');
  get('title').textContent=noteName(n);
  get('previous').href='?note='+Math.max(69,n-1);
  get('previous').style.visibility=n===69?'hidden':'visible';
  get('next').href='?note='+Math.min(89,n+1);
  get('next').style.visibility=n===89?'hidden':'visible';
  document.title=noteName(n)+' · Holding guide';
  get('count').textContent='LESSON '+(stage+1)+' OF 4';
  get('lessonTitle').textContent=heading;
  get('instruction').textContent=message;
  get('drill').textContent=drill;
  get('moves').innerHTML=stage<3?link(lessons[stage+1][0],'Next · '+lessons[stage+1][1]+' →'):link(72,'Return to the basic hold');
  get('notes').innerHTML=Object.keys(masks).map(Number).map(m=>link(m,noteName(m),m===n)).join('');
  draw(n,masks[n],[n===69||n===70,[69,71,73,75].includes(n)]);
  get("model").dataset.note=n;
  document.dispatchEvent(new CustomEvent("gripchange",{detail:n}));
}
get('toggle').onclick=()=>{
  const hidden=document.body.classList.toggle('noHands');
  get('toggle').textContent=hidden?'Show hands':'Hide hands';

};
document.addEventListener('click',event=>{
  const a=event.target.closest('a[href^="?note="]');
  if(!a||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
  event.preventDefault();
  history.pushState(null,'',a.href);
  render();
  if(innerWidth<=760 && !a.closest('#pitch')) get('steps').scrollIntoView();
});
addEventListener('popstate',render);
render();
