const angle=(a,b,c)=>Math.abs(Math.atan2((a.x-b.x)*(c.y-b.y)-(a.y-b.y)*(c.x-b.x),(a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y)))*180/Math.PI
export class Coach{
 constructor(mode){this.mode=mode;this.reset()}
 reset(){this.seenAt=null;this.lastHigh=null;this.side=null;this.phase=0;this.last=null;this.warning='';this.bad=0;this.frames=0}
 // Require a continuous straight leg through the whole repetition.
 support(p){
  let visible=false
  for(const i of [0,1]){
   const [h,k,a]=[23,25,27].map(j=>p?.[j+i])
   const confidence=Math.min(...[h,k,a].map(v=>v?.visibility||0))
   if(confidence<.5)continue
   const span=Math.hypot(a.x-h.x,a.y-h.y)
   if(span<15||Math.abs(a.x-h.x)<.65*span)continue
   visible=true
   const drop=((k.y-h.y)*(a.x-h.x)-(k.x-h.x)*(a.y-h.y))*Math.sign(a.x-h.x)/span
   if(angle(h,k,a)<153||drop>.085*span||k.y>a.y+.07*span)
    return 'Выпрями ноги и обопрись на носки.'
  }
  return visible?'':'Покажи сбоку ноги от таза до стоп.'
 }
 pushup(p,t){
  if(this.seenAt!=null && t-this.seenAt>650)this.reset()
  const fail=issue=>({issue})
  const issue=this.support(p)
  if(issue){this.reset();return {issue,blocked:true}}
  const arms=[0,1].map(side=>{
   const [s,e,w]=[11,13,15].map(j=>p?.[j+side])
   const score=Math.min(...[s,e,w].map(x=>x?.visibility||0))
   if(score<.42||Math.hypot(s.x-e.x,s.y-e.y)<5||Math.hypot(e.x-w.x,e.y-w.y)<5)return null
   const h=[p[23+side],p[24-side]].find(x=>x?.visibility>=.4)
   if(!h)return null
   return {s,e,w,h,side,score}
  })
  const arm=arms[this.side]||arms.filter(Boolean).sort((a,b)=>b.score-a.score)[0]
  if(!arm)return fail('Покажи сбоку плечо, локоть, кисть и таз.')
  const {s,e,w,h,side}=arm
  const size=Math.hypot(s.x-h.x,s.y-h.y)
  if(size<12||Math.abs(s.x-h.x)<size*.56||w.y<s.y-.15*size)
   return fail('Прими упор лёжа боком к камере.')
  const raw=angle(s,e,w)
  const bend=this.side===side&&this.last!=null ? .85*raw+.15*this.last:raw
  this.last=bend
  this.side=side
  this.seenAt=t
  const result={metric:'Локоть '+Math.round(bend)+'°',issue:''}
  const a=p[27+side]
  if(a?.visibility>=.5&&Math.abs(a.x-s.x)>size){
   const offset=((h.y-s.y)*(a.x-s.x)-(h.x-s.x)*(a.y-s.y))*Math.sign(a.x-s.x)/Math.hypot(a.x-s.x,a.y-s.y)/size
   if(Math.abs(offset)>.16)result.issue=offset>0?'Подними таз чуть выше.':'Опусти таз чуть ниже.'
  }
  if(!this.phase){
   if(bend>=137&&w.y>s.y+.18*size){
    this.phase=1
    this.top=bend;this.lastHigh=t
   }else result.issue='Начни с прямых рук.'
   return result
  }
  if(this.phase===1){
   this.top=Math.max(this.top,bend)
   if(bend>123||this.top-bend<26){this.lastHigh=t;return result}
   this.phase=2
   this.start=this.lastHigh??t
   this.min=bend
   this.frames=0
   this.bad=0
   this.warning=''
  }
  this.min=Math.min(bend,this.min)
  if(result.issue){if(++this.bad>=3)this.warning=result.issue}else this.bad=0
  if(bend<129)this.frames++
  if(bend>=Math.max(134,Math.min(146,this.top-9))&&bend-this.min>=22&&w.y>s.y+.18*size){
   this.phase=1
   this.top=bend;this.lastHigh=t
   if(this.frames>=2&&t-this.start>=150){
    result.rep=true
    result.cue=this.warning||(this.min>108?'Неполное отжимание.':'Ровно.')
   }
  }
  return result
 }
 assess(p,t){
 if(this.mode===1)return this.pushup(p,t)
 const m=this.mode, ids=[[11,23,25,27],null,[11,13,15,23,9]][m]
 const score=i=>Math.min(...ids.map(j=>p?.[j+i]?.visibility||0))
 if(this.side==null)this.side=score(0)>=score(1)?0:1
 if(score(this.side)<.58){
 if(!this.lost)this.lost=t
 if(t-this.lost>500)this.reset()
 return {issue:'Встань так, чтобы тело было видно целиком.'}}
 this.lost=0
 const i=this.side,[s,e,w,h,k,a,l]=[11,13,15,23,25,27,9].map(j=>p[j+i])
 const size=Math.hypot(s.x-h.x,s.y-h.y)
 if(size<12|| h.y-s.y<size*.25|| (m===2&&w.y>s.y)){
 this.reset();return {issue:['Повернись боком и встань прямо.','Прими упор лёжа боком к камере.','Возьмись за перекладину.'][m]}}
 const raw=m===0?angle(h,k,a):angle(s,e,w)
 const bend=this.last=this.last==null?raw:raw*.65+this.last*.35
 const depth=Math.atan2(k.y-h.y,Math.abs(h.x-k.x))*180/Math.PI
 const result={issue:'',metric:(m?'Локоть ':'Колено ')+Math.round(bend)+'°'}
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
 result.cue=this.warning||(m===0?(this.depth>12?'Чуть выше цели.':this.depth< -12?'Чуть ниже цели.':'Глубина в норме.'):(!this.high?'Проверь высоту подъёма.':'Хорошо.'))
 }}
 return result
 }}
