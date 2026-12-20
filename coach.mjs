const angle=(a,b,c)=>Math.abs(Math.atan2((a.x-b.x)*(c.y-b.y)-(a.y-b.y)*(c.x-b.x),(a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y)))*180/Math.PI
export class Coach{
 constructor(mode){this.mode=mode;this.reset()}
 reset(){this.side=null;this.phase=0;this.last=null;this.warning='';this.bad=0;this.frames=0}
 assess(p,t){
 const m=this.mode, ids=[[11,23,25,27],[11,13,15,23,27],[11,13,15,23,9]][m]
 const score=i=>Math.min(...ids.map(j=>p?.[j+i]?.visibility||0))
 if(this.side==null)this.side=score(0)>=score(1)?0:1
 if(score(this.side)<.58){
 if(!this.lost)this.lost=t
 if(t-this.lost>500)this.reset()
 return {issue:'Встань так, чтобы тело было видно целиком.'}}
 this.lost=0
 const i=this.side,[s,e,w,h,k,a,l]=[11,13,15,23,25,27,9].map(j=>p[j+i])
 const size=Math.hypot(s.x-h.x,s.y-h.y)
 if(size<12|| (m===1?Math.abs(s.x-h.x)<size*.66:h.y-s.y<size*.25)|| (m===2&&w.y>s.y)){
 this.reset();return {issue:['Повернись боком и встань прямо.','Прими упор лёжа боком к камере.','Возьмись за перекладину.'][m]}}
 const raw=m===0?angle(h,k,a):angle(s,e,w)
 const bend=this.last=this.last==null?raw:raw*.65+this.last*.35
 const depth=Math.atan2(k.y-h.y,Math.abs(h.x-k.x))*180/Math.PI
 const distance=((h.y-s.y)*(a.x-s.x)-(h.x-s.x)*(a.y-s.y))*Math.sign(a.x-s.x)/Math.max(1,Math.hypot(a.x-s.x,a.y-s.y))/size
 const issue=m===1&&Math.abs(distance)>.16?(distance>0?'Подними таз чуть выше.':'Опусти таз чуть ниже.'):''
 const result={issue,metric:(m?'Локоть ':'Колено ')+Math.round(bend)+'°'}
 if(!this.phase){
 if(bend>=155){this.phase=1;this.origin=(h.x-w.x)/size}
 else result.issue ||= ['Сначала выпрямись.','Начни с прямых рук.','Начни с виса на прямых руках.'][m]
 return result}
 if(this.phase===1&&bend<135){this.phase=2;this.start=t;this.min=180;this.depth=90;this.high=false;this.warning='';this.bad=0;this.frames=0}
 if(this.phase===2){
 this.frames++;this.min=Math.min(bend,this.min)
 this.depth=Math.min(this.depth,depth)
 if(m===2&&l.y<=w.y+size*.06)this.high=true
 if(m===2&&Math.abs((h.x-w.x)/size-this.origin)>.48)result.issue='Меньше раскачки.'
 if(result.issue){if(++this.bad>=3)this.warning=result.issue}else this.bad=0
 if(bend>=155){
 this.phase=1
 if(t-this.start<320||this.frames<4)return result
 result.rep=true
 result.cue=this.warning||(m===0?(this.depth>12?'Чуть выше цели.':this.depth< -12?'Чуть ниже цели.':'Глубина в норме.'):m===1?(this.min>108?'Неполное отжимание.':'Ровно.'):(!this.high?'Проверь высоту подъёма.':'Хорошо.'))
 }}
 return result
 }}
