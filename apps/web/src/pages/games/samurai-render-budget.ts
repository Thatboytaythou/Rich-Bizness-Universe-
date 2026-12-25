// Render-only quality controller. Neither the combat clock nor the collision
// geometry, inputs, network send cadence or elemental visuals depend on it.
export type RenderTier=2|3|4;
export function createRenderBudget(){
 let tier:RenderTier=4,slow=0,steady=0,settle=0,severe=0,emergencyRaster:1|2=2,emergencySteady=0,compactStrain=0;
 return {
  get tier(){return tier;},
  get rasterLimit(){return emergencyRaster===1?1:4;},
  observe(interval:number,work:number){
   // A background tab, pause, or first frame is not a device benchmark.
   if(!Number.isFinite(interval)||!Number.isFinite(work)||interval<=0||interval>180||work<0){slow=steady=severe=emergencySteady=compactStrain=0;return tier;}
   if(settle>0)settle--;
   // A short burst of three very slow frames can last half a second on
   // constrained phones. Go directly to the compact tier rather than waiting
   // through two full hysteresis windows; simulation is still independent.
   severe=interval>48||work>25?severe+1:0;
   compactStrain=tier===2?(interval>40||work>18?Math.min(6,compactStrain+2):Math.max(0,compactStrain-1)):0;
   if(severe>=3&&tier>2){tier=2;slow=steady=severe=0;settle=12;return tier;}
   // If even compact geometry remains severely slow, use the native pixel
   // canvas temporarily. Device-independent HUD text and hit timing stay intact.
   if(tier===2&&(severe>=3||compactStrain>=6)&&emergencyRaster===2){emergencyRaster=1;emergencySteady=0;severe=slow=steady=compactStrain=0;settle=24;return tier;}
   if(emergencyRaster===1){
    emergencySteady=interval<=21&&work<=10?emergencySteady+1:0;
    if(emergencySteady>=150){emergencyRaster=2;emergencySteady=0;steady=0;settle=30;}
    return tier;
   }
   const strained=interval>24||work>13;
   if(strained){slow=Math.min(12,slow+2);steady=0;}
   else {slow=Math.max(0,slow-1);steady=interval<=19&&work<=9?steady+1:0;}
   if(!settle&&slow>=12&&tier>2){tier=(tier-1) as RenderTier;slow=steady=0;settle=24;}
   // Recover only after a long stable interval. Never oscillate each attack.
   else if(!settle&&steady>=150&&tier<4){tier=(tier+1) as RenderTier;slow=steady=0;settle=60;}
   return tier;
  }
 };
}
