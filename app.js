import {Coach as OriginalCoach} from './coach.mjs?v=17'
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
const setup=['Встань боком к камере. В кадре должны быть видны плечи, таз и стопы.','Поставь камеру сбоку. Покажи всё тело от плеч до стоп. Обопрись на носки.','Сначала постой на полу с опущенными руками. В кадре должны быть видны кисти, лицо, таз и стопы.']
const guide=['Отведи таз назад, держи пятки на полу. Ориентир — бедро примерно параллельно полу. Для подсказок выбран допуск ±12° к горизонтали. На экране показан угол колена.','Держи корпус ровно. Сгибай локти, затем выпрями руки. Счётчик отслеживает сгибание локтя. Держи ноги прямыми, колени и стопы должны быть в кадре. Опора на колено или касание пола грудью завершает подход.','Из виса подтянись без раскачки, подними подбородок над перекладиной и плавно вернись в вис. Тренер сравнивает высоту рта и кистей. Саму перекладину он не распознаёт.']
const sources=['https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/','https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/','https://www.marines.mil/Portals/1/Publications/FM%2021-20%20W%20CH%201.pdf#page=116']
setup.push('Ляг на спину боком к камере, согни колени. Покажи плечо, таз и колено.')
guide[2]+=' Перед висом постой на полу с опущенными руками. Держи стопы в кадре до приземления.'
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
  if(active&&total)finishSet()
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
$('#help').onclick=()=>{$('#name').textContent=tabs[mode].textContent;$('#details').textContent=guide[mode]+[' Отдых дольше 15 секунд завершает подход.',' При вставании или касании грудью пола подход завершается. В рейтинг идут полные отжимания.',' При касании пола стопами подход завершается.',' Отдых дольше 15 секунд завершает подход.'][mode]+' Счётчик учитывает и неполные движения с возвратом в исходную позицию.';$('#source').href=sources[mode];$('dialog').showModal()}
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

