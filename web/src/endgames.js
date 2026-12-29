/* Static previews on the endgame chooser use the shared board renderer. */
document.addEventListener('DOMContentLoaded',()=>{
 for(const root of document.querySelectorAll('cg-board[data-endgame-fen]')){
  const fen=root.dataset.endgameFen,turn=fen.split(' ')[1];
  const board=new ChessilBoard(root,{state:()=>({fen,turn,side:turn,moves:[],watcher:true,connected:false,finished:true}),readOnly:true,showContext:false});
  board.setOrientation(turn);board.render(boardgen(fen));root.removeAttribute('tabindex');
 }
});
