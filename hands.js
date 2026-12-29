// Player view: both groups run index to pinky, the left hand coming
// over the far edge and the right hand reaching back from the tail.
const raised=[[35,85],[66,76],[107,60],[137,51],[201,140],[236,117],[276,111],[310,102]];
const lengths=[98,106,99,79];
const widths=[12.5,12.8,11.8,11.5];
const roots=[[14,25],[47,11],[79,4],[114,9],[251,176],[282,164],[321,152],[351,129]];

function hand(contacts,right,slide,brace){
  let shape='',detail='',previous;
  const bracedLeft=[[6,48],[34,12],[71,0],[110,9]];
  for(let j=0;j<4;j++){
    const i=j+(right?4:0);
    const [x,y]=contacts[i];
    const shift=right?(slide && j<2?[-9,-9]:brace?[6,2]:[0,0]):slide?[6,12]:[0,0];
    const [bx,by]=!right&&brace?bracedLeft[j]:roots[i].map((p,k)=>p+shift[k]);
    const reach=Math.hypot(x-bx,y-by);
    const w=right&&j===3?10.2:widths[j],length=lengths[j];
    const ux=(x-bx)/reach,uy=(y-by)/reach;
    const side=right?-1:1;
    const rim=brace && i===0;
    const bend=rim?-4.6:(right?[3,1,-0.6,4]:[-5,-4,-3,-2])[j];
    // A shallow arc projects the knuckle toward the viewer. Taper the
    // distal pad, keeping the thumb-side edge of the braced index upright.
    const arc=t=>bend*Math.sin(Math.PI*Math.max(0,Math.min(1,t/reach)));
    const pt=(t,s)=>{
      const across=s+arc(t);
      return [bx+ux*t+side*uy*across,by+uy*t-side*ux*across].join(' ');
    };
    const a=reach*.47,b=reach*.77,r=w*.92;
    const web=Math.min(15,reach*.22);
    if(j===0){
      shape=(right?'M337 284C302 222 ':'M-47 -75C-12 -8 ')+pt(-24,-w)+' '+pt(0,-w);
    }else{
      shape+=' C'+previous+' '+pt(web-10,-w)+' '+pt(web,-w);
    }
    shape+=' Q'+pt(a*.86,-w*1.13)+' '+pt(a,-w*1.06)+
      ' C'+pt(a+8,-w)+' '+pt(b,-w*.89)+' '+pt(reach,-r)+
      ' C'+pt(reach+1.31*r,-r)+' '+pt(reach+1.31*r,r)+' '+pt(reach,r)+
      ' C'+pt(b,w*.89)+' '+pt(a+8,w)+' '+pt(a,w*1.06)+
      ' Q'+pt(a*.83,w*1.13)+' '+pt(j===3?0:web,w);
    previous=pt(web-10,w);
    if(j===3) shape+=' C'+pt(-20,w)+(right?' 388 133 430 155L440 284Z':' 100 -47 69 -79Z');
    const rot=Math.atan2(-ux,uy)*180/Math.PI;
    const nail=Math.min(11,reach*.115);
    const c=side*arc(a),e=side*arc(b);
    detail+=`<g data-length="${length}" data-reach="${reach}" transform="translate(${bx} ${by}) rotate(${rot})">
      <ellipse cx="${c}" cy="${a+2}" rx="9" ry="7" fill="#bd7052" opacity=".15"/>
      <path d="M${c-6} ${a}q6 -3 12 0m-10 3q4 -2 8 0 M${e-5} ${b}q5 -2 10 0" fill="none" stroke="#aa6246" stroke-width="1.1" opacity=".7"/>
      <path fill="none" stroke="#fff7df" stroke-width="4" opacity=".33" stroke-linecap="round" d="M-6 3Q${c*1.6-7} ${a} ${e-6} ${b-5}"/>
      <path transform="translate(${rim?-6:side*arc(reach-nail)/2} 0) scale(${rim ? .5 : 1} 1)" d="M-6 ${reach-nail}q6 -4 12 0l.5 ${nail+2}q-6.5 7 -13 0Z" fill="#ffdbc3" stroke="#c8896d" stroke-width="1"/>
    </g>`;
  }
  return '<g><path d="'+shape+'" fill="url(#palm)" stroke="#90513b" stroke-linejoin="round" stroke-width="1.5"/>'+detail+'</g>';
}

function thumbs(left,right){
  const l=left?'M-14 0 Q4 46 39 73L71 107C83 122 107 105 94 88L66 50Q56 34 44 9Z':'M-15 0Q-7 47 22 74C37 89 57 70 43 54L15 8Z';
  const r=right?'M390 222Q332 150 294 137Q260 121 233 89C222 75 199 89 207 107L238 145Q268 165 305 208Z':'M390 222Q350 157 313 132L260 88C245 75 228 99 243 112L288 155Q315 183 333 219Z';
  return `<g class="skin" stroke="#95553c" stroke-width="1.6" fill="url(#skin)">
    <path d="${l}"/><path d="${r}"/>
    <g fill="none" stroke-width="1.2">
      <path d="${left?'M50 81Q53 69 68 65M54 84Q55 75 66 70':'M4 50Q10 39 26 36'}"/>
      <path d="${right?'M232 128q6 -14 22 -14M237 130q6 -10 15 -11M270 152q6 -9 13 -10':'M264 129q5 -12 15 -15M294 153q9 -8 17 -8'}"/>
    </g></g>`;
}