const discipline=()=>mode===3?3+absType:mode
let floorY=null,hangY=null,landingAt=null,groundAt=null
function landed(p,t,r){
 // Estimate the floor from standing before the hang, using the lowest visible foot.
 const sides=[0,1].filter(i=>p?.[11+i]?.visibility>.48&&p[23+i]?.visibility>.48)
 const visible=ids=>ids.map(j=>p?.[j]).filter(q=>q?.visibility>.45&&q.y<=canvas.height&&q.y>0)
 const feet=visible([31,32,29,30])
 const ankles=visible([27,28])
 if(!sides.length||(!feet.length&&!ankles.length)){
  landingAt=groundAt=null
  return false
 }
 const i=sides[0],s=p[11+i],h=p[23+i]
 const size=Math.hypot(s.x-h.x,s.y-h.y)
 if(size<15||h.y-s.y<size*.55){landingAt=groundAt=null;return false}
 const foot=Math.max(...feet.map(q=>q.y),...ankles.map(q=>q.y+.12*size))
 const hands=sides.filter(j=>p[15+j]?.visibility>.5)
 const raised=hands.some(j=>p[15+j].y<p[11+j].y-.5*size)
 const released=hands.length&&hands.every(j=>p[15+j].y>p[11+j].y-.08*size)
 if(!hanging){
  if(!raised&&released&&foot-h.y>1.05*size){
   groundAt??=t
   if(t-groundAt>=160)floorY=floorY==null?foot:.8*floorY+.2*foot
  }else groundAt=null
  if(raised&&r.metric&&coach.phase&& (floorY==null||foot<floorY-.09*size)){
   hanging=true;hangY=foot
  }
  return false
 }
 if(raised&&coach.last>=155&&floorY==null)hangY=Math.max(hangY,foot)
 const contact=floorY!=null?foot>=floorY-.055*size:
  released&&foot-h.y>1.05*size&&foot>=hangY-.06*size
 if(!contact){landingAt=null;return false}
 landingAt??=t
 return t-landingAt>=180
}
let kneeAt=null,wristRef=null
function kneeDown(p,t){
 if(!p||!wristRef||t-wristRef.t>550)return false
 return [0,1].some(i=>{
  const [s,h,k,a]=[11,23,25,27].map(j=>p[j+i])
  if(Math.min(...[s,h,k,a].map(v=>v?.visibility||0))<.5)return false
  const size=Math.hypot(s.x-h.x,s.y-h.y)
  if(size<12)return false
  let floor=wristRef.y
  const foot=p[32-i]
  if(foot?.visibility>=.55&&Math.abs(foot.x-wristRef.x)>1.3*size){
   const slope=(foot.y-floor)/(foot.x-wristRef.x)
   if(Math.abs(slope)<.22)floor+=slope*(k.x-wristRef.x)
  }
  const gap=(floor-k.y)/size
  if(gap<-.2||gap>.18)return false
  const span=Math.hypot(a.x-h.x,a.y-h.y)
  const drop=((k.y-h.y)*(a.x-h.x)-(k.x-h.x)*(a.y-h.y))*Math.sign(a.x-h.x)
  return k.y>a.y+.07*size||drop>.085*span*span
 })
}
// Estimate chest clearance in torso lengths. Elbows may disappear at the bottom.
function chestLow(p,t){
 if(!p)return false
 const sides=coach.side===1?[1,0]:[0,1]
 const point=(j,min=.45)=>sides.map(i=>p[j+i]).find(q=>q?.visibility>=min)
 const s=point(11),h=point(23)
 if(!s||!h)return false
 const size=Math.hypot(s.x-h.x,s.y-h.y)
 if(size<12||Math.abs(s.y-h.y)>.58*size)return false
 const hand=point(15)
 if(hand&&Math.abs(hand.x-s.x)<1.15*size&&hand.y>s.y-.1*size)
  wristRef={...hand,t}
 if(!wristRef||t-wristRef.t>550||Math.abs(wristRef.x-s.x)>1.2*size)return false
 const x=s.x+.2*(h.x-s.x),y=s.y+.2*(h.y-s.y)
 const toe=point(31,.55)
 let floor=wristRef.y
 if(toe&&Math.abs(toe.x-wristRef.x)>1.3*size){
  const slope=(toe.y-floor)/(toe.x-wristRef.x)
  if(Math.abs(slope)<.25)floor+=slope*(x-wristRef.x)
 }
 const gap=(floor-y)/size
 return gap>=-.18&&gap<=.29
}
let standingAt=null,startedPush=false
let restAt=0,anchor=null,hanging=false,sinceEnd=null,lastPose=0
function restartRules(){
 kneeAt=wristRef=null;standingAt=anchor=sinceEnd=null;hanging=false;lastPose=0;floorY=hangY=landingAt=groundAt=null
}
function timedOut(t){
 if(active&&restAt!=null&&t-restAt>15000&&(mode===0||mode===3)){
  finishSet('Отдых больше 15 секунд. ')
  return true
 }
 return false
}
function endRule(p,t,r){
 if(mode===0||mode===3){
  if(timedOut(t))return true
  const angle=mode===0?coach.last:Number(r.metric?.match(/\d+/)?.[0])
  if(r.metric&&Number.isFinite(angle)&&(total||r.rep||coach.phase===2||coach.frames>0)){
   if(anchor==null||r.rep||Math.abs(angle-anchor)>=(mode===0?12:9)){
    anchor=angle;restAt=t
   }
  }
  return false
 }
 if(t-lastPose>300)kneeAt=landingAt=groundAt=standingAt=sinceEnd=null
 if(mode===1){
  if(coach.phase&&r.metric)startedPush=true
  // A wrist can leave the frame when the athlete stands up.
  const upright=startedPush&&p&&[0,1].some(i=>{
   const s=p[11+i],h=p[23+i]
   if(!s||!h||Math.min(s.visibility,h.visibility)<.6)return false
   const dy=h.y-s.y
   return dy>18&&Math.abs(h.x-s.x)<.58*dy
  })
  if(upright){
   standingAt??=t
   sinceEnd=null
   lastPose=t
   if(t-standingAt>=250){finishSet('Ты встал. ');return true}
  }else standingAt=null
 }
 lastPose=t
 const hit=mode===1&&startedPush&&chestLow(p,t)
 if(mode===1&&startedPush&&kneeDown(p,t)){
  kneeAt??=t
  if(t-kneeAt>=160){finishSet('Опора на колено. ');return true}
  r.rep=false
  coach.reset()
 }else kneeAt=null
 if(mode===2){
  if(!landed(p,t,r))return false
  finishSet('Стопы на полу. ')
  return true
 }
 if(!hit){sinceEnd=null;return false}
 sinceEnd??=t
 if(t-sinceEnd<60)return false
 finishSet('Похоже, грудь коснулась пола. ')
 return true
}
// Минспорт № 117, раздел I. Возраст от, отжимания, высокая перекладина, пресс.
// В каждом массиве бронза, серебро и золото сначала для М, затем для Ж.
const standards=[
[6,null,null,[11,12,15,10,11,14]],
[8,[5,11,18,4,7,12],[2,4,5,null,null,null],[20,25,37,17,22,32]],
[10,[10,13,22,5,7,13],[2,4,6,null,null,null],[26,33,43,23,28,37]],
[12,[12,18,29,6,9,15],[3,5,8,null,null,null],[31,37,47,27,31,41]],
[14,[19,25,37,7,11,16],[5,9,13,null,null,null],[34,40,50,31,35,44]],
[16,[25,32,43,8,12,17],[8,12,15,null,null,null],[35,41,51,32,37,45]],
[18,[25,32,43,8,12,17],[8,12,15,null,null,null],[34,41,51,31,37,45]],
[20,[27,33,45,9,13,18],[9,13,16,null,null,null],[32,38,50,31,36,45]],
[25,[21,25,40,8,12,17],[6,10,14,null,null,null],[29,36,47,23,30,38]],
[30,[15,19,33,5,8,14],[4,8,13,null,null,null],[25,32,42,18,23,34]],
[35,[12,18,30,4,7,12],[4,7,11,null,null,null],[23,30,40,15,21,30]],
[40,[12,18,29,2,6,11],[3,7,10,null,null,null],[21,28,36,13,17,26]],
[45,[10,16,27,2,6,10],[2,6,9,null,null,null],[17,25,32,9,13,22]],
[50,[8,12,25,2,6,9],[2,5,8,null,null,null],[13,20,28,7,12,19]],
[55,[6,11,19,2,5,8],[2,4,7,null,null,null],[10,16,25,6,10,16]],
[60,null,null,[8,13,22,4,8,14]],
[65,null,null,[5,9,16,3,5,11]],
[70,null,null,[3,7,15,1,5,9]]
]
const gtoAge=$('#gtoAge'),gtoSex=$('#gtoSex'),gtoDialog=$('#gtoDialog')
if(gtoDialog){
standards.forEach(([min],i)=>{
 const range=standards[i+1]?min+'–'+(standards[i+1][0]-1):min+'+'
 gtoAge.add(new Option(range,String(i)))
})
$('#gto').onclick=()=>{gtoDialog.showModal();renderGto()}
}
let gtoCount=0,first30=0
function recordGto(t){
 if(mode===1&&coach.min<=108||mode===2&&coach.high)gtoCount++
 if(mode===3&&absType===1){
  const elapsed=t-start
  if(elapsed<=30000)first30++
  if(elapsed<=60000)gtoCount++
 }
 renderGto()
}
function renderGto(){
 if(!gtoDialog)return
 const row=standards[gtoAge.value],sex=gtoSex.value
 const table=$('#gtoTable'),button=$('#gto')
 button.textContent='ГТО'
 table.hidden=!row||!sex
 if(table.hidden){
  $('#gtoInfo').textContent='Выбери возраст и пол, чтобы увидеть нормативы.'
  $('#gtoNote').textContent=''
  return
 }
 const seconds=row[0]===6?30:60
 const count=mode===3&&seconds===30?first30:gtoCount
 const limits=i=>row[i]?.slice(3*sex,3*sex+3)
 const current=mode!==0&&(mode!==3||absType===1)&&limits(mode)?.[0]!=null
 if(current){
  const next=limits(mode).find(n=>n>count)
  button.textContent=next?'ГТО · ещё '+(next-count):'ГТО · золото'
 }
 if(!gtoDialog.open)return
 const labels=['','Отжимания','Подтягивания','Пресс · '+seconds+' с']
 $('#gtoInfo').textContent=current?labels[mode]+' · зачтено за подход: '+count:
  !mode?'Для приседаний отдельного норматива нет.':mode===3?'Для сравнения выбери «До коленей» вместо скручиваний.':
  'Для этой группы нет норматива на '+(mode===1?'отжимания от пола.':'подтягивания на высокой перекладине.')
 const body=table.tBodies[0]
 body.replaceChildren()
 for(const i of [1,2,3]){
  const values=limits(i)
  if(!values?.[0])continue
  const tr=body.insertRow(),th=document.createElement('th')
  th.scope='row';th.textContent=labels[i];tr.append(th)
  if(current&&i===mode)tr.className='current'
  for(const n of values){
   const cell=tr.insertCell()
   cell.textContent=n
   if(current&&i===mode){
    const status=document.createElement('span')
    status.textContent=count>=n?'✓':'ещё '+(n-count)
    cell.append(status)
   }
  }
 }
 $('#gtoNote').textContent='В таблице указано количество повторений. '+(current&&mode===3?'Учитываются первые '+seconds+' секунд подхода.':current&&mode===1?'Учитываются только полные отжимания.':current&&mode===2?'Учитываются подъёмы до перекладины.':'')
}
let ranked=0,rankOwner=null
function reset(){
 gtoCount=first30=0;renderGto()
 restAt=null;startedPush=false;ranked=0;rankOwner=active?friends.owner():null
 flashUntil=0; pulse?.cancel()
 total=0;restoreTarget();restartRules();coach=new Coach(mode);counter.textContent=0;$('time').textContent='00:00';$('#metric').textContent='';tip.textContent=setup[mode];start=performance.now();issue='';hold=0
}
tabs.forEach((b,i)=>b.onclick=()=>{if(mode===i||waiting)return;if(active&&total)finishSet();suspended=null;mode=i;tabs.forEach(x=>x.classList.toggle('on',x===b));reset();if(!active&&!stream)idle();if(active)say(setup[mode],true)})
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
function finishSet(reason=''){
 if(!active)return
 const submit=rankOwner&&rankOwner===friends.owner()
 stop()
 const report=reason+'Подход завершён. Повторений: '+total+'.'+(submit?' Для рейтинга: '+ranked+'.':'')
 if(reason)say(report,true)
 else tip.textContent=report
 if(submit&&ranked)friends.finish(rankOwner,ranked,discipline())
}
async function openCamera(automatic){
 if(needsTLS){location.assign(location.href.replace(/^http:/,'https:'));return}
 if(active){finishSet();return}
 if(waiting){stop();tip.textContent=setup[mode];return}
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
   restartRules();coach=new Coach(mode)
   issue=''
   hold=0
  }else reset()
  keepAwake(id)
  say(setup[mode],true)
  go.textContent='Завершить подход'
  clock=setInterval(()=>{if(timedOut(performance.now()))return;let n=Math.floor((performance.now()-start)/1000);$('time').textContent=[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')},250)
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
  restartRules();coach=new Coach(mode)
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
  restartRules();coach=new Coach(mode)
 }else ctx.clearRect(0,0,canvas.width,canvas.height)
 const p=model.detectForVideo(video,performance.now()).landmarks[0]?.map(v=>({...v,x:v.x*canvas.width,y:v.y*canvas.height}))
 if(mode===1&&p)for(const j of [25,26,27,28]){
  const v=p[j]
  if(v&&(v.x<0||v.x>canvas.width||v.y<0||v.y>canvas.height))v.visibility=0
 }
 const r=coach.assess(p,t)
 if(endRule(p,t,r))return
 $('#badge').textContent=r.metric?'В кадре':'Поиск позиции';$('#metric').textContent=r.metric||''
 if(p){
 ctx.strokeStyle=ctx.fillStyle=poseColor(r,t);ctx.lineWidth=Math.max(canvas.width,canvas.height)/370
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]]){
 if(Math.min(p[a].visibility,p[b].visibility)<(mode===1 ? .42 : mode===3 ? .45 : .58))continue
 ctx.beginPath();ctx.moveTo(p[a].x,p[a].y);ctx.lineTo(p[b].x,p[b].y);ctx.stroke()
 for(let j of [a,b]){ctx.beginPath();ctx.arc(p[j].x,p[j].y,ctx.lineWidth*1.9,0,7);ctx.fill()}
 }}
 if(issue!==r.issue){issue=r.issue;since=t}
 if(r.blocked){tip.textContent=r.issue;hold=0}
 if(r.rep){recordGto(t);if(mode!==1||coach.min<=108)ranked++;showRep();hold=t+2300;if(needsCorrection(r.cue))say(r.cue,true);else tip.textContent=r.cue}
 else if(issue&&t-since>700&&t>hold){say(issue);since=t+3900}
 else if(!issue&&t>hold)tip.textContent=['Приседай в удобном темпе.','Держи корпус ровно.','Подтягивайся плавно.','Поднимай корпус плавно.'][mode]
 }}
 catch(err){model?.close?.();model=null;stop();tip.textContent='Распознавание прервалось. Начни заново.';console.error(err);return}
 frame=requestAnimationFrame(loop)
}
const friends=initFriends()
reset();stop()
window.addEventListener('pagehide',pause)

