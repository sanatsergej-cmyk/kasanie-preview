(() => {
  const canvas = document.querySelector('#hero-water');
  const image = document.querySelector('#hero-source');
  const water = window.KasanieWater.create(canvas, image, {duration:8,positionX:()=>document.body.classList.contains('site-mode')&&innerWidth<=760?.83:.5});
  const motionState = {time:0};
  const tl = gsap.timeline({paused:true});
  tl.to(motionState, {time:8,duration:8,ease:'none',onUpdate:()=>water.draw(motionState.time)},0);
  window.__timelines = window.__timelines || {};
  window.__timelines['kasanie-water'] = tl;
  water.ready.then(()=>{water.draw(motionState.time);canvas.dataset.ready='true';}).catch(()=>{canvas.hidden=true;});
  window.addEventListener('hf-seek',e=>{const t=e.detail?.time||0;water.draw(t);});
  if(!document.body.classList.contains('site-mode')) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  const motionButton=document.querySelector('#motion-control');
  const updateMotion=()=>{motionButton.textContent=paused?'Включить анимацию':'Остановить анимацию';motionButton.setAttribute('aria-pressed',String(paused));};
  gsap.ticker.add((t,delta)=>{if(!paused&&!document.hidden) { motionState.time=(motionState.time+Math.min(delta,60)*.001)%8;water.draw(motionState.time);canvas.dataset.phase=motionState.time.toFixed(2); }});
  gsap.ticker.fps(30);
  motionButton.addEventListener('click',()=>{paused=!paused;updateMotion();});
  reduced.addEventListener('change',e=>{paused=e.matches;updateMotion();});updateMotion();
  if(!reduced.matches){gsap.fromTo('.hero-title>span',{y:28,opacity:0},{y:0,opacity:1,duration:.8,stagger:.09,ease:'power3.out'});gsap.fromTo('.hero-description,.hero-actions',{y:14,opacity:0},{y:0,opacity:1,duration:.7,stagger:.09,delay:.3,ease:'power2.out'});}
  const menuButton=document.querySelector('.menu-toggle'), menu=document.querySelector('.mobile-menu');
  const closeMenu=()=>{menu.hidden=true;menuButton.setAttribute('aria-expanded','false');};
  menuButton.addEventListener('click',()=>{const open=menu.hidden;menu.hidden=!open;menuButton.setAttribute('aria-expanded',String(open));});
  const show=dialog=>{closeMenu();dialog.showModal();document.body.classList.add('dialog-open');};
  document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close-dialog').addEventListener('click',()=>d.close());d.addEventListener('close',()=>document.body.classList.remove('dialog-open'));d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});});
  document.querySelectorAll('[data-contacts]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();show(document.querySelector('#contact-dialog'));}));
  document.querySelectorAll('[data-book]').forEach(el=>el.addEventListener('click',()=>show(document.querySelector('#booking'))));
  let choice='Помогите выбрать';
  const updateBooking=()=>{const branch=document.querySelector('[name=branch]:checked').value;document.querySelector('#selection').textContent=choice+' · '+(branch==='1'?'Щербака, 1к4':'Блюхера, 19');document.querySelector('#booking-link').href='https://t.me/kasanie_yalta'+branch;document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===choice)));};
  document.querySelectorAll('[data-choice]').forEach(b=>b.addEventListener('click',()=>{choice=b.dataset.choice;updateBooking();}));
  document.querySelectorAll('[name=branch]').forEach(b=>b.addEventListener('change',updateBooking));updateBooking();
  const directions={watsu:{title:'Ватсу в Ялте',description:'Индивидуальный сеанс в тёплой воде. Специалист поддерживает тело и сопровождает плавные движения. Расскажем, как проходит практика и как подготовиться.',cta:'Узнать о сеансе'},training:{title:'Обучение тренеров',description:'Программы и методические материалы Марии Седуниной для специалистов, работающих с детьми в воде. Уточните содержание программы, формат и условия участия.',cta:'Получить программу'}};
  document.querySelectorAll('[data-direction]').forEach(el=>el.addEventListener('click',e=>{const key=el.dataset.direction;closeMenu();if(key==='center'){e.preventDefault();document.querySelector('#center').scrollIntoView({behavior:reduced.matches?'auto':'smooth'});return;}e.preventDefault();const d=directions[key];document.querySelector('#direction-title').textContent=d.title;document.querySelector('#direction-description').textContent=d.description;document.querySelector('#direction-chat').textContent=d.cta;show(document.querySelector('#direction-dialog'));}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});
})();
