const caps=[
 {pixels:1120000,dpr:2.0,fps:60,label:'High detail'},
 {pixels:750000,dpr:1.55,fps:60,label:'Balanced'},
 {pixels:485000,dpr:1.25,fps:60,label:'Performance'},
 {pixels:380000,dpr:1.12,fps:30,label:'Steady 30'},
];
export const qualityOptions=['auto','detail','steady'];
export function createQuality(initial='auto'){
 let preference='auto',level=0,slow=0,samples=0,stable=0,base=0,severe=0;
 function change(v){
  preference=qualityOptions.includes(v)?v:'auto';
  base=level=preference==='steady'?3:0;slow=samples=stable=severe=0;
 }
 change(initial);
 return {
  change,
  get tier(){return caps[level];},
  get preference(){return preference;},
  sample(ms){
   if(preference==='steady'||!Number.isFinite(ms)||ms<4)return false;
   // Three consecutive severe callback stalls (>120ms) mean the renderer is
   // missing input and animation budgets, not that we lack quality samples.
   // Keep a single incidental stall from forcing a downshift.
   severe=ms>120?severe+1:0;
   if(severe>=3&&level<3){level++;slow=samples=stable=severe=0;return true;}
   // Measure animation callbacks, not just rendered frames; no mistaken downshifts in 30 mode.
   samples++;if(ms>23)slow++;
   if(samples<84)return false;
   const penalty=slow/samples>0.38,headroom=slow/samples<.07;
   samples=slow=0;
   if(penalty){stable=0;if(level<3){level++;return true;}}
   else if(headroom&&level>base&&(++stable>=4)){level--;stable=0;return true;}
   else if(!headroom)stable=0;
   return false;
  },
  buffer(w,h,pixelRatio){
   const t=caps[level],ceiling=preference==='detail'&&level===0?1380000:t.pixels;
   return Math.min(pixelRatio||1,t.dpr+(preference==='detail'&&level===0?.15:0),Math.sqrt(ceiling/Math.max(1,w*h)));
  },
 };
}
