import {Coach} from './coach.mjs'
const $=q=>document.querySelector(q),tabs=[...document.querySelectorAll('nav button')],video=$('video'),canvas=$('canvas'),ctx=canvas.getContext('2d'),tip=$('#tip'),go=$('#go')
let mode=0,coach,stream,model,sound=true,active=false,total=0,start,lastTime=-1,frame,clock,spoken=0,issue='',since=0,hold=0
const setup=['Встань боком к камере. В кадре должны быть видны плечи, таз и стопы.','Поставь камеру сбоку, ближе к полу. Проверь, что видны кисти и стопы.','Поставь камеру немного сбоку. В кадре должны быть видны лицо, кисти и таз.']
const guide=['Отведи таз назад, держи пятки на полу. Ориентир — бедро примерно параллельно полу. Для подсказок выбран допуск ±12° к горизонтали. На экране показан угол колена.','Держи корпус ровно. Сгибай локти, затем выпрями руки. Тренер оценивает положение таза относительно плеч и лодыжек и сгибание локтя.','Из виса подтянись без раскачки, подними подбородок над перекладиной и плавно вернись в вис. Тренер сравнивает высоту рта и кистей. Саму перекладину он не распознаёт.']
const sources=['https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/','https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/','https://www.marines.mil/Portals/1/Publications/FM%2021-20%20W%20CH%201.pdf#page=116']
$('#help').onclick=()=>{$('#name').textContent=tabs[mode].textContent;$('#details').textContent=guide[mode]+' Счётчик учитывает и неполные движения с возвратом в исходную позицию.';$('#source').href=sources[mode];$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
function say(msg,force=false){
 tip.textContent=msg
 if(!sound||!window.speechSynthesis||(!force&&performance.now()-spoken<3500))return
 spoken=performance.now();speechSynthesis.cancel()
 const u=new SpeechSynthesisUtterance(msg);u.lang='ru-RU';speechSynthesis.speak(u)
}
$('#sound').onclick=()=>{sound=!sound;$('#sound').setAttribute('aria-pressed',sound);$('#waves').setAttribute('d',sound?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6');if(sound)say(tip.textContent,true);else window.speechSynthesis?.cancel()}
function reset(){
 total=0;coach=new Coach(mode);$('output').textContent=0;$('time').textContent='00:00';$('#metric').textContent='';tip.textContent=setup[mode];start=performance.now();issue='';hold=0
}
tabs.forEach((b,i)=>b.onclick=()=>{if(mode===i)return;mode=i;tabs.forEach(x=>x.classList.toggle('on',x===b));reset();if(active)say(setup[mode],true)})
function stop(){
 active=false;cancelAnimationFrame(frame);clearInterval(clock);stream?.getTracks().forEach(x=>x.stop());stream=null;video.srcObject=null;video.hidden=true;$('#stage').hidden=false;ctx.clearRect(0,0,canvas.width,canvas.height);$('#badge').textContent='Камера выключена';$('article').classList.remove('live');$('#metric').textContent='';window.speechSynthesis?.cancel()
 go.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/></svg>Начать тренировку'
}
reset();stop()
async function load(){
 const {FilesetResolver,PoseLandmarker}=await import('./vision_bundle.mjs')
 return PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(location.origin),{baseOptions:{modelAssetPath:'/pose.task'},runningMode:'VIDEO',numPoses:1})
}
go.onclick=async()=>{
 if(active){stop();tip.textContent='Подход завершён. Повторений — '+total+'.';return}
 go.disabled=true;go.textContent='Запуск камеры…'
 try{
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960}},audio:false})
 video.srcObject=stream;await video.play();video.hidden=false;$('#stage').hidden=true;go.textContent='Загрузка тренера…'
 model ||= await load()
 active=true;lastTime=-1;reset();say(setup[mode],true);go.textContent='Завершить подход';$('article').classList.add('live')
 clock=setInterval(()=>{let n=Math.floor((performance.now()-start)/1000);$('time').textContent=[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')},250)
 stream.getVideoTracks()[0].onended=()=>{stop();tip.textContent='Камера отключена.'};frame=requestAnimationFrame(loop)
 }catch(err){const camera=!stream;stop();tip.textContent=camera?'Камера недоступна. Открой ссылку в браузере, разреши доступ к камере и попробуй снова.':'Не удалось запустить тренера. Обнови страницу и попробуй снова.';console.error(err)}
 finally{go.disabled=false}
}
function loop(t){
 if(!active)return
 try{
 if(video.currentTime!==lastTime&&video.readyState>=2){
 lastTime=video.currentTime;canvas.width=video.videoWidth;canvas.height=video.videoHeight
 const p=model.detectForVideo(video,performance.now()).landmarks[0]?.map(v=>({...v,x:v.x*canvas.width,y:v.y*canvas.height}))
 const r=coach.assess(p,t)
 $('#badge').textContent=r.metric?'В кадре':'Поиск позиции';$('#metric').textContent=r.metric||''
 if(p){
 ctx.strokeStyle='#ffcf68';ctx.fillStyle='#ffcf68';ctx.lineWidth=canvas.width/330
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]]){
 if(Math.min(p[a].visibility,p[b].visibility)<.58)continue
 ctx.beginPath();ctx.moveTo(p[a].x,p[a].y);ctx.lineTo(p[b].x,p[b].y);ctx.stroke()
 for(let j of [a,b]){ctx.beginPath();ctx.arc(p[j].x,p[j].y,ctx.lineWidth*1.9,0,7);ctx.fill()}
 }}
 if(issue!==r.issue){issue=r.issue;since=t}
 if(r.rep){$('output').textContent=++total;hold=t+2300;if(/цели|Неполное|Проверь|таз|раскачки/.test(r.cue))say(r.cue,true);else tip.textContent=r.cue}
 else if(issue&&t-since>700&&t>hold){say(issue);since=t+3900}
 else if(!issue&&t>hold)tip.textContent=['Приседай в удобном темпе.','Держи корпус ровно.','Подтягивайся плавно.'][mode]
 }}
 catch(err){stop();tip.textContent='Распознавание прервалось. Начни заново.';console.error(err);return}
 frame=requestAnimationFrame(loop)
}
window.addEventListener('pagehide',stop)
