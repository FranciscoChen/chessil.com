/* Moves play recordings of real chess pieces; nothing else makes a sound.
 * Audio starts only after a gesture; historical/replayed moves never make sound. */
window.ChessilSound = (() => {
 let context, unlocked=false;
 // One file holds equal slots, two takes in a row for each piece and for captures.
 const slots='pnbrqkx',slot=.22,gap=.17;
 let recordings;
 function load(){return recordings ||= fetch('/sounds/pieces-46445ffa.wav').then(response=>{if(!response.ok)throw new Error('Piece sounds: '+response.status);return response.arrayBuffer();}).then(data=>context.decodeAudioData(data)).catch(error=>{recordings=null;console.error(error);});}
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
  try {context ||= new Audio();context.resume().catch(()=>{});unlocked=true;if(document.querySelector('cg-board'))load();}catch(_){}
 }
 function preview(event){strike([event==='capture'?'x':slots[Math.floor(Math.random()*6)]],true);}
 document.addEventListener('pointerdown',unlock,{once:true});
 document.addEventListener('keydown',unlock,{once:true});
 return {preview,move,unlock};
})();
