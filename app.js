import {Coach as OriginalCoach} from './coach.mjs?v=11'
let absType=0
class AbsCoach {
 constructor(){this.side=null;this.base=null;this.lastSeen=null;this.clearLift()}
 clearLift(){this.peak=0;this.frames=0;this.reached=false}
 assess(p,t){
  if(this.lastSeen!==null&&t-this.lastSeen>600){
   this.base=null;this.side=null;this.clearLift()
  }
  const fail=()=>({issue:'Ляг боком к камере. Покажи плечо, таз и колено.'})
  const score=i=>Math.min(...[11,23,25].map(j=>p?.[j+i]?.visibility||0))
  const i=this.side!==null&&score(this.side)>=.45?this.side:score(0)>=score(1)?0:1
  if(score(i)<.45)return fail()
  const [s,h,k]=[11,23,25].map(j=>p[j+i])
  const ux=s.x-h.x,uy=s.y-h.y,vx=k.x-h.x,vy=k.y-h.y
  const size=Math.hypot(ux,uy)
  if(size<12||Math.hypot(vx,vy)<12)return fail()
  const other=p[12-i]
  if(other?.visibility>.65&&Math.hypot(s.x-other.x,s.y-other.y)>size*.8)return fail()
  const deg=180/Math.PI
  const flex=180-Math.atan2(Math.abs(ux*vy-uy*vx),ux*vx+uy*vy)*deg
  if(this.base===null){
   if(Math.abs(uy)>size*.65||ux*vx>=0)return fail()
   this.direction=Math.sign(ux)
   this.base=flex
   this.rest=Math.atan2(-uy,Math.abs(ux))*deg
  }
  this.lastSeen=t
  this.side=i
  // Hip flexion drives the count. Shoulder lift rules out knee-only motion.
  const rise=Math.atan2(-uy,ux*this.direction)*deg-this.rest
  const delta=flex-this.base
  const result={issue:'',metric:'Сгиб корпуса '+Math.max(0,Math.round(delta))+'°'}
  const full=absType===1
  const elbow=p[13+i]
  const near=elbow?.visibility>=.5&&Math.hypot(elbow.x-k.x,elbow.y-k.y)<size*.23
  const target=full?(near?24:32):12
  const floor=full?14:8
  if(delta>=floor&&rise>=(full?10:4)){
   if(!this.frames)this.start=t
   this.frames++
   this.peak=Math.max(this.peak,delta)
   if(delta>=target&&rise>=(full?16:7))this.reached=true
  }
  const bottom=Math.min(full?16:10,Math.max(full?11:7,this.peak*.38))
  if(this.frames&&delta<=bottom&&rise<=(full?17:10)){
   if(this.reached&&this.frames>=2&&t-this.start>=140){
    result.rep=true
    result.cue='Повторение засчитано.'
   }
   this.clearLift()
  }
  if(!this.frames&&rise<5&&delta<0){
   this.base+=Math.max(-3,delta*.45)
   this.rest+=Math.max(-3,Math.min(0,rise*.45))
  }
  return result
 }
}
class Coach extends OriginalCoach {
 constructor(mode){super(mode);if(mode===3)return new AbsCoach()}
}
const absTab=document.createElement('button')
absTab.textContent='Пресс'
document.querySelector('nav').append(absTab)
const $=q=>document.querySelector(q),tabs=[...document.querySelectorAll('nav button')],video=$('video'),canvas=$('canvas'),ctx=canvas.getContext('2d'),tip=$('#tip'),go=$('#go')
let mode=0,coach,stream,model,sound=true,active=false,total=0,start,lastTime=-1,frame,clock,spoken=0,issue='',since=0,hold=0
const setup=['Встань боком к камере. В кадре должны быть видны плечи, таз и стопы.','Поставь камеру сбоку. В кадре должны быть плечо, локоть, кисть и таз.','Поставь камеру немного сбоку. В кадре должны быть видны лицо, кисти и таз.']
const guide=['Отведи таз назад, держи пятки на полу. Ориентир — бедро примерно параллельно полу. Для подсказок выбран допуск ±12° к горизонтали. На экране показан угол колена.','Держи корпус ровно. Сгибай локти, затем выпрями руки. Счётчик отслеживает сгибание локтя. Если видны лодыжки, тренер также проверяет положение таза.','Из виса подтянись без раскачки, подними подбородок над перекладиной и плавно вернись в вис. Тренер сравнивает высоту рта и кистей. Саму перекладину он не распознаёт.']
const sources=['https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/','https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/','https://www.marines.mil/Portals/1/Publications/FM%2021-20%20W%20CH%201.pdf#page=116']
setup.push('Ляг на спину боком к камере, согни колени. Покажи плечо, таз и колено.')
guide.push('Выбери скручивания или подъём до коленей. Поднимай корпус плавно и возвращайся в исходное положение.')
sources.push('https://www.acefitness.org/resources/everyone/exercise-library/')
const absSwitch=document.createElement('div')
absSwitch.className='row'
absSwitch.hidden=true
absSwitch.style.display='none'
const absButtons=['Скручивания','До коленей'].map((name,i)=>{
 const b=document.createElement('button')
 b.textContent=name
 b.setAttribute('aria-pressed',String(i===0))
 b.style.background=i===0?'#37383b':''
 b.onclick=()=>{
  if(mode!==3||waiting||absType===i)return
  absType=i
  absButtons.forEach((x,j)=>{x.setAttribute('aria-pressed',String(i===j));x.style.background=i===j?'#37383b':''})
  suspended=null
  reset()
 }
 absSwitch.append(b)
 return b
})
$('#tip').before(absSwitch)
absTab.addEventListener('click',()=>{if(!waiting){absSwitch.hidden=false;absSwitch.style.display='flex'}})
tabs.slice(0,3).forEach(b=>b.addEventListener('click',()=>{if(!waiting){absSwitch.hidden=true;absSwitch.style.display='none'}}))
$('#help').onclick=()=>{$('#name').textContent=tabs[mode].textContent;$('#details').textContent=guide[mode]+' Счётчик учитывает и неполные движения с возвратом в исходную позицию.';$('#source').href=sources[mode];$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
function say(msg,force=false){
 tip.textContent=msg
 if(!sound||!window.speechSynthesis||(!force&&performance.now()-spoken<3500))return
 spoken=performance.now();speechSynthesis.cancel()
 const u=new SpeechSynthesisUtterance(msg);u.lang='ru-RU';speechSynthesis.speak(u)
}
$('#sound').onclick=()=>{sound=!sound;$('#sound').setAttribute('aria-pressed',sound);$('#waves').setAttribute('d',sound?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6');if(sound)say(tip.textContent,true);else window.speechSynthesis?.cancel()}
const counter=$('output')
const goalButton=$('#goal')
const goalDialog=$('#goalDialog')
const progress=$('#progress')
const targetInput=$('#target')
const goals=new Map()
const goalKey=()=> 'more-reps.goal.'+(mode===3?'abs-'+absType:mode)
let target=0, flashUntil=0, flashColor='',pulse
function renderProgress(){
 if(!goalButton)return
 const reached=target>0&&total>=target
 goalButton.textContent=target?(reached?'✓ Цель выполнена · '+target:'Цель · '+target):'Задать цель'
 goalButton.classList.toggle('reached',reached)
 progress.hidden=!target
 progress.max=target||1
 progress.value=Math.min(total,target)
}
function restoreTarget(){
 const key=goalKey()
 let value=goals.get(key)
 if(value===undefined){
  try{value=Number(localStorage.getItem(key))}catch{}
 }
 target=Number.isInteger(value)&&value>=1&&value<=999?value:0
 renderProgress()
}
function saveTarget(n){
 if(!Number.isInteger(n)||n<0||n>999)return
 target=n
 goals.set(goalKey(),n)
 try{localStorage.setItem(goalKey(),String(n))}catch{}
 renderProgress()
 goalDialog.close()
}
if(goalButton){
 goalButton.onclick=()=>{
  targetInput.value=target||''
  goalDialog.showModal()
  targetInput.focus()
  targetInput.select()
 }
 $('#goalForm').onsubmit=e=>{e.preventDefault();saveTarget(targetInput.valueAsNumber)}
 $('#noGoal').onclick=()=>saveTarget(0)
 $('#dismissGoal').onclick=()=>goalDialog.close()
}
function showRep(){
 counter.textContent=++total
 renderProgress()
 pulse?.cancel()
 if(counter.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  pulse=counter.animate([{transform:'scale(1)'},{transform:'scale(1.13)',offset:.32},{transform:'scale(1)'}],{duration:270,easing:'ease-out'})
 }
}
const needsCorrection=cue=>/цели|Неполное|Проверь|таз|раскачки/.test(cue)
function poseColor(r,t){
 const orange='#efa05d',white='#f6f6f4',green='#83c79b'
 if(!r.metric)return white
 if(r.rep){
  flashUntil=t+680
  flashColor=r.issue||needsCorrection(r.cue)?orange:green
 }
 if(r.issue)return orange
 return t<flashUntil?flashColor:white
}

function reset(){
 flashUntil=0; pulse?.cancel()
 total=0;restoreTarget();coach=new Coach(mode);counter.textContent=0;$('time').textContent='00:00';$('#metric').textContent='';tip.textContent=setup[mode];start=performance.now();issue='';hold=0
}
tabs.forEach((b,i)=>b.onclick=()=>{if(mode===i||waiting)return;suspended=null;mode=i;tabs.forEach(x=>x.classList.toggle('on',x===b));reset();if(!active&&!stream)idle();if(active)say(setup[mode],true)})
let suspended=null,lock=null,loading=null,lastFrame=-Infinity
async function keepAwake(id){
 if(!navigator.wakeLock||document.hidden)return
 try{
  const token=await navigator.wakeLock.request('screen')
  if(id===generation&&active)lock=token
  else await token.release()
 }catch{/* Power saving mode can prevent wake locks. */}
}
function pause(){
 if(active)suspended={elapsed:performance.now()-start}
 if(active||waiting||stream){
  stop()
  tip.textContent=suspended?'Пауза. Счёт и время сохранены.':setup[mode]
 }
}
function stop(){
 off.hidden=true
 const previous=lock
 lock=null
 previous?.release().catch(()=>{})

 ++generation;waiting=false;active=false;cancelAnimationFrame(frame);clearInterval(clock);stream?.getTracks().forEach(x=>x.stop());stream=null;video.srcObject=null;video.hidden=true;$('#stage').hidden=false;ctx.clearRect(0,0,canvas.width,canvas.height);$('#badge').textContent='Камера выключена';$('article').classList.remove('live');$('#metric').textContent='';window.speechSynthesis?.cancel()
 idle()
}
async function load(){
 const {FilesetResolver,PoseLandmarker}=await import('./vision_bundle.mjs')
 return PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(location.origin),{baseOptions:{modelAssetPath:'/pose.task'},runningMode:'VIDEO',numPoses:1})
}
const stage=$('#stage')
const needsTLS=location.protocol==='http:'&&!window.isSecureContext
let generation=0,waiting=false
function idle(){
 if(suspended){
  stage.textContent='Подход на паузе'
  go.textContent='Продолжить'
  return
 }
 stage.textContent=needsTLS?'Для камеры нужен HTTPS':'Нажми «Включить камеру»'
 go.textContent=needsTLS?'Открыть через HTTPS':'Включить камеру'
 if(needsTLS)tip.textContent='На этой странице браузер не может запросить доступ. Перейди на защищённую версию сайта.'
}
function fail(message){
 stop()
 stage.textContent='Камера выключена'
 tip.textContent=message
 go.textContent='Попробовать снова'
}
function describe(err){
 switch(err.name){
 case 'SecurityError':
 case 'NotAllowedError':return 'Разреши камеру для сайта через значок слева от адреса. Проверь также разрешение камеры у браузера в настройках устройства.'
 case 'NotFoundError':return 'Камера не найдена. Проверь подключение камеры.'
 case 'AbortError':
 case 'NotReadableError':return 'Не удалось получить видео. Закрой приложения и вкладки, которые используют камеру.'
 default:return 'Камера не запустилась. Открой сайт в Chrome или Safari и повтори попытку.'
 }
}
const mobile=matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
const off=document.createElement('button')
off.textContent='Выключить камеру'
off.hidden=true
off.style.cssText='position:absolute;bottom:10px;right:10px;background:#101114dd;color:white;font-size:13px;padding:12px'
off.onclick=()=>{stop();tip.textContent=setup[mode]}
$('article').append(off)
go.onclick=()=>{
 if(!active&&!waiting&&stream){begin(generation);return}
 openCamera(false)
}
async function openCamera(automatic){
 if(needsTLS){location.assign(location.href.replace(/^http:/,'https:'));return}
 if(active||waiting){
  const done=active
  stop()
  tip.textContent=done?'Подход завершён. Повторений — '+total+'.':setup[mode]
  return
 }
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||document.featurePolicy?.allowsFeature('camera')===false){
  fail('Открой сайт отдельной вкладкой в Chrome или Safari. В этом окне запрос камеры недоступен.')
  return
 }
 const id=++generation
 waiting=true
 go.textContent='Отменить'
 stage.textContent='Ожидаем доступ к камере'
 tip.textContent='Выбери «Разрешить», когда браузер спросит о камере.'
 let step='permission'
 const hint=setTimeout(()=>{
  if(id===generation&&step==='permission')tip.textContent='Нет запроса? Проверь разрешение камеры для сайта и браузера. Если открыл ссылку в мессенджере, перейди в Chrome или Safari.'
 },8000)
 try{
  let media
  try{
   media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'},width:{ideal:960},height:{ideal:720},resizeMode:{ideal:'none'},frameRate:{ideal:24,max:30}},audio:false})
  }catch(e){
   if(id!==generation||!['OverconstrainedError','TypeError'].includes(e.name))throw e
   media=await navigator.mediaDevices.getUserMedia({video:true,audio:false})
  }
  if(id!==generation){media.getTracks().forEach(x=>x.stop());return}
  if(document.hidden){media.getTracks().forEach(x=>x.stop());stop();return}
  stream=media
  step='video'
  stream.getVideoTracks()[0].onended=()=>{if(id===generation)fail('Камера отключена. Подключи её и попробуй снова.')}
  video.muted=true
  video.playsInline=true
  video.hidden=false
  stage.hidden=true
  video.srcObject=media
  $('#badge').textContent='Запуск камеры…'
  await video.play()
  if(id!==generation)return
  waiting=false
  $('article').classList.add('live')
  $('#badge').textContent='Камера включена'
  if(mobile&&!suspended){
   off.hidden=false
   go.textContent='Начать подход'
   tip.textContent=setup[mode]
   return
  }
  begin(id)
 }catch(err){
  if(id!==generation)return
  if(automatic&&(err.name==='NotAllowedError'||step==='video')){
   stop()
   tip.textContent='Нажми «Включить камеру» и разреши доступ в браузере.'
   return
  }
  fail(step==='video'?'Браузер не смог показать видео. Открой сайт в отдельной вкладке и попробуй снова.':describe(err))
 }finally{clearTimeout(hint)}
}
async function begin(id){
 waiting=true
 off.hidden=true
 go.textContent='Отменить'
 try{
  tip.textContent='Загружаем тренера…'
  if(!model){
   loading ||= load().finally(()=>{loading=null})
   model=await loading
  }
  if(id!==generation)return
  waiting=false
  active=true
  lastTime=-1
  lastFrame=-Infinity
  if(suspended){
   start=performance.now()-suspended.elapsed
   suspended=null
   coach=new Coach(mode)
   issue=''
   hold=0
  }else reset()
  keepAwake(id)
  say(setup[mode],true)
  go.textContent='Завершить подход'
  clock=setInterval(()=>{let n=Math.floor((performance.now()-start)/1000);$('time').textContent=[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')},250)
  frame=requestAnimationFrame(loop)
 }catch(err){
  if(id!==generation)return
  fail('Камера работает, но тренер не загрузился. Проверь интернет и поддержку WebGL в браузере.')
  console.error(err)
 }
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(active||stream))pause()
})
// Use the decoded frame dimensions, independent of the screen aspect ratio.
let settleUntil=0
function reframe(){
 if(!stream)return
 settleUntil=performance.now()+240
 ctx.clearRect(0,0,canvas.width,canvas.height)
 if(active){
  coach=new Coach(mode)
  flashUntil=hold=0
  issue=''
  $('#metric').textContent=''
  $('#badge').textContent='Поиск позиции'
 }
 if(video.paused&&!document.hidden)video.play().catch(()=>{if(stream&&video.paused)pause()})
}
video.addEventListener('resize',reframe)
const orientation=matchMedia('(orientation: landscape)')
if(orientation.addEventListener)orientation.addEventListener('change',reframe)
else orientation.addListener(reframe)
function loop(t){
 if(!active)return
 try{
 if(t>=settleUntil&&video.videoWidth&&video.videoHeight&&video.currentTime!==lastTime&&video.readyState>=2&&t-lastFrame>=50){
 lastTime=video.currentTime
 lastFrame=t
 if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){
  canvas.width=video.videoWidth
  canvas.height=video.videoHeight
  coach=new Coach(mode)
 }else ctx.clearRect(0,0,canvas.width,canvas.height)
 const p=model.detectForVideo(video,performance.now()).landmarks[0]?.map(v=>({...v,x:v.x*canvas.width,y:v.y*canvas.height}))
 const r=coach.assess(p,t)
 $('#badge').textContent=r.metric?'В кадре':'Поиск позиции';$('#metric').textContent=r.metric||''
 if(p){
 ctx.strokeStyle=ctx.fillStyle=poseColor(r,t);ctx.lineWidth=Math.max(canvas.width,canvas.height)/370
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]]){
 if(Math.min(p[a].visibility,p[b].visibility)<(mode===1 ? .42 : mode===3 ? .45 : .58))continue
 ctx.beginPath();ctx.moveTo(p[a].x,p[a].y);ctx.lineTo(p[b].x,p[b].y);ctx.stroke()
 for(let j of [a,b]){ctx.beginPath();ctx.arc(p[j].x,p[j].y,ctx.lineWidth*1.9,0,7);ctx.fill()}
 }}
 if(issue!==r.issue){issue=r.issue;since=t}
 if(r.rep){showRep();hold=t+2300;if(needsCorrection(r.cue))say(r.cue,true);else tip.textContent=r.cue}
 else if(issue&&t-since>700&&t>hold){say(issue);since=t+3900}
 else if(!issue&&t>hold)tip.textContent=['Приседай в удобном темпе.','Держи корпус ровно.','Подтягивайся плавно.','Поднимай корпус плавно.'][mode]
 }}
 catch(err){model?.close?.();model=null;stop();tip.textContent='Распознавание прервалось. Начни заново.';console.error(err);return}
 frame=requestAnimationFrame(loop)
}
reset();stop()
window.addEventListener('pagehide',pause)

if(mobile&&!needsTLS){
 if(!document.hidden)openCamera(true)
 else document.addEventListener('visibilitychange',function firstView(){
  if(document.hidden)return
  document.removeEventListener('visibilitychange',firstView)
  if(generation===1)openCamera(true)
 })
}
