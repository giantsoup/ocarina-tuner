// Single-line practice arrangements. Uppercase starts at C5, lowercase at C6.
// Each duration is in quarter beats. A plus sign adds silence after a note.
const songs = [];
function phrase(pitches, rhythm) {
  const beats = rhythm.trim().split(/ +/);
  if (pitches.length !== beats.length) throw Error('Check rhythm for '+pitches);
  return Array.from(pitches, (symbol,i)=>{
    const [length,gap=0]=beats[i].split('+').map(Number);
    const midi={C:72,D:74,E:76,F:77,X:78,G:79,A:81,T:82,B:83,c:84,x:85,d:86,e:88,f:89}[symbol];
    if(!midi || !length) throw Error('Unknown note '+symbol);
    return {midi,length,gap};
  });
}
function song(id,title,tip,call,answer,options={}){
  const simple=options.simple||call;
  const full=[call,...(options.echo?[call]:[]),...answer];
  songs.push({id,title,tip,simple,full,change:options.change||''});
}
song('epona','Epona’s Song','Start high. Let the third note ring before you repeat the descent.',
  phrase('dBAdBA','.5 .5 2 .5 .5 2'),[phrase('dBABA','.5 .5 1 1 3')]);
song('saria','Saria’s Song','Keep your left pinky down. Move the right index and the two left fingers together on the first jump.',
  phrase('FABFAB','.5 .5 1 .5 .5 1'),[phrase('FABedBCBGE','.5 .5 .5 .5 1 .5 .5 .5 .5 3')]);
song('time','Song of Time','Hold the low D twice as long as the A. Seal the large holes before adding air.',
  phrase('ADFADF','1 2 1 1 2 1'),[phrase('AdBGFGADCED','.5 .5 1 1 .5 .5 1 1 .5 .5 1')]);
song('storms','Song of Storms','Play the first two notes lightly, then lift the left thumb for the octave jump.',
  phrase('DFdDFd','.25 .25 1 .25 .25 1'),[phrase('efefedA','.75 .25 .25 .25 .25 .25 1')]);
song('lullaby','Zelda’s Lullaby','Sing the three-note shape first. Let the last note of each group settle.',
  phrase('XAEXAE','2 1 3 2 1 3'),[phrase('XAedA','2 1 2 1 6')],
  {simple:phrase('BdABdA','2 1 3 2 1 3'),change:'The full melody is a fourth lower so the high answer fits your alto C.'});
song('sun','Sun’s Song','Leave a breath after each group of three. Play the rising answer in one breath.',
  phrase('ECAECA','.5 .5 .5+1 .5 .5 .5+1.25'),[phrase('EGABcd','.25 .25 .25 .25 .25 1.5')],
  {simple:phrase('AFdAFd','.5 .5 .5+1 .5 .5 .5'),change:'The full melody is a fourth lower to keep the final climb in range.'});
const echo={echo:true};
song('forest','Minuet of Forest','Keep the first D short. Land on the upper D without squeezing the mouthpiece.',
  phrase('DdBABA','.5 .5 2 .5 .5 2'),[phrase('EAGAGAGXE','.5 .5 1 1 .333 .333 .334 2 6')],echo);
song('water','Serenade of Water','Separate the two A notes with a gentle tongue attack and a short break.',
  phrase('DFAAB','1 1 1 1 2'),[phrase('ADFGFEGX','1 1 1 .5 .5 1 1 6')],echo);
song('spirit','Requiem of Spirit','Use the low D as your anchor. Slow down slightly on the final return.',
  phrase('DFDAFD','1 .5 .5 1 1 4'),[phrase('DFDAFD','1 .5 .5 1 1 5')],echo);
song('light','Prelude of Light','Keep the A steady as you move back up to D. Listen for the ascending broken chord at the end.',
  phrase('dAdABd','.5 1.5 .5 .5 .5 4.5+2'),[phrase('DXADXAdXAxd','.5 .5 .5 .5 .5 .5 .5 .5 .5 .5 2')],
  {...echo,change:'The closing harp run is folded into your range. Hold the top D in place of the final chord.'});
song('shadow','Nocturne of Shadow','Give each repeated note its own attack. In the ending, listen for the half-step changes.',
  phrase('BAADBAF','1 1 .5 .5 .5 .5 4'),[phrase('BTTFBT','1 1 .5 .5 .5 .5'),phrase('cBBXcBT','1 1 .5 .5 .5 .5 8')],echo);
song('fire','Bolero of Fire','Practice four notes at a time. Keep the quick notes even and breathe between the first three runs.',
  phrase('FDFDAFAF','.25 .25 .25 .25 .25 .25 .25 .25+1'),
  [phrase('GEGEBGBG','.25 .25 .25 .25 .25 .25 .25 .25+1'),
   phrase('AFAFdAdAFDFD','.25 '.repeat(12)),
   phrase('AEAEGxGxFAFED','.25 '.repeat(12)+'3')],
  {...echo,change:'The high responses are brought down an octave in places so you can play the whole line solo.'});
