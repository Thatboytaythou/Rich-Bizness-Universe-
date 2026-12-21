import type {ImpactKind} from './samurai-fight-fx';

type Cue=ImpactKind|'dash'|'cast'|'break'|'warning'|'dive-impact'|'launch'|'clash'|'finisher';
type Tone=readonly [OscillatorType,from:number,to:number,seconds:number,level:number,delay?:number];
const cues:Record<Cue,readonly Tone[]>={
 strike:[['triangle',230,93,.07,.45],['square',680,280,.032,.12]],
 heavy:[['sine',136,47,.19,.62],['triangle',420,115,.085,.34]],
 guard:[['triangle',530,330,.12,.38],['square',920,600,.042,.13]],
 perfect:[['sine',590,790,.15,.40],['triangle',970,1320,.21,.27,.035]],
 counter:[['triangle',270,72,.155,.59],['square',640,315,.055,.16]],
 aura:[['triangle',308,58,.23,.44],['sine',630,182,.19,.33]],
 wave:[['sine',115,34,.30,.64],['triangle',195,58,.22,.25]],
 dash:[['triangle',255,100,.105,.28],['sine',900,300,.065,.16]],
 cast:[['sine',310,620,.12,.30],['triangle',420,840,.18,.30,.026]],
 break:[['square',352,145,.065,.18],['triangle',920,430,.23,.37],['sine',128,53,.18,.42]],
 'dive-impact':[['triangle',940,540,.063,.34]],
 warning:[['triangle',126,214,.19,.35],['sine',160,255,.23,.45,.22]],
 clash:[['triangle',765,445,.17,.47],['square',1280,460,.095,.16],['sine',155,64,.11,.30]],
 finisher:[['sine',102,36,.20,.69],['triangle',345,92,.10,.39]],
 launch:[['triangle',175,490,.14,.54],['sine',105,53,.14,.51]]
};
const MAX_OSCILLATORS=8;
type Voice={source:OscillatorNode,gain:GainNode};

/** Local, optional game feedback. No dependencies, downloads, or frame-loop work. */
export function createFightAudio(){
 let context:AudioContext|undefined,bus:GainNode|undefined,enabled=false,closed=false,resuming=false;
 const voices=new Set<Voice>();
 const disconnect=({source,gain}:Voice)=>{source.onended=null;source.disconnect();gain.disconnect();};
 function silence(){
  for(const voice of voices){
   try{voice.source.stop();}catch{/* Already finished. */}
   disconnect(voice);
  }
  voices.clear();
 }
 function setEnabled(value:boolean){enabled=value;if(!value)silence();}
 function unlock(){
  if(!enabled||closed||document.hidden)return;
  try{
   if(!context){
    const Audio=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Audio)return;
    context=new Audio();
    bus=context.createGain();bus.gain.value=.18;bus.connect(context.destination);
   }
   if(context.state!=='running'&&!resuming){
    resuming=true;void context.resume().catch(()=>{}).finally(()=>{resuming=false;});
   }
  }catch{/* Keep combat playable on devices without audio support. */}
 }
 function play(cue:Cue){
  if(!enabled||closed||document.hidden||!context||context.state!=='running'||!bus)return;
  const tones=cues[cue];
  if(voices.size+tones.length>MAX_OSCILLATORS){
   if(cue!=='perfect'&&cue!=='break'&&cue!=='warning'&&cue!=='dive-impact')return;
   // Keep distinct defensive tells audible during rapid exchanges.
   for(const voice of voices){
    try{voice.source.stop();}catch{/* Already finished. */}
    disconnect(voice);voices.delete(voice);
    if(voices.size+tones.length<=MAX_OSCILLATORS)break;
   }
  }
  for(const [type,from,to,seconds,level,delay=0] of tones){
   const at=context.currentTime+delay,end=at+seconds;
   const source=context.createOscillator(),gain=context.createGain(),voice={source,gain};
   source.type=type;source.frequency.setValueAtTime(from,at);source.frequency.exponentialRampToValueAtTime(to,end);
   gain.gain.setValueAtTime(.001,at);gain.gain.linearRampToValueAtTime(level,at+.009);gain.gain.exponentialRampToValueAtTime(.001,end);
   source.connect(gain);gain.connect(bus);voices.add(voice);
   source.onended=()=>{voices.delete(voice);disconnect(voice);};
   source.start(at);source.stop(end+.01);
  }
 }
 function dispose(){
  if(closed)return;
  closed=true;silence();bus?.disconnect();
  if(context)void context.close().catch(()=>{});
  context=bus=undefined;
 }
 return {setEnabled,unlock,play,silence,dispose};
}