if(mobile&&!needsTLS&&!$('#friends')?.open){
 if(!document.hidden)openCamera(true)
 else document.addEventListener('visibilitychange',function firstView(){
  if(document.hidden)return
  document.removeEventListener('visibilitychange',firstView)
  if(generation===1)openCamera(true)
 })
}

function initFriends(){
 if(!$('#pass'))return {owner:()=>null,finish:()=>{}}
 const empty={owner:null,queue:[]}
 const dialog=$('#friends'),msg=$('#frMsg'),slot='rm.friends.1'
 const read=()=>{try{return JSON.parse(localStorage.getItem(slot))||empty}catch{return empty}}
 const write=value=>localStorage.setItem(slot,JSON.stringify(value))
 function invitation(){
  const h=new URLSearchParams(location.hash.slice(1))
  return h.get('add')||(h.get('friend')?'https://reps-more.ru/#friend='+h.get('friend'):'')
 }
 let invite=invitation()
 let display=null,loading=false,sending=false,timer
 const notify=t=>{msg.textContent=t;dialog.scrollTop=0}
 const keygen=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
 async function api(action,key,props={}){
  const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000)
  try{
   const r=await fetch('https://reps-more-friends.dimicecool.chatgpt.site/friends',{method:'POST',referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',body:JSON.stringify({key,action,...props}),signal:ctrl.signal})
   const data=await r.json()
   if(!r.ok||data.error)throw Object.assign(new Error(data.error||'Ошибка сервера'),{known:true,status:r.status})
   return data
  }catch(e){if(e.known)throw e;throw new Error('Нет связи с рейтингом. Проверь интернет и попробуй снова.')}
  finally{clearTimeout(timeout)}
 }
 // The cached selection and pending change belong to the current session.
 let syncing=false,retryGto,revision=0
 function statusGto(text){
  if($('#gtoSync'))$('#gtoSync').textContent=text
 }
 function showSettings(){
  if(!gtoDialog)return
  const {owner,gto}=read()
  for(const field of [gtoAge,gtoSex]){
   field.value=owner?gto?.[field.id]||'':''
   if(!owner)try{field.value=localStorage.getItem('rm.'+field.id)||''}catch{}
  }
  statusGto(!owner?'Выбор сохранится на этом устройстве':gto?.pending?'Сохраняем…':gto?'Настройки видны только тебе':'Загружаем настройки…')
  renderGto()
 }
 function rememberGto(){
  const state=read()
  if(!state.owner){
   try{for(const field of [gtoAge,gtoSex])localStorage.setItem('rm.'+field.id,field.value)}catch{statusGto('Выбор действует до закрытия страницы')}
  }else{
   revision++
   state.gto={gtoAge:gtoAge.value,gtoSex:gtoSex.value,pending:crypto.randomUUID()}
   try{write(state);statusGto('Сохраняем…');syncSettings()}
   catch{statusGto('Не удалось сохранить выбор')}
  }
  renderGto()
 }
 async function syncSettings(){
  if(syncing||!gtoDialog)return
  const {owner,gto}=read()
  if(!owner)return
  clearTimeout(retryGto)
  syncing=true
  const rev=revision
  try{
   if(gto?.pending){
    await api('setGto',owner.key,{gtoAge:gto.gtoAge,gtoSex:gto.gtoSex})
    const now=read()
    if(now.owner?.key!==owner.key||now.gto?.pending!==gto.pending)return
    delete now.gto.pending
    write(now)
    statusGto('Сохранено в профиле')
   }else{
    const {me}=await api('getGto',owner.key)
    const now=read()
    if(rev!==revision||now.owner?.key!==owner.key||now.gto?.pending||me.id!==owner.id)return
    now.gto={gtoAge:me.gtoAge||'',gtoSex:me.gtoSex||''}
    write(now);showSettings()
   }
  }catch(e){
   if(read().owner?.key!==owner.key)return
   if(e.status===401){statusGto('Для синхронизации войди в профиль снова');return}
   statusGto('Нет связи с профилем. Повторим синхронизацию автоматически.')
   retryGto=setTimeout(syncSettings,30000)
  }finally{
   syncing=false
   if(revision!==rev&&read().owner)syncSettings()
  }
 }
 if(gtoDialog){
  gtoAge.onchange=gtoSex.onchange=rememberGto
  showSettings();syncSettings()
  window.addEventListener('online',syncSettings)
  window.addEventListener('storage',e=>{if(e.key===slot||e.key===null)showSettings()})
 }
 const el=(parent,tag,text,cls='')=>{
  const x=document.createElement(tag);x.textContent=text;x.className=cls;parent.append(x);return x
 }
 const btn=(row,t,fn)=>{const b=el(row,'button',t);b.type='button';b.onclick=fn}
 function draw(data){
  const owner=read().owner
  $('#frGuest').hidden=!!owner
  $('#frMember').hidden=!owner
  if(!owner)return
  $('#mycode').textContent=''
  const board=$('#board'),pending=$('#pending'),manage=$('#manage')
  board.replaceChildren();pending.replaceChildren();manage.replaceChildren()
  if(!data||data.me.id!==owner.id)return
  $('#mycode').textContent='Мой ник · '+data.me.nick
  $('#upgrade').hidden=!!data.me.ready
  if(!data.me.ready)$('#oldNick').value=data.me.nick
  $('#signout').disabled=!data.me.ready
  let rank=0,prev=-1,index=0
  const selected=Number($('#exerciseRank')?.value??1)
  const score=p=>p.records?.[selected]??(selected===1?p.total:0)??0
  for(const person of [...data.people].sort((a,b)=>score(b)-score(a))){
   const {id,nick,kind}=person
   const total=score(person)
   if(kind==='me'||kind==='friend'){
    index++;if(prev!==total)rank=index
    prev=total
    const row=el(board,'div','','entry'+(kind==='me'?' mine':''))
    el(row,'small',String(rank));el(row,'span',nick+(kind==='me'?' (ты)':''));el(row,'b',String(total))
    if(kind==='me')continue
   }
   const row=el(kind==='friend'?manage:pending,'div','','entry')
   el(row,'span',nick+(kind==='out'?' · заявка отправлена':kind==='in'?' · хочет добавить тебя':''))
   if(kind==='in')btn(row,'Принять',()=>run('accept',{code:id}))
   btn(row,kind==='out'?'Отменить':kind==='in'?'Отклонить':'Удалить',()=>{
    if(kind!=='friend'||confirm('Удалить из друзей: '+nick+'?'))run('remove',{code:id})
   })
  }
  if(index===1)el(board,'p','Пригласи друзей по ссылке или введи ник.')
 }
 function logout(){
  localStorage.removeItem(slot);revision++;showSettings();display=null;draw(null);notify('');$('#profileOpts').open=false
  $('#pass').value=$('#oldPass').value='';$('#nick').value='';$('#loginKey').value='';$('#friendCode').value=''
 }
 async function run(action,props={},key=read().owner?.key){
  if(loading||!key)return
  const initial=read().owner?.key
  loading=true
  $('#authGo').disabled=true
  notify('Загрузка…')
  try{
   if(props.password!==undefined){
    const norm=props.nick.normalize('NFKC').trim().replace(/ +/g,' ').toLowerCase()
    const bytes=new TextEncoder()
    const raw=await crypto.subtle.importKey('raw',bytes.encode(props.password),'PBKDF2',false,['deriveBits'])
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes.encode('reps-more.ru/v1/'+norm),iterations:600000},raw,256)
    props={nick:props.nick,proof:Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('')}
   }
   const data=await api(action,key,props)
   if(initial!==read().owner?.key)return
   if(data.logout){logout();return}
   if(data.deleted){logout();notify('Профиль удалён');return}
   if(!initial){
    revision++
    write({owner:{id:data.me.id,key},queue:[],gto:{gtoAge:data.me.gtoAge||'',gtoSex:data.me.gtoSex||''}})
    if(action==='signup'&&gtoDialog&&(gtoAge.value||gtoSex.value))rememberGto()
    else showSettings()
   }
   if(action==='request'){
    invite='';$('#friendCode').value=''
    if(location.hash.startsWith('#friend=')||location.hash.startsWith('#add='))history.replaceState(null,'',location.pathname+location.search)
   }
   display=data;draw(data)
   $('#loginKey').value=''
   fillInvite()
   $('#pass').value=$('#oldPass').value=''
   $('#legacy').open=false
   notify(data.notice||(invite?'Нажми «Добавить», чтобы отправить заявку.':action==='claim'?'Пароль сохранён':read().queue.length?'Есть подходы, ожидающие отправки.':''))
  }catch(e){
   if(e.status===401&&initial===read().owner?.key&&initial)logout()
   notify(e.message)
  }finally{loading=false;$('#authGo').disabled=false}
 }
 async function flush(){
  if(sending)return
  sending=true
  try{
   while(read().owner&&read().queue.length){
    const {owner,queue}=read(),item=queue[0]
    await api('score',owner.key,item)
    const now=read()
    if(now.owner?.id!==owner.id)break
    write({...now,queue:now.queue.filter(x=>x.batch!==item.batch)})
   }
   if(dialog.open&&!loading)run('state')
  }catch(e){
   if(e.status===401){if(dialog.open)run('state');return}
   if(dialog.open)notify('Подход сохранён на устройстве. Повторим отправку позже.')
   clearTimeout(timer);timer=setTimeout(flush,45000)
  }finally{sending=false}
 }
 function finish(id,reps,exercise){
  try{
   const state=read()
   if(state.owner?.id!==id)return
   state.queue.push({batch:crypto.randomUUID(),reps,exercise})
   write(state);flush()
  }catch{tip.textContent+=' Не удалось сохранить результат в рейтинге.'}
 }
 const picker=$('#exerciseRank')
 if(picker)picker.onchange=()=>draw(display)
 function open(){
  if(!dialog.open){
   if(picker)picker.value=String(discipline())
   dialog.showModal()
  }
  draw(display);notify('')
  fillInvite()
  if(read().owner){if(read().queue.length)flush();else run('state')}
  else if(invite)notify('Тебя пригласили в друзья. Создай профиль или войди по паролю.')
 }
 $('#ranking').onclick=open
 $('#frClose').onclick=()=>dialog.close()
 $('#refresh').onclick=()=>read().queue.length?flush():run('state')
 let signingIn=false
 function tab(login){
  signingIn=login
  $('#newTab').setAttribute('aria-pressed',String(!login))
  $('#oldTab').setAttribute('aria-pressed',String(login))
  $('#pass').autocomplete=login?'current-password':'new-password'
  $('#authGo').textContent=login?'Войти':'Создать профиль'
  notify('')
 }
 $('#newTab').onclick=()=>tab(false)
 $('#oldTab').onclick=()=>tab(true)
 $('#signup').onsubmit=e=>{
  e.preventDefault()
  if(loading||read().owner)return
  try{write(empty)}catch{notify('Разреши хранение данных сайта для входа.');return}
  run(signingIn?'login':'signup',{nick:$('#nick').value.trim(),password:$('#pass').value},keygen())
 }
 $('#upgrade').onsubmit=e=>{e.preventDefault();run('claim',{nick:$('#oldNick').value.trim(),password:$('#oldPass').value})}
 $('#signin').onsubmit=e=>{e.preventDefault();run('state',{},$('#loginKey').value.trim())}
 function fillInvite(){
  if(invite)$('#friendCode').value=invite
 }
 $('#addFriend').onsubmit=e=>{
  e.preventDefault()
  const name=$('#friendCode').value.trim()
  if(!name)return
  if(name.includes('#friend='))run('request',{code:name.split('#friend=').pop().toUpperCase()})
  else run('request',{friend:name.includes('#add=')?new URLSearchParams(name.split('#').pop()).get('add'):name})
 }
 $('#copyInvite').onclick=async()=>{
  if(!display)return
  const url='https://reps-more.ru/#add='+encodeURIComponent(display.me.nick)
  try{await navigator.clipboard.writeText(url);notify('Ссылка скопирована')}
  catch{prompt('Скопируй ссылку',url)}
 }
 $('#signout').onclick=()=>{
  if(read().gto?.pending){syncSettings();notify('Дождись сохранения настроек ГТО.');return}
  if(read().queue.length){notify('Сначала отправь сохранённые подходы кнопкой «Обновить».');return}
  if(confirm('Выйти из профиля на этом устройстве?'))run('logout')
 }
 $('#erase').onclick=()=>{if(confirm('Удалить профиль, список друзей и результаты навсегда?'))run('delete')}
 window.addEventListener('online',()=>{if(read().queue.length)flush()})
 window.addEventListener('storage',e=>{if(e.key===slot&&dialog.open)open()})
 window.addEventListener('hashchange',()=>{invite=invitation();if(invite)open()})
 if(invite)open()
 if(read().queue.length)flush()
 return {owner:()=>read().owner?.id,finish}
}
