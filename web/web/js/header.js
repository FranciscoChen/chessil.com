/* Global header controller: one open surface, native controls, no DOM swapping.
 * Search cancels stale requests; keyboard navigation follows the visible links. */
var lang=document.documentElement.lang||'en',loggedin=0;
function headerfunctions(){
 const header=document.querySelector('.site-header');if(!header||header.dataset.ready)return;header.dataset.ready='true';
 const triggers=[...header.querySelectorAll('[data-header-toggle]')],nav=header.querySelector('#n'),mobile=matchMedia('(max-width:900px)'),backdrop=header.querySelector('.header-backdrop');let active=null;
 const areas=[...nav.querySelectorAll('.nav-area')];
 // Phone menu: one area at a time, starting with the one that holds this page.
 function showArea(area){for(const item of areas){item.classList.toggle('nav-open',item===area);item.querySelector('.nav-tab').setAttribute('aria-expanded',String(item===area));}(area.querySelector('.nav-links [aria-current]')||area.querySelector('.nav-links a')).scrollIntoView({block:'nearest'});}
 function setOpen(trigger){
  if(trigger!==active)header.querySelectorAll("[data-header-view]").forEach(el=>el.hidden=el.dataset.headerView!=="main");
  for(const item of triggers){const open=item===trigger;item.setAttribute('aria-expanded',String(open));item.parentElement.classList.toggle('shown',open);}
  active=trigger;const navOpen=trigger?.getAttribute('aria-controls')==='n';nav.classList.toggle('header-nav-open',navOpen);header.querySelector('#x').checked=navOpen;backdrop.hidden=!navOpen;
  if(navOpen)showArea(nav.querySelector('.nav-here')||areas[1]);
  document.body.classList.toggle('header-nav-open',navOpen&&mobile.matches);
  if(trigger){header.dispatchEvent(new CustomEvent('chessil:menu-open',{bubbles:true,detail:{id:trigger.getAttribute('aria-controls')}}));if(trigger.id==='search-toggle')header.querySelector('#header-search-input').focus();}
 }
 window.ChessilHeader={close:()=>setOpen(null),toggle:trigger=>setOpen(active===trigger?null:trigger)};
 header.addEventListener('click',event=>{
  const tab=mobile.matches&&event.target.closest('.nav-tab');if(tab){event.preventDefault();showArea(tab.parentElement);return;}
  const trigger=event.target.closest('[data-header-toggle]');if(trigger){window.ChessilHeader.toggle(trigger);return;}
  if(event.target.closest('.header-backdrop'))setOpen(null);
  const view=event.target.closest('[data-header-show]');if(view){const name=view.dataset.headerShow;header.querySelectorAll('[data-header-view]').forEach(el=>el.hidden=el.dataset.headerView!==name);const first=header.querySelector('[data-header-view="'+name+'"] button');first?.focus();}
  if(event.target.closest('#open-board-settings,#n a'))setOpen(null);
  if(event.target.closest('[data-board-flip]')){const previous=active;setOpen(null);previous?.focus();}
 });
 document.addEventListener('click',event=>{if(!header.contains(event.target))setOpen(null);});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&active){const previous=active;setOpen(null);previous.focus();event.preventDefault();}
  if(!active||!['ArrowDown','ArrowUp','Home','End'].includes(event.key)||event.target.matches('input,textarea,select'))return;
  const panel=document.getElementById(active.getAttribute('aria-controls')),items=[...panel.querySelectorAll('a[href],button,input')].filter(el=>el.getClientRects().length&&!el.disabled);if(!items.length)return;
  event.preventDefault();const index=items.indexOf(document.activeElement);items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
 });
 document.addEventListener('focusin',event=>{if(active&&!header.contains(event.target))setOpen(null);});
 mobile.addEventListener('change',()=>{setOpen(null);nav.querySelectorAll('a.nav-tab').forEach(tab=>tab.removeAttribute('aria-expanded'));});
 // Swipe the menu away to the left.
 let swipe=null;header.addEventListener('touchstart',event=>{const touch=event.touches[0];swipe=active?.getAttribute('aria-controls')==='n'&&event.touches.length===1?[touch.clientX,touch.clientY]:null;},{passive:true});
 header.addEventListener('touchend',event=>{if(!swipe)return;const touch=event.changedTouches[0],x=swipe[0]-touch.clientX,y=Math.abs(swipe[1]-touch.clientY);swipe=null;if(x>60&&x>2*y)setOpen(null);});
 const input=header.querySelector('#header-search-input'),results=header.querySelector('.complete-list'),host=header.querySelector('#clinput');let timer,request,sequence=0;
 input.addEventListener('input',()=>{clearTimeout(timer);request?.abort();const current=++sequence;results.replaceChildren();if(input.value.trim().length<2)return;timer=setTimeout(async()=>{request=new AbortController();try{const response=await fetch('/search',{method:'POST',body:input.value.trim(),signal:request.signal});if(!response.ok)throw Error();const users=await response.json();if(current!==sequence)return;for(const username of users){const a=document.createElement('a');a.className='header-row';a.href='/@/'+encodeURIComponent(username);const initial=document.createElement('span');initial.className='header-avatar';initial.textContent=username[0].toUpperCase();initial.setAttribute('aria-hidden','true');a.append(initial,username);results.append(a);}if(!users.length)results.textContent=host.dataset.empty;}catch(error){if(error.name!=='AbortError'&&current===sequence)results.textContent=host.dataset.error;}},300);});
 isloggedin();
}
async function isloggedin(){try{const response=await fetch('/loggedin',{method:'POST'});if(response.ok){loggedin=Number(await response.text())===1?1:0;updateuserbutton();}}catch(_){}}
function updateuserbutton(){for(const id of ['login','header-register','profile','logout']){const el=document.getElementById(id);if(el)el.classList.toggle('none',['profile','logout'].includes(id)?!loggedin:!!loggedin);}}
document.addEventListener('DOMContentLoaded',headerfunctions);
