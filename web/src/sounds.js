/* Moves play recordings of real chess pieces; alerts are small synthesized cues.
 * Audio starts only after a gesture; historical/replayed moves never make sound. */
window.ChessilSound = (() => {
 let context, unlocked=false, pendingStart=0;
 const palettes={
  ivory:{type:'sine',base:392,decay:.11,filter:1600},
  midnight:{type:'triangle',base:220,decay:.18,filter:950}
 };
 // Ratios and timing make every event distinct within either palette.
 const patterns={start:[[1,0,.13],[1.25,.12,.13],[1.5,.24,.22]],
  end:[[1.5,0,.16],[1.25,.14,.16],[1,.28,.32]],
  clock:[[2,0,.06],[2,.14,.06]],check:[[1.5,0,.1],[2,.09,.15]]};
 // One file holds equal slots, two takes in a row for each piece and for captures.
 const slots='pnbrqkx',slot=.22,gap=.17;
 let recordings;
 function load(){return recordings ||= fetch('/sounds/pieces.wav').then(response=>{if(!response.ok)throw new Error('Piece sounds: '+response.status);return response.arrayBuffer();}).then(data=>context.decodeAudioData(data)).catch(error=>{recordings=null;console.error(error);});}
 function strike(sounds,preview=false) {
  const p=window.ChessilPreferences?.get();
  if(!p || (!preview && (p.muted || document.hidden)) || !context || !unlocked || p.volume===0)return;
  const wanted=sounds.filter(sound=>p.events[sound==='x'?'capture':'move']!=='off'),asked=performance.now();
  if(!wanted.length)return;
  load().then(buffer=>{
   // A first download that arrives late must not sound after the move is over.
   if(!buffer || (!preview && performance.now()-asked>400))return;
   wanted.forEach((sound,index)=>{
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;gain.gain.value=p.volume/100;source.connect(gain).connect(context.destination);
    source.start(context.currentTime+index*gap,(slots.indexOf(sound)*2+(Math.random()<.5?0:1))*slot,slot);
    source.onended=()=>{source.disconnect();gain.disconnect();};
   });
  });
 }
 // `pieces` is the position before the move. Castling and promotion sound twice.
 function move(move,pieces) {
  const from=move.slice(0,2),to=move.slice(2,4),piece=pieces[from].p;
  if(piece==='k' && Math.abs(from.charCodeAt(0)-to.charCodeAt(0))===2){strike(['k','r']);return;}
  const capture=pieces[to].p!==' ' || (piece==='p' && from[0]!==to[0]);
  strike([capture?'x':piece,...(move[4]?[move[4]]:[])]);
 }
 function unlock() {
  const Audio=window.AudioContext || window.webkitAudioContext;
  if(!Audio)return;
  try {context ||= new Audio();context.resume().catch(()=>{});unlocked=true;if(document.querySelector('cg-board'))load();if(pendingStart>Date.now()){pendingStart=0;play('start');}}catch(_){}
 }
 function play(event,preview=false,override) {
  if(event==='move' || event==='capture'){strike([event==='capture'?'x':slots[Math.floor(Math.random()*6)]],preview);return;}
  const p=window.ChessilPreferences?.get();
  if(event==='start' && !unlocked){pendingStart=Date.now()+15000;return;}
  if(!p || (!preview && (p.muted || document.hidden)) || !context || !unlocked || !patterns[event])return;
  const selection=override || p.events[event];
  if(selection==='off' || p.volume===0)return;
  const theme=selection==='theme'?(p.sound==='auto'?(document.documentElement.dataset.theme==='light'?'ivory':'midnight'):p.sound):selection;
  const palette=palettes[theme] || palettes.ivory;
  // The per-event envelope and a global ceiling avoid clicks and loud layering.
  const time=context.currentTime;
  for(const [ratio,offset,length] of patterns[event]) {
   const oscillator=context.createOscillator(),gain=context.createGain(),filter=context.createBiquadFilter();
   oscillator.type=palette.type;oscillator.frequency.setValueAtTime(palette.base*ratio,time+offset);
   filter.type='lowpass';filter.frequency.value=palette.filter;
   const duration=length+palette.decay;
   gain.gain.setValueAtTime(.0001,time+offset);
   gain.gain.exponentialRampToValueAtTime(.13*p.volume/100,time+offset+.008);
   gain.gain.exponentialRampToValueAtTime(.0001,time+offset+duration);
   oscillator.connect(filter).connect(gain).connect(context.destination);
   oscillator.start(time+offset);oscillator.stop(time+offset+duration+.02);
   oscillator.onended=()=>{oscillator.disconnect();filter.disconnect();gain.disconnect();};
  }
 }
 document.addEventListener('pointerdown',unlock,{once:true});
 document.addEventListener('keydown',unlock,{once:true});
 return {play,move,unlock};
})();
