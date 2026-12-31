/* One preference shared by desktop and mobile training controls. Advanced
 * lessons keep their own, which starts off; call refresh when the level changes. */
window.ChessilHintToggle = function hintToggle(buttons, onChange, advanced = () => false) {
 const keys = ['chessil.training.hints', 'chessil.training.hints.advanced'], enabled = [true, false];
 keys.forEach((key, level) => { try { enabled[level] = (localStorage.getItem(key) || (level ? 'off' : 'on')) === 'on'; } catch (_) {} });
 const level = () => Number(advanced()), current = () => enabled[level()];
 current.refresh = () => buttons.forEach(button => button?.setAttribute('aria-pressed', String(current())));
 buttons.forEach(button => {
  if (!button) return;
  button.onclick = () => {
   const on = enabled[level()] = !current();
   try { localStorage.setItem(keys[level()], on ? 'on' : 'off'); } catch (_) {}
   current.refresh();
   onChange(on);
  };
 });
 current.refresh();
 return current;
};
