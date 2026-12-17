import {currentDeviceGraphicsPolicy} from './avatar.device.policy';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import {CHARACTER_OPTIONS,SCULPT_FIELDS,normalizeLook,type CharacterLook} from './avatar.character.config';
import {readCharacterIdentity,saveCharacterIdentity,savedCharacter,hasSavedOriginal,type CharacterIdentity,type CharacterConfig} from './avatar.identity';
import type {StudioGraphics,StudioFitView} from './avatar.graphics';
import type {AvatarMotion,AvatarExpression} from './avatar.skinned.runtime';
import {publishSectionUpdate} from '../../core/section-update/runtime';
import {getExperience,setExperience,subscribeExperience,experienceLabel,type VisualMode,type BehaviorMode} from '../../core/experience/policy';
import {ELITE_COLLECTIONS} from './avatar.elite.catalog';
import {hdRecipe} from './avatar.hd.recipe';
import {MOTION_ROUTINES,listEliteOwnership,claimFreeCollection,mountPrivateReference,listVerifiedPurchases,readDesigns,saveDesign,applyDesign,readListingRequest,saveListingRequest,type PublishedDesign} from './avatar.elite.services';
import {CREATOR_CLIPS,normalizeTimeline} from './avatar.motion.design';
import {FIT_COLORS,STUDIO_LOOKS,studioLookPatch,WARDROBE_FIELDS,WARDROBE_LABELS,WARDROBE_OPTIONS} from './avatar.wardrobe.builder';
import {designerActive} from './avatar.elite.catalog';
import {mountPerformanceCapture} from './avatar.performance.capture';
import {REALISM_PROFILES,BODY_PRESETS,BODY_REGIONS,FACE_REGIONS,bodyPreset,resetSculpt} from './avatar.sculpt.profiles';
import './avatar.characters.css';

const OWNER='rich-bizness-avatar-characters-v1',RELEASE='1.0.0-foundation';
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const emptyIdentity=():CharacterIdentity=>({profile:{},avatar:{},loadout:{},controller:{},model:{}});
type Host=Window&{__rbPageCleanup?:()=>void};
const presets:Record<string,Partial<CharacterLook>>={street:{outfit:'casual'},boss:{outfit:'formal'},tactical:{outfit:'workwear'},cyber:{outfit:'sport'}};
const archetypes:Record<string,Partial<CharacterLook>>={
  'Metro':{face:'angular',jaw:'square',headWidth:'0',cheekVolume:'-20',chinProminence:'20',eyeSpacing:'0',noseBridge:'20',mouthDepth:'0',shoulders:'20',waist:'-20'},
  'Icon':{face:'soft',jaw:'balanced',headWidth:'-20',cheekVolume:'20',chinProminence:'0',eyeSpacing:'20',noseBridge:'-20',mouthDepth:'20',shoulders:'0',waist:'0'},
  'Titan':{face:'strong',jaw:'square',headWidth:'20',cheekVolume:'0',chinProminence:'40',eyeSpacing:'-20',noseBridge:'20',mouthDepth:'0',shoulders:'60',waist:'-40',neckWidth:'20',chest:'60',backWidth:'60',upperArm:'80',forearm:'60',thigh:'60',calf:'40',hips:'20',gluteVolume:'20',handSize:'20',footSize:'20',torsoLength:'20'},
  'Nova':{face:'angular',jaw:'narrow',headWidth:'-20',cheekVolume:'-20',chinProminence:'-20',eyeSpacing:'20',noseBridge:'0',mouthDepth:'-20',shoulders:'-20',waist:'-20'}
};
const optionLabels:Record<string,string>={fade:'Short textured',curls:'Afro',braids:'Braided',long:'Long straight',bald:'Shaved',hazel:'Light brown','high-tops':'Shoe style 2',boots:'Shoe style 3',sneakers:'Shoe style 1',sport:'Sport / casual',workwear:'Work / casual',short_beard:'Short beard',full_beard:'Full beard',mustache_stubble:'Mustache and stubble',sleeve_r:'Right sleeve',forearm_l:'Left forearm',face_marks:'Face markings'};
const groups=[
  {title:'Hair, skin & grooming',keys:['skin','skinFinish','surfaceDetail','maturity','hair','hairColor','facialHair','brows','browStyle']},
  {title:'Body & transformation',keys:['height','weight','stance','presence','evolution','tattooArt']},
  {title:'Footwear & accessories',keys:['shoes','designerFootwear','hat','wristwear','eliteJewelry','signature','wings','regalia','mantle']},
  {title:'Custom clothing design',keys:['designerCut','designerPalette','designerAccent']}

] as const;
const label=(s:string)=>WARDROBE_LABELS[s]??optionLabels[s]??s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
const FACE_TABS=[
  {id:'shape',name:'Shape',keys:['face','jaw']},
  {id:'eyes',name:'Eyes',keys:['eyeShape','eyes']},
  {id:'nose',name:'Nose',keys:['nose']},
  {id:'mouth',name:'Mouth',keys:['mouth']}
] as const;
const EYE_SWATCHES:Record<string,string>={
  brown:'#69452b',hazel:'#9a783c',blue:'#779dbd',green:'#6c8254',grey:'#84929d',
  deepblue:'#294d7b',bluegreen:'#38878a',ice:'#bbdce4',lightblue:'#94bddb'
};
const EYE_LABELS:Record<string,string>={deepblue:'Deep blue',bluegreen:'Blue-green',lightblue:'Light blue'};
const swatches:Record<string,string>={ebony:'#422b23',caramel:'#ad7653',olive:'#bd9c72',deep:'#754631',warm:'#ad7352',tan:'#c88f68',light:'#e5b294',black:'#1a1412','dark-brown':'#34251e',brown:'#69452b',blond:'#b89b67',silver:'#a6a3a2',hazel:'#9a783c',blue:'#779dbd'};
const WARDROBE_RESTORE=[...Object.keys(WARDROBE_OPTIONS),'outfit','shoes','hat','wristwear','earrings','eliteJewelry','signature','wings','regalia','mantle','collection','designerCut','designerPalette','designerAccent','designerFootwear'] as (keyof CharacterLook)[];
const BODY_FIELDS=new Set<string>(BODY_REGIONS.flatMap(g=>[...g.fields]));
const sculptRegions=(regions:readonly {title:string;fields:readonly string[]}[])=>regions.map(g=>`<details class="ac-sculpt ac-region"><summary>${g.title} · ${g.fields.length}</summary>${g.fields.map(key=>`<label>${label(key)} <output data-sculpt-readout="${key}">0</output><input type="range" min="-100" max="100" step="5" value="0" data-sculpt="${key}"></label>`).join('')}<button type="button" data-reset-sculpt="${g.fields.join(',')}">RESET REGION</button></details>`).join('');
const pickerField=(key:keyof CharacterLook)=>`<fieldset data-option-field="${key}"><legend>${key==='designerFootwear'?'Collection footwear':key==='eliteJewelry'?'Jewelry':key==='signature'?'Pendant signature':key==='eyes'?'Eye color':key==='face'?'Face shape':WARDROBE_FIELDS[key as keyof typeof WARDROBE_FIELDS]??label(key)}</legend><div class="ac-choices">${CHARACTER_OPTIONS[key].map(value=>{
  const color=key==='eyes'?EYE_SWATCHES[value]:['fitColor','fitBottomColor'].includes(key)?FIT_COLORS[value]:['skin','hairColor'].includes(key)?swatches[value]:undefined;
  return `<button type="button" data-look-key="${key}" data-look-value="${value}" aria-pressed="false">${color?`<i class="ac-swatch" aria-hidden="true" style="background:${color}"></i>`:''}<span>${key==='eyes'?(EYE_LABELS[value]??label(value)):label(value)}</span></button>`;
}).join('')}</div></fieldset>`;
const pickers=(indexes:readonly number[])=>groups.map((group,i)=>indexes.includes(i)?`<details class="ac-picker" data-category="${i}" ><summary>${group.title}</summary><div class="ac-choice-grid">${group.keys.map(pickerField).join('')}</div></details>`:'').join('');

const WARDROBE_TABS=[{id:'looks',title:'Looks'},{id:'build',title:'Build a Fit'},{id:'finish',title:'Accessories'},{id:'library',title:'Library'}] as const;
type WardrobeTab=(typeof WARDROBE_TABS)[number]['id'];
const collectionColors:Record<string,readonly [string,string,string]>={
 'emerald-legacy':['#1c4938','#242b30','#cfad61'],'onyx-executive':['#242533','#323442','#bda36d'],
 'omni-phantom':['#202837','#192b27','#70d9b5'],'heritage-crown':['#343622','#ab7639','#dbc277'],'midnight-motion':['#14263d','#293541','#b9c2d0']
};
const swatchStrip=(colors:readonly string[])=>`<span class="ac-lookbook-swatches" aria-hidden="true">${colors.map(color=>`<i style="background:${color}"></i>`).join('')}</span>`;
const faceStudio=()=>`<details class="ac-picker ac-face-studio" id="acFaceStudio"><summary>Face &amp; eyes <span>Portrait editor</span></summary>
  <div class="ac-face-content">
    <div class="ac-face-head"><div><small>PORTRAIT STUDIO</small><h3>Make the details yours</h3></div><button type="button" id="acPortraitView">Close-up</button></div>
    <p class="ac-face-hint">Edit one feature at a time. Your saved look stays unchanged until you save.</p>
    <div class="ac-face-tabs" role="tablist" aria-label="Face features">${FACE_TABS.map((tab,i)=>`<button type="button" role="tab" id="acFaceTab-${tab.id}" data-face-tab="${tab.id}" aria-controls="acFacePanel-${tab.id}" aria-selected="${i===0}" tabindex="${i===0?0:-1}">${tab.name}</button>`).join('')}</div>
    ${FACE_TABS.map((tab,i)=>`<div class="ac-face-panel" role="tabpanel" id="acFacePanel-${tab.id}" data-face-panel="${tab.id}" aria-labelledby="acFaceTab-${tab.id}"${i===0?'':' hidden'}>${tab.keys.map(pickerField).join('')}</div>`).join('')}
  </div></details>`;



export async function mount():Promise<void>{
  const root=document.querySelector<HTMLElement>('#app');if(!root)throw Error('Missing app');
  const epoch=root.dataset.pageEpoch??'',user=getAuthSnapshot().user;
  if(!user){location.replace('/tap-in.html?next=%2Favatar-characters.html');return;}
  let disposed=false,identity=emptyIdentity(),config=savedCharacter(identity),identityReady=false,saving=false,dirty=false,reading=false;
  let graphics:StudioGraphics|null=null,graphicsGeneration=0,graphicsLoading=false,graphicsFrame=false;let assetState:'paused'|'loading'|'ready'|'error'='paused';
  const lifecycle=new AbortController(),signal=lifecycle.signal;
  const current=()=>!disposed&&root.dataset.pageEpoch===epoch&&root.dataset.pageOwner===OWNER;
  const cleanup=()=>{if(disposed)return;disposed=true;lifecycle.abort();graphicsGeneration++;graphics?.dispose();graphics=null;if((window as Host).__rbPageCleanup===cleanup)delete (window as Host).__rbPageCleanup;};
  (window as Host).__rbPageCleanup=cleanup;window.addEventListener('pagehide',cleanup,{once:true,signal});
  root.dataset.rbStudioRelease=RELEASE;
  root.innerHTML=`<main class="ac-shell"><header class="ac-studio-masthead">
  <a class="back" aria-label="Back to Profile" href="/profile.html">←</a>
  <div><small>RICH BIZNESS / CREATOR SERIES</small><h1>Avatar Studio</h1></div>
  <button type="button" class="enter" id="acSaveEnter">Save &amp; enter</button></header>

  <section class="ac-layout"><div class="ac-stage"><div class="ac-viewport" id="acViewport">
  <canvas id="characterCanvas" aria-label="3D character preview" hidden></canvas>
  <div id="acConfigPreview" class="ac-config-preview"><span>Saved look details are available while 3D is off or loading.</span></div>
  <div class="ac-stage-title" aria-hidden="true"><b>01</b><span>MONEY ROAD<br><strong>THE ROOFTOP</strong></span></div>
  <small id="acOrbitHint" class="ac-orbit-hint" hidden>Drag to turn</small><div class="ac-look-caption"><small>YOUR CHARACTER</small><strong id="acPreviewName">Rich Avatar</strong><span id="acPreviewDetails"></span><div id="acPreviewSwatches" aria-hidden="true"></div></div>
  </div>
  <div class="ac-stage-controls">
  <div class="ac-quick"><button id="acStartGraphics" class="primary" type="button">Start 3D</button><button id="acStopGraphics" type="button" disabled hidden>Pause 3D</button><button data-view="body">Full body</button><button data-view="face">Close-up</button></div>
  <p id="acGraphicsStatus" role="status"></p><button id="acRetryAssets" type="button" hidden>Retry 3D fit</button>
  <div class="ac-actions"><button id="acEdit" type="button" aria-controls="acWorkspace" aria-expanded="false">Customize</button><button id="acSaveTop" class="primary">Save look</button><button id="acRetryIdentity" hidden>Retry Rich ID</button></div><p id="acSyncStatus" role="status">Reading Rich ID…</p></div></div>
  <aside class="ac-editor" id="acWorkspace" aria-label="Customize your character" hidden>
  <div class="ac-tray-header"><div><small>THE LOOK BOOK</small><h2>Customize</h2></div><button type="button" id="acToolsToggle" aria-expanded="false" aria-controls="acMoreTabs">More tools</button></div>
  <nav class="ac-workspace-tabs ac-v1-tabs" role="tablist" aria-label="Studio workspaces">
  <button type="button" id="acTabAppearance" role="tab" data-workspace="appearance" aria-controls="acWorkAppearance" aria-selected="true" aria-pressed="true" tabindex="0"><span aria-hidden="true">◎</span><b>Character</b></button>
  <button type="button" id="acTabCollections" role="tab" data-workspace="collections" aria-controls="acWorkCollections" aria-selected="false" aria-pressed="false" tabindex="-1"><span aria-hidden="true">◇</span><b>Wardrobe</b></button>
  <button type="button" id="acTabMotion" role="tab" data-workspace="motion" aria-controls="acWorkMotion" aria-selected="false" aria-pressed="false" tabindex="-1"><span aria-hidden="true">▷</span><b>Poses</b></button>
  <div id="acMoreTabs" class="ac-more-tabs" role="presentation" hidden>
  <button type="button" id="acTabQuality" role="tab" data-workspace="quality" aria-controls="acWorkQuality" aria-selected="false" aria-pressed="false" tabindex="-1"><span aria-hidden="true">◈</span><b>Graphics</b></button>
  <button type="button" id="acTabBusiness" role="tab" data-workspace="business" aria-controls="acWorkBusiness" aria-selected="false" aria-pressed="false" tabindex="-1"><span aria-hidden="true">✎</span><b>Creator</b></button>
  <button type="button" id="acTabWorld" role="tab" data-workspace="world" aria-controls="acWorkWorld" aria-selected="false" aria-pressed="false" tabindex="-1"><span aria-hidden="true">⊕</span><b>World</b></button></div></nav>



<p id="acCompatibility" class="ac-release" role="status"></p>
<section id="acWorkAppearance" role="tabpanel" aria-labelledby="acTabAppearance" class="ac-workspace-panel" data-workspace-panel="appearance" aria-label="Appearance">
<div class="ac-fit-intro"><h3>Make it look like you</h3><p>Adjust your features one at a time, or compare with a photo that stays on this device.</p></div>
<details class="ac-tool-fold"><summary>Compare a private reference photo</summary><section class="ac-elite-sub" id="acTwinReference"></section></details>
${faceStudio()}${pickers([0,1])}<details class="ac-tool-fold ac-realism"><summary>Character realism</summary><p>Choose a visual identity on the same fitted human rig. Body, wardrobe and Rich ID are retained.</p><div class="ac-realism-options">${REALISM_PROFILES.map(p=>`<button type="button" data-realism="${p.key}" aria-pressed="false"><strong>${p.title}</strong><small>${p.description}</small></button>`).join("")}</div></details>
<details class="ac-tool-fold"><summary>Identity, name & build</summary><div class="ac-fold-content"><div class="seg"><button data-gender="boy">BOY</button><button data-gender="girl">GIRL</button></div><label>NAME<input id="nameInput" maxlength="28" autocomplete="off"></label><div class="edit-grid"><label>BUILD<select id="buildInput"><option value="athletic">ATHLETIC</option><option value="lean">LEAN</option><option value="heroic">HEROIC</option></select></label><label>STYLE<select id="styleInput"><option value="street">STREET</option><option value="boss">BOSS</option><option value="tactical">TACTICAL</option><option value="cyber">CYBER</option></select></label></div></div></details>
<details class="ac-tool-fold"><summary>Style & sculpt presets</summary><div class="ac-fold-content"><div class="section-title"><span>DESIGN YOUR IDENTITY</span><small>LIVE 3D</small></div><div class="ac-style-cards" aria-label="Style presets">${Object.keys(presets).map((key,i)=>`<button type="button" data-style="${key}"><i aria-hidden="true">${["◆","♛","⬡","✦"][i]}</i><strong>${["Street luxury","Executive","Utility","Sport tech"][i]}</strong><small>${["Casual fit","Tailored fit","Workwear","Athletic fit"][i]}</small></button>`).join("")}</div><div class="section-title"><span>RICH BIZNESS SCULPT PRESETS</span><small>4 SIGNATURE LOOKS</small></div><div class="ac-archetypes">${Object.keys(archetypes).map((key,i)=>`<button type="button" data-archetype="${key}"><strong>${key}</strong><small>${["Angular street","Soft editorial","Full-body power build","Sleek futuristic"][i]}</small></button>`).join("")}</div></div></details>
<details class="ac-tool-fold" data-anatomy="face"><summary>Face anatomy · 31 controls</summary><p>Shape the face by region, including eyelids, cheek contours, lip shape and subtle left/right nose and mouth offsets. Changes refit the selected mesh.</p>${sculptRegions(FACE_REGIONS)}</details><details class="ac-tool-fold" data-anatomy="body"><summary>Body anatomy · 17 controls</summary><p>Choose a full-body foundation, then fine tune muscles and proportions. Existing face and wardrobe are retained.</p><div class="ac-body-presets">${Object.keys(BODY_PRESETS).map(key=>`<button type="button" data-body-preset="${key}">${label(key)}</button>`).join('')}</div>${sculptRegions(BODY_REGIONS)}</details><p class="ac-asset-note">All grooming, body and transformation choices belong to the same character. Detailed selections use the fitted renderer; incompatible choices are reported before saving.</p><label>AURA<select id="auraInput"><option>Emerald Gold</option><option>Neon Phantom</option><option>Diamond Mist</option></select></label><button id="randomize" type="button">RANDOMIZE APPEARANCE</button>
</section>
<section id="acWorkCollections" role="tabpanel" aria-labelledby="acTabCollections" class="ac-workspace-panel" data-workspace-panel="collections" aria-label="Collections" hidden>
<section id="elite" class="ac-elite ac-unified-wardrobe ac-atelier" aria-label="Wardrobe">
 <header class="ac-atelier-head"><div><small>RICH BIZNESS ATELIER</small><h2>Wardrobe</h2></div><button id="acRestoreWardrobe" type="button">Restore saved outfit</button></header>
 <p id="acWardrobeCurrent" class="ac-release" role="status"></p>
 <details class="ac-atelier-fitting"><summary>Fitting Room <span>Angles, shoes &amp; walk</span></summary><section class="ac-fit-check" aria-labelledby="acFitCheckTitle">
    <div><small>FITTING ROOM</small><h3 id="acFitCheckTitle">See how it fits</h3></div>
    <div class="ac-fit-angles"><button type="button" data-fit-view="front">Front</button><button type="button" data-fit-view="side">Side</button><button type="button" data-fit-view="back">Back</button><button type="button" data-fit-view="details">Shoes &amp; hem</button><button type="button" data-fit-view="walk">Walk test</button></div>
    <p id="acFitCheckStatus" role="status">Check the actual outfit from every angle. Nothing saves here.</p>
  </section>
  </details>
 <div class="ac-wardrobe-tabs" role="tablist" aria-label="Wardrobe tools">${WARDROBE_TABS.map((t,i)=>`<button type="button" role="tab" id="acWardrobeTab-${t.id}" data-wardrobe-tab="${t.id}" aria-controls="acWardrobePanel-${t.id}" aria-selected="${i===0}" tabindex="${i===0?0:-1}">${t.title}</button>`).join('')}</div>
 <section id="acWardrobePanel-looks" data-wardrobe-panel="looks" role="tabpanel" aria-labelledby="acWardrobeTab-looks">
  <section class="ac-lookbook" aria-label="Free Studio looks"><h3>Ready-to-wear</h3><p>Pick a look, then make it yours in Build a Fit.</p><div class="ac-lookbook-filter"><label for="acLookOccasion">Occasion</label><select id="acLookOccasion"><option value="all">All looks</option><option value="street">Street &amp; Sport</option><option value="night">Night &amp; Techwear</option><option value="social">Studio &amp; Social</option></select><span id="acLookCount" role="status">${STUDIO_LOOKS.length} looks</span></div><div class="ac-lookbook-grid">${STUDIO_LOOKS.map(fit=>`<button type="button" data-studio-look="${fit.id}" aria-pressed="false">${swatchStrip(fit.colors)}<strong>${fit.title}</strong><small>${fit.note}</small></button>`).join('')}</div></section>
  <section class="ac-lookbook" aria-label="Signature collections"><h3>Signature collections</h3><p>Try on the entire collection. No purchase required.</p><div class="ac-lookbook-grid ac-signature-grid">${Object.entries(ELITE_COLLECTIONS).map(([key,c],i)=>`<button type="button" data-collection="${key}" aria-pressed="false">${swatchStrip(collectionColors[key]??['#243833','#111923','#ba9d6b'])}<span class="ac-elite-mark">RB / 0${i+1}</span><strong>${c.title}</strong><small>${c.subtitle}</small></button>`).join('')}</div><p id="acEliteStatus" role="status"></p></section>
  <details class="ac-atelier-fold" id="acExistingWardrobe"><summary>Classic outfits <span>8 styles</span></summary><div class="ac-choice-grid">${pickerField('outfit')}</div></details>
 </section>
 <section id="acWardrobePanel-build" data-wardrobe-panel="build" role="tabpanel" aria-labelledby="acWardrobeTab-build" hidden>
  <div id="acPersonalWardrobe" class="ac-personal-wardrobe">
   <div class="ac-fit-intro"><small>MIX &amp; MATCH</small><h3>Build your own outfit</h3><p>Picking a piece switches this draft to a personal fit. It won’t change your saved look.</p></div>
   <details class="ac-atelier-fold" open><summary>Clothes &amp; shoes</summary><div class="ac-choice-grid">${(['fitTop','fitBottom','fitShoes'] as const).map(pickerField).join('')}</div></details>
   <details class="ac-atelier-fold"><summary>Color studio <span>Top and bottom</span></summary><div class="ac-choice-grid">${(['fitColor','fitBottomColor'] as const).map(pickerField).join('')}</div></details>
   ${pickers([3])}
  </div>
 </section>
 <section id="acWardrobePanel-finish" data-wardrobe-panel="finish" role="tabpanel" aria-labelledby="acWardrobeTab-finish" hidden>
  <div class="ac-fit-intro"><small>FINISHING TOUCHES</small><h3>Make it yours</h3><p>Change the details without changing your face or body.</p></div>
  <details class="ac-atelier-fold" open><summary>Earrings</summary><div class="ac-choice-grid">${pickerField('earrings')}</div></details>
  <details class="ac-atelier-fold"><summary>Personal accessories</summary><div class="ac-choice-grid">${(['fitNeck','fitWrist','fitRing','fitEyewear'] as const).map(pickerField).join('')}</div><p class="ac-fit-note">These apply to a personal fit. A watch or beads replace the wrist cuff.</p></details>
  ${pickers([2])}
 </section>
 <section id="acWardrobePanel-library" data-wardrobe-panel="library" role="tabpanel" aria-labelledby="acWardrobeTab-library" hidden>
  <div class="ac-fit-intro"><small>YOUR WARDROBE</small><h3>Library &amp; ownership</h3><p>Downloads and verified purchases stay separate from try-on.</p></div>
  <a class="ac-store-link" href="/store.html">Open Store ↗</a>
  <details class="ac-elite-sub"><summary>Original fashion asset library</summary><p>Atlas footwear is an original standalone design prototype; character footwear still uses the proven fitted mesh. The Crown Sigil, Aegis wings, Regalia armor, mantle and Meridian cuffs are selectable in Footwear & accessories. Original downloadable meshes share the live geometry.</p><a href="/character-assets/rb-meridian-gold.glb" download>MERIDIAN GOLD CUFF</a><a href="/character-assets/rb-meridian-silver.glb" download>MERIDIAN SILVER CUFF</a><a href="/character-assets/rb-meridian-onyx.glb" download>MERIDIAN ONYX BAND</a><a href="/character-assets/rb-atlas-footwear.glb" download>ATLAS FOOTWEAR GLB</a><a href="/character-assets/rb-crown-sigil.glb" download>CROWN SIGIL GLB</a><a href="/character-assets/rb-aegis-wing.glb" download>AEGIS WING GLB</a><a href="/character-assets/rb-regalia-emerald.glb" download>EMERALD REGALIA GLB</a><a href="/character-assets/rb-regalia-obsidian.glb" download>OBSIDIAN REGALIA GLB</a><a href="/character-assets/rb-mantle-emerald.glb" download>EMERALD MANTLE GLB</a><a href="/character-assets/rb-mantle-obsidian.glb" download>OBSIDIAN MANTLE GLB</a></details><details class="ac-elite-sub" id="acWardrobeOwnership"><summary>Wardrobe ownership & purchases</summary><p id="acOwnershipStatus" role="status">Checking your wardrobe…</p><button id="acClaim" type="button" disabled>CLAIM SELECTED COLLECTION</button><button id="acOwnershipRefresh" type="button">REFRESH OWNERSHIP</button><p id="acPurchaseStatus" role="status">Checking verified purchases…</p><a href="/store.html">Explore existing Store</a></details>
 </section>
</section></section>
<section id="acWorkMotion" role="tabpanel" aria-labelledby="acTabMotion" class="ac-workspace-panel" data-workspace-panel="motion" aria-label="Motion and film" hidden><details class="ac-motion-tools" open><summary>Try a pose or walk</summary>
  <div class="ac-motion"><button data-motion="idle">Relaxed idle</button><button data-motion="walk">Walk</button><button data-motion="run">RUN</button><button data-motion="jump">JUMP</button><button data-motion="power">POWER</button><button data-motion="dance">DANCE</button><button data-motion="combat">GUARD POSE</button><button data-motion="transformation">TRANSFORM POSE</button></div><div class="ac-gestures">${['wave','look around','bow','talk gestures','catwalk','relaxed walk','clap','point','thumbs up','groove','bounce','laugh','turn left','turn right'].map(n=>`<button data-gesture="${n}">${n.toUpperCase()}</button>`).join('')}</div><div class="ac-elite-sub"><h3>Motion & dance studio</h3><div class="ac-gestures">${Object.keys(MOTION_ROUTINES).map(key=>`<button type="button" data-routine="${key}">${key.toUpperCase()} ROUTINE</button>`).join('')}<button type="button" data-motion="idle">STOP ROUTINE</button></div><p>Sequence actual skeletal clips on your current character.</p></div><div class="ac-camera"><button data-view="front">FRONT</button><button data-view="back">BACK</button><button data-view="out">−</button><button data-view="in">+</button><button data-view="reset">RESET</button></div></details><details class="ac-expression-lab ac-tool-fold" open><summary>Facial expressions</summary><div class="ac-expression-buttons">${['neutral','smile','focused','surprised','confident','laugh','sad','angry'].map((value,i)=>`<button type="button" data-expression="${value}" aria-pressed="${i===0}">${['Neutral','Smile','Focus','Surprise','Confidence','Laugh','Sad','Angry'][i]}</button>`).join('')}</div><label>EXPRESSION STRENGTH<input id="acExpressionStrength" type="range" min="0" max="1" step=".05" value=".7"></label></details><section class="ac-elite-sub" id="acCreator"><h3>Motion creator</h3><p>Build up to 12 skeletal clips with individual speed and crossfade settings. Preview and save the timeline to Rich ID.</p><label>ADD MOTION<select id="acMotionPick">${CREATOR_CLIPS.map(n=>`<option value="${n}">${n}</option>`).join("")}</select></label><button id="acAddMotion" type="button">ADD TO SEQUENCE</button><ol id="acSequence"></ol><button id="acPlaySequence" type="button">PLAY PERSONAL ROUTINE</button><button id="acClearSequence" type="button">CLEAR SEQUENCE</button><p id="acSequenceStatus" role="status"></p><div class="ac-elite-sub"><h3>Cinematic production</h3><label>SHOT<select id="acShot"><option value="full">Full body</option><option value="portrait">Portrait</option><option value="orbit">Slow orbit</option></select></label><label>LIGHTING<select id="acLighting"><option value="studio">Adaptive studio</option><option value="warm">Golden hour</option><option value="night">Moonlight</option></select></label><button type="button" id="acStill">EXPORT CURRENT FRAME</button><a id="acStillLink" hidden>DOWNLOAD PNG</a><p id="acStillStatus" role="status"></p><h3>Performance capture</h3><p>Record up to 30 seconds of the visible 3D scene. Silent video, no microphone or camera access.</p><button type="button" id="acRecordStart">RECORD PERFORMANCE</button><button type="button" id="acRecordStop" disabled>STOP RECORDING</button><a id="acRecordDownload" hidden>DOWNLOAD VIDEO</a><p id="acRecordStatus" role="status"></p></div></section></section>
<section id="acWorkQuality" role="tabpanel" aria-labelledby="acTabQuality" class="ac-workspace-panel" data-workspace-panel="quality" aria-label="Quality" hidden><section class="ac-elite-sub"><h3>Graphics quality</h3><p>Adaptive balances motion and detail. Enhanced concentrates extra geometry on the face on supported phones.</p><label class="ac-quality">RENDER DETAIL<select id="acQuality"><option value="auto">Adaptive • mobile safe</option><option value="detail">Enhanced • adaptive HD + skin microtexture</option></select></label><p>Choose detail after the character renders. Safety limits remain active.</p><p id="acQualityTelemetry" class="ac-release">Render performance appears when 3D is active.</p></section><details class="ac-experience" open><summary>Experience direction <span id="acExperienceSummary"></span></summary><div class="ac-experience-fields"><label>VISUAL TREATMENT<select id="acVisual"><option value="adaptive">Adaptive by environment</option><option value="cinematic">Cinematic</option><option value="expressive">Expressive</option><option value="fantasy">Fantasy lighting</option></select></label><label>BEHAVIOR<select id="acBehavior"><option value="manual">Manual</option><option value="contextual">Contextual</option><option value="guided">Guided + manual</option></select></label></div><p id="acBehaviorGuide"></p></details></section>
<section id="acWorkBusiness" role="tabpanel" aria-labelledby="acTabBusiness" class="ac-workspace-panel" data-workspace-panel="business" aria-label="Creator shop" hidden><section class="ac-elite-sub" id="acDesignPublish"><h3>Creator fashion exchange</h3><p>Save one private draft or publish a free reusable wardrobe design. No face, personal photo or body settings are shared.</p><label>DESIGN NAME<input id="acDesignName" maxlength="60" placeholder="Name your design"></label><button type="button" id="acDesignDraft">SAVE PRIVATE DESIGN</button><button type="button" id="acDesignPublic">PUBLISH FREE DESIGN</button><button type="button" id="acDesignRefresh">REFRESH EXCHANGE</button><p id="acDesignStatus" role="status"></p><div id="acDesignGallery"></div><div class="ac-elite-sub"><h3>Propose a paid listing</h3><p>Save a private price proposal for your saved design. This is not a live listing and does not charge or unlock anything.</p><label>PROPOSED USD PRICE<input id="acProposedPrice" type="number" min="1" max="1000" step="0.01" inputmode="decimal" placeholder="0.00"></label><button type="button" id="acProposePrice">SAVE PRICE PROPOSAL</button><p id="acProposalStatus" role="status"></p></div></section></section><section id="acWorkWorld" role="tabpanel" aria-labelledby="acTabWorld" class="ac-workspace-panel" data-workspace-panel="world" aria-label="World" hidden><section class="ac-elite-sub"><h3>Rich Bizness world</h3><a href="/meta.html#elite-career">ELITE WORLD CAREERS</a><a href="/creator.html#elite-career">EXECUTIVE & CREATOR CAREERS</a><p>Save your character to Rich ID to enter with the same appearance and loadout.</p><a class="ac-direct-lobby" href="/avatar.html" hidden>OPEN LIVING CITY</a><nav id="acJourneyLinks" class="ac-journey-links" hidden><a href="/avatar.html?district=personal">PERSONAL RESIDENCE</a><a href="/profile.html">VIEW RICH ID</a><a href="/meta.html">EXPLORE WORLDS</a></nav><a href="/portal.html">FULL OMNI PORTAL</a></section></section></aside></section><div class="ac-system-bar"><details class="ac-account"><summary>Rich ID · <strong id="acIdentityName">Connecting…</strong></summary><div id="acXpSlot"></div></details><div id="acOmniSlot"></div></div></main>`;
  const $=<T extends HTMLElement>(sel:string)=>root.querySelector<T>(sel)!;
  const mobile=matchMedia('(any-pointer:coarse),(max-width:860px)').matches;
  const device=currentDeviceGraphicsPolicy(mobile);
  let onWorkspace=(key:string)=>{};
  const workspaceTabs=[...root.querySelectorAll<HTMLButtonElement>('[data-workspace]')];
  const selectWorkspace=(key:string)=>{if(!workspaceTabs.some(b=>b.dataset.workspace===key))return;workspaceTabs.forEach(b=>{const active=b.dataset.workspace===key;b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});root.querySelectorAll<HTMLElement>('[data-workspace-panel]').forEach(panel=>panel.hidden=panel.dataset.workspacePanel!==key);onWorkspace(key);};
  const extraTabs=$('#acMoreTabs'),more=$<HTMLButtonElement>('#acToolsToggle');
  const setMore=(open:boolean)=>{
    if(!open&&extraTabs.querySelector('[aria-selected="true"]'))selectWorkspace('appearance');
    extraTabs.hidden=!open;
    more.setAttribute('aria-expanded',String(open));
    more.textContent=open?'Fewer tools':'More tools';
  };
  more.onclick=()=>setMore(extraTabs.hidden);
  workspaceTabs.forEach(b=>{
    b.onclick=()=>selectWorkspace(b.dataset.workspace!);
    b.onkeydown=e=>{
      const tabs=workspaceTabs.filter(tab=>!extraTabs.hidden||!extraTabs.contains(tab)),i=tabs.indexOf(b);
      const next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
      if(next<0)return;e.preventDefault();const tab=tabs[next];if(!tab||!tab.dataset.workspace)return;tab.focus();selectWorkspace(tab.dataset.workspace);
    };
  });
  const editor=$('#acWorkspace'),edit=$<HTMLButtonElement>('#acEdit');
  const setEditing=(open:boolean)=>{
    editor.hidden=!open;
    $('.ac-shell').dataset.editing=String(open);
    edit.setAttribute('aria-expanded',String(open));
    edit.textContent=open?'Full view':'Customize';
  };
  setEditing(!mobile||location.hash==='#elite');
  edit.onclick=()=>{
    setEditing(editor.hidden);
    if(mobile)$('.ac-stage').scrollIntoView({block:'start',behavior:'auto'});
    if(!editor.hidden)workspaceTabs.find(b=>b.getAttribute('aria-selected')==='true')?.focus({preventScroll:true});
  };
  editor.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!editor.hidden){setEditing(false);edit.focus({preventScroll:true});}
  });
  editor.querySelectorAll<HTMLDetailsElement>('details.ac-tool-fold,details.ac-picker').forEach(fold=>{
    fold.ontoggle=()=>{
      if(!fold.open)return;
      for(const other of fold.parentElement?.querySelectorAll<HTMLDetailsElement>(':scope > details.ac-tool-fold,:scope > details.ac-picker')??[]){
        if(other!==fold)other.open=false;
      }
    };
  });
  selectWorkspace(location.hash==='#elite'?'collections':'appearance');
  let canvas=$<HTMLCanvasElement>('#characterCanvas');const preview=$('#acConfigPreview'),orbitHint=$('#acOrbitHint');
  const name=$<HTMLInputElement>('#nameInput'),build=$<HTMLSelectElement>('#buildInput'),style=$<HTMLSelectElement>('#styleInput'),aura=$<HTMLSelectElement>('#auraInput');
  const saveButtons=['#acSaveEnter','#acSaveTop'].map(s=>$<HTMLButtonElement>(s));
  const editControls=[...root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('.ac-editor input,.ac-editor select:not(#acQuality):not(#acVisual):not(#acBehavior),[data-gender],[data-look-key],#randomize,#acRestoreWardrobe,[data-style],[data-archetype],[data-collection],[data-realism],[data-body-preset],[data-reset-sculpt],[data-studio-look]')];
  const start=$<HTMLButtonElement>('#acStartGraphics'),stop=$<HTMLButtonElement>('#acStopGraphics'),retry=$<HTMLButtonElement>('#acRetryIdentity');
  const motionControls=[...root.querySelectorAll<HTMLButtonElement>('[data-motion],[data-gesture],[data-routine],[data-view],[data-expression],[data-fit-view],#acQuality')];
  if(mobile){const detail=$<HTMLSelectElement>('#acQuality');const adaptive=detail.options[0],enhanced=detail.options[1];if(adaptive)adaptive.textContent=device.constrained?'Adaptive • low-memory fit / 480–640px':'Adaptive • up to 60k / dynamic resolution';if(enhanced){enhanced.disabled=device.constrained;enhanced.textContent=device.constrained?'Enhanced • unavailable in constrained mode':'Enhanced • up to 75k / dynamic resolution';}}
  const renderExperience=()=>{const value=getExperience();$<HTMLSelectElement>('#acVisual').value=value.visual;$<HTMLSelectElement>('#acBehavior').value=value.behavior;$('#acExperienceSummary').textContent=experienceLabel(value.visual,'avatar-characters');$('#acBehaviorGuide').textContent=value.behavior==='manual'?'You choose expressions and movement.':value.behavior==='contextual'?'Your explicit movement actions drive facial reactions.':'Choose a movement to see a reaction. Save Rich ID, then explore the district or worlds. Scripted guidance; no autonomous AI.';};
  $<HTMLSelectElement>('#acVisual').onchange=e=>setExperience({visual:(e.currentTarget as HTMLSelectElement).value as VisualMode});
  $<HTMLSelectElement>('#acBehavior').onchange=e=>setExperience({behavior:(e.currentTarget as HTMLSelectElement).value as BehaviorMode});
  const stopExperience=subscribeExperience(renderExperience);signal.addEventListener('abort',stopExperience,{once:true});renderExperience();
  const telemetry=window.setInterval(()=>{if(!current()||document.hidden||editor.hidden||$('#acWorkQuality').hidden)return;const fps=canvas.dataset.rbFps,res=canvas.dataset.rbResolution,scale=canvas.dataset.rbRenderScale;const text=graphics&&fps?(canvas.dataset.rbDeviceTier??'adaptive')+' · observed ~'+fps+' fps · '+res+' · '+scale+'% render scale · '+(canvas.dataset.rbDrawCalls??'—')+' draws · '+(canvas.dataset.rbTextures??'—')+' textures'+(canvas.dataset.rbAssetLoadMs?' · fit '+canvas.dataset.rbAssetLoadMs+' ms':''):'Render performance appears when 3D is active.';for(const el of root.querySelectorAll<HTMLElement>('#acQualityTelemetry'))if(el.textContent!==text)el.textContent=text;},1000);signal.addEventListener('abort',()=>clearInterval(telemetry),{once:true});
  mountPrivateReference($('#acTwinReference'),signal);
  let owned=new Set<string>(),ownershipReady=false,claiming=false;
  const ownershipSelection=()=>config.look.wardrobeMode==='mix'?'none':config.look.collection;
  const renderOwnership=()=>{const key=ownershipSelection();const has=owned.has('rb-elite-'+key);const claim=$<HTMLButtonElement>('#acClaim');claim.disabled=!ownershipReady||claiming||key==='none'||has||saving||reading;claim.textContent=has?'COLLECTION IN WARDROBE':'CLAIM SELECTED COLLECTION';$('#acOwnershipStatus').textContent=ownershipReady?owned.size+' free collections in your wardrobe'+(key==='none'?'':has?' · selected collection claimed':' · selected collection not claimed'): 'Ownership not verified. Refresh to retry.';};
  const refreshOwnership=async()=>{try{owned=await listEliteOwnership(user.id,signal);ownershipReady=true;}catch{ownershipReady=false;}if(current())renderOwnership();};
  $<HTMLButtonElement>('#acOwnershipRefresh').onclick=()=>void refreshOwnership();$<HTMLButtonElement>('#acClaim').onclick=async()=>{const key=ownershipSelection();if(claiming||!ownershipReady||key==='none')return;claiming=true;renderOwnership();try{owned=await claimFreeCollection(user.id,key,signal);}catch(e){ownershipReady=false;$('#acOwnershipStatus').textContent=e instanceof Error?e.message:'Claim failed';}finally{claiming=false;if(current())renderOwnership();}};
  const loadCollections=()=>{void refreshOwnership();void listVerifiedPurchases(signal).then(count=>{if(current())$('#acPurchaseStatus').textContent=count+' verified paid Elite purchases. Included collections remain free.';}).catch(()=>{if(current())$('#acPurchaseStatus').textContent='Purchase verification unavailable. No paid items are granted.';});};
  let designBusy=false;
  const renderDesignGallery=(data:{own:PublishedDesign|null;gallery:PublishedDesign[]})=>{if(!current())return;const list=$('#acDesignGallery');list.replaceChildren();if(data.own)$<HTMLInputElement>('#acDesignName').value=data.own.title;for(const item of data.gallery){const card=document.createElement('button');card.type='button';card.textContent=item.title+' · FREE FIT';card.onclick=()=>{if(saving||reading)return;config.look=applyDesign(config.look,item.recipe);changed();graphics?.face(false);if(!mobile&&!graphics&&!graphicsLoading)void enable();};list.append(card);}$('#acDesignStatus').textContent=(data.own?(data.own.published?'Your design is published. ':'Private draft saved. '):'No design saved. ')+data.gallery.length+' public free designs.';};
  const refreshDesigns=async()=>{try{renderDesignGallery(await readDesigns(user.id,signal));}catch(e){if(current())$('#acDesignStatus').textContent=e instanceof Error?e.message:'Exchange unavailable';}};
  const publishDesign=async(published:boolean)=>{if(config.look.wardrobeMode==='mix'){$('#acDesignStatus').textContent='Personal fits save to Rich ID. Switch to Outfits to share a Creator design.';return;}if(designBusy||saving||reading||!identityReady||assetState!=='ready'){ $('#acDesignStatus').textContent='Render the selected outfit before saving a design.';return;}designBusy=true;try{renderDesignGallery(await saveDesign(user.id,$<HTMLInputElement>('#acDesignName').value,config.look,published,signal));}catch(e){if(current())$('#acDesignStatus').textContent=e instanceof Error?e.message:'Design save failed';}finally{designBusy=false;}};
  $<HTMLButtonElement>('#acDesignDraft').onclick=()=>void publishDesign(false);$<HTMLButtonElement>('#acDesignPublic').onclick=()=>void publishDesign(true);$<HTMLButtonElement>('#acDesignRefresh').onclick=()=>void refreshDesigns();;
  const proposal=$<HTMLInputElement>('#acProposedPrice');const proposalStatus=$('#acProposalStatus');const proposalButton=$<HTMLButtonElement>('#acProposePrice');
  const formatProposal=(value:unknown)=>{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw Error('Invalid saved price proposal');return (value/100).toFixed(2);};
  const loadBusiness=()=>{void refreshDesigns();void readListingRequest(user.id,signal).then(v=>{if(current()&&v){proposal.value=formatProposal(v.proposed_price_cents);proposalStatus.textContent='Private price proposal saved. Not for sale.';}}).catch(()=>{if(current())proposalStatus.textContent='Price proposal unavailable.';});};
  const loadedWorkspaces=new Set<string>();onWorkspace=key=>{if(loadedWorkspaces.has(key))return;loadedWorkspaces.add(key);if(key==='business')loadBusiness();};onWorkspace(location.hash==='#elite'?'collections':'appearance');const ownershipDetails=$<HTMLDetailsElement>('#acWardrobeOwnership');ownershipDetails.addEventListener('toggle',()=>{if(ownershipDetails.open&&!loadedWorkspaces.has('wardrobe-ownership')){loadedWorkspaces.add('wardrobe-ownership');loadCollections();}},{signal});
  proposalButton.onclick=async()=>{if(proposalButton.disabled||saving||reading||!identityReady)return;proposalButton.disabled=true;try{const v=await saveListingRequest(user.id,proposal.value,signal);if(current())proposalStatus.textContent='Verified private proposal: '+formatProposal(v.proposed_price_cents)+' USD. Not for sale.';}catch(e){if(current())proposalStatus.textContent=e instanceof Error?e.message:'Proposal failed';}finally{if(current())proposalButton.disabled=false;}};
  const report=(s:string)=>{$('#acSyncStatus').textContent=s;};
  const visualReport=(s:string)=>{$('#acGraphicsStatus').textContent=s;};
  const detailedFitActive=()=>config.look.wardrobeMode==='mix'||config.look.hair==='wave-crop'||config.look.wristwear!=='none'||config.look.mantle!=='none'||config.look.regalia!=='none'||config.look.signature!=='none'||config.look.wings!=='none'||config.look.surfaceDetail!=='natural'||designerActive(config.look)||config.look.evolution!=='none'||config.look.collection!=='none'||config.look.facialHair!=='none'||config.look.earrings!=='none'||config.look.tattooArt!=='none'||config.look.presence!=='natural'||config.look.eliteJewelry!=='collection'||config.look.identityMode!=='human';
  const setTimeline=(steps:ReturnType<typeof normalizeTimeline>)=>{config.timeline=normalizeTimeline(steps);config.routine=config.timeline.map(x=>x.clip);dirty=true;root.dataset.rbIdentitySync='dirty';report('Unsaved motion timeline • save to Rich ID');controls();};
  const renderSequence=()=>{const seq=normalizeTimeline(config.timeline,config.routine);const list=$<HTMLOListElement>('#acSequence');list.replaceChildren();seq.forEach((step,i)=>{const row=document.createElement('li');const name=document.createElement('span');name.textContent=(i+1)+'. '+step.clip;row.append(name);for(const [label,delta] of [['↑',-1],['↓',1],['Remove',0]] as const){const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.disabled=saving||reading||(delta!==0&&(i+delta<0||i+delta>=seq.length));btn.onclick=()=>{if(saving||reading)return;const next=seq.slice();if(delta===0)next.splice(i,1);else {const a=next[i],b=next[i+delta];if(!a||!b)return;next[i]=b;next[i+delta]=a;}setTimeline(next);};row.append(btn);}const fields=document.createElement('div');fields.className='ac-step-settings';for(const [key,values,caption] of [['speed',[.5,.75,1,1.25,1.5],'Speed'],['blend',[.05,.2,.35,.5,.65],'Blend (s)']] as const){const label=document.createElement('label');label.textContent=caption;const input=document.createElement('select');for(const v of values){const opt=document.createElement('option');opt.value=String(v);opt.textContent=String(v)+(key==='speed'?'×':'s');input.append(opt);}input.value=String(step[key]);input.disabled=saving||reading;input.onchange=()=>{const next=seq.map((x,j)=>j===i?{...x,[key]:Number(input.value)}:x);setTimeline(next);};label.append(input);fields.append(label);}row.append(fields);list.append(row);});$<HTMLButtonElement>('#acAddMotion').disabled=saving||reading||seq.length>=12;$<HTMLButtonElement>('#acClearSequence').disabled=saving||reading||!seq.length;$<HTMLButtonElement>('#acPlaySequence').disabled=!graphics||!graphicsFrame||assetState!=='ready'||!seq.length;$('#acSequenceStatus').textContent=seq.length+' / 12 clips · Save to Rich ID to retain your timeline.';};
  const requiresVerifiedFit=()=>detailedFitActive()||SCULPT_FIELDS.some(key=>config.look[key]!=='0');
  const compatible=()=>!requiresVerifiedFit()||!!hdRecipe(config.gender,config.look,config.build).params;
  const controls=()=>{for(const b of saveButtons)b.disabled=saving||reading||!identityReady||assetState==='loading'||assetState==='error'||(requiresVerifiedFit()&&assetState!=='ready')||!compatible();for(const e of editControls)e.disabled=saving||reading;retry.disabled=reading||saving;retry.hidden=identityReady||reading;start.disabled=graphicsLoading||!!graphics;start.hidden=!!graphics||graphicsLoading;stop.hidden=!graphics&&!graphicsLoading;stop.disabled=!graphics&&!graphicsLoading;root.querySelector<HTMLAnchorElement>('.ac-direct-lobby')!.hidden=dirty||!identityReady;$('#acJourneyLinks').hidden=dirty||saving||!identityReady;for(const b of motionControls)b.disabled=!graphics||!graphicsFrame||assetState!=='ready';$('#acRetryAssets').hidden=assetState!=='error';renderOwnership();renderSequence();};
  const renderConfig=()=>{
    $('#acPreviewName').textContent=config.name;
    const mixed=config.look.wardrobeMode==='mix';
    const fitName=mixed?label(config.look.fitTop)+' / '+label(config.look.fitBottom):designerActive(config.look)?'Custom design':ELITE_COLLECTIONS[config.look.collection as keyof typeof ELITE_COLLECTIONS]?.title??label(config.look.outfit);
    $('#acPreviewDetails').textContent=[fitName,label(config.look.hair)].join(' · ');
    const skin:Record<string,string>={ebony:'#422b23',brown:'#8b583b',caramel:'#ad7653',olive:'#bd9c72',deep:'#754631',warm:'#ad7352',tan:'#c88f68',light:'#e5b294'},clothes:Record<string,string>={emerald:'#285b48',onyx:'#20252a',gold:'#ae803b',ice:'#587f91'};
    $('#acPreviewSwatches').innerHTML=`<i style="background:${skin[config.look.skin]}"></i><i style="background:${clothes[config.look.color]}"></i>`;
    name.value=config.name;build.value=config.build;style.value=config.style;aura.value=config.aura;
    const custom=!mixed&&designerActive(config.look),layered=custom||(!mixed&&config.look.collection!=='none');const collectionTitle=config.look.collection==='none'?'':ELITE_COLLECTIONS[config.look.collection as keyof typeof ELITE_COLLECTIONS]?.title??'';$('#acWardrobeCurrent').textContent='Wearing: '+(mixed?fitName:custom?'Custom design'+(collectionTitle?' · '+collectionTitle:''):layered?collectionTitle:label(config.look.outfit));for(const field of root.querySelectorAll<HTMLElement>('[data-option-field="shoes"],[data-option-field="designerFootwear"]'))field.hidden=field.dataset.optionField==='shoes'?layered||mixed:!layered;
    root.querySelectorAll<HTMLButtonElement>('[data-look-key]').forEach(e=>{const selected=!((layered||mixed)&&e.dataset.lookKey==='outfit')&&config.look[e.dataset.lookKey as keyof CharacterLook]===e.dataset.lookValue;e.classList.toggle('active',selected);e.setAttribute('aria-pressed',String(selected));});
    root.querySelectorAll<HTMLButtonElement>('[data-studio-look]').forEach(b=>{
      const fit=studioLookPatch(b.dataset.studioLook??'');
      b.setAttribute('aria-pressed',String(!!fit&&Object.entries(fit).every(([key,value])=>config.look[key as keyof CharacterLook]===value)));
    });
    root.querySelectorAll<HTMLButtonElement>('[data-realism]').forEach(b=>{const selected=b.dataset.realism===config.look.identityMode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
    root.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach(e=>e.classList.toggle('active',e.dataset.gender===config.gender));
    root.querySelectorAll<HTMLButtonElement>('[data-style]').forEach(b=>{const selected=b.dataset.style===config.style;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
    root.querySelectorAll<HTMLInputElement>('[data-sculpt]').forEach(el=>{el.value=config.look[el.dataset.sculpt as keyof CharacterLook];const out=root.querySelector<HTMLOutputElement>('[data-sculpt-readout="'+el.dataset.sculpt+'"]');if(out)out.value=el.value;});
    const compatibility=hdRecipe(config.gender,config.look,config.build);$('#acCompatibility').textContent=requiresVerifiedFit()&&!compatibility.params?'Detailed fit blocked: '+compatibility.unsupported.join(', ')+'. Choose compatible options before saving or rendering.':requiresVerifiedFit()?'Detailed appearance: verify the current 3D fit before saving.':'';$('#acEliteStatus').textContent=detailedFitActive()?(compatibility.params?'Selected appearance compatible • render before saving':'Selected appearance requires compatible choices: '+compatibility.unsupported.join(', ')):'Choose a signature collection or customize individual details.';
    root.querySelectorAll<HTMLButtonElement>('[data-collection]').forEach(b=>{b.setAttribute('aria-pressed',String(!mixed&&!custom&&b.dataset.collection===config.look.collection));b.classList.toggle('active',!mixed&&!custom&&b.dataset.collection===config.look.collection);});graphics?.update(config);renderOwnership();
  };
  $<HTMLButtonElement>('#acRestoreWardrobe').onclick=()=>{
    const saved=savedCharacter(identity).look;
    config.look=normalizeLook({...config.look,...Object.fromEntries(WARDROBE_RESTORE.map(key=>[key,saved[key]]))});changed();graphics?.face(false);
  };
  const changed=()=>{dirty=true;root.dataset.rbIdentitySync='dirty';report(identityReady?'Unsaved changes • save to Rich ID':'Unsaved configuration • reconnect Rich ID to save');renderConfig();controls();};
  const read=async()=>{
    if(reading||saving)return;reading=true;controls();report('Reading Rich ID…');
    try{identity=await readCharacterIdentity(user.id,signal);if(!current())return;identityReady=true;if(!dirty){config=savedCharacter(identity);dirty=!hasSavedOriginal(identity);renderConfig();}$('#acIdentityName').textContent=identity.profile.display_name??identity.profile.username??config.name;root.dataset.rbStudioIdentity='loaded';report(dirty?'Ready to save configuration':'Saved character loaded');}
    catch(error){if(current()){identityReady=false;root.dataset.rbStudioIdentity='unavailable';report(error instanceof Error?error.message:'Identity read failed');}}
    finally{reading=false;if(current())controls();}
  };
  const save=async(enter=false)=>{
    if(!identityReady||reading||saving||assetState==='loading'||assetState==='error'||(requiresVerifiedFit()&&assetState!=='ready')||!compatible())return;saving=true;controls();report('Saving character to Rich ID…');
    try{identity=await saveCharacterIdentity(user.id,{...config,look:{...config.look}},identity);if(!current())return;dirty=false;root.dataset.rbIdentitySync='verified';report('VERIFIED • Rich ID, character and loadout match');publishSectionUpdate('avatar-characters');if(enter)location.assign('/avatar.html?district=personal');}
    catch(error){if(current()){root.dataset.rbIdentitySync='failed';report(error instanceof Error?error.message:'Save failed');}}
    finally{saving=false;if(current())controls();}
  };
  let stillURL='';const stillLink=$<HTMLAnchorElement>('#acStillLink');const clearStill=()=>{if(stillURL)URL.revokeObjectURL(stillURL);stillURL='';stillLink.hidden=true;stillLink.removeAttribute('href');};signal.addEventListener('abort',clearStill,{once:true});
  $<HTMLSelectElement>('#acShot').onchange=e=>{const shot=(e.currentTarget as HTMLSelectElement).value as 'portrait'|'full'|'orbit';graphics?.shot(shot);canvas.scrollIntoView({block:'center'});};
  $<HTMLSelectElement>('#acLighting').onchange=e=>{graphics?.lighting((e.currentTarget as HTMLSelectElement).value as 'studio'|'warm'|'night');canvas.scrollIntoView({block:'center'});};
  $<HTMLButtonElement>('#acStill').onclick=async()=>{if(!graphics||assetState!=='ready'){$('#acStillStatus').textContent='Enable 3D and wait for the fit.';return;}try{const blob=await graphics.still();if(!current())return;clearStill();stillURL=URL.createObjectURL(blob);stillLink.href=stillURL;stillLink.download='rich-bizness-frame.png';stillLink.hidden=false;$('#acStillStatus').textContent='PNG ready — local only.';}catch(e){if(current())$('#acStillStatus').textContent=e instanceof Error?e.message:'Frame export failed';}};
  const capture=mountPerformanceCapture(root,()=>canvas,()=>!!graphics&&graphicsFrame&&assetState==='ready',signal);
  const pause=(reason='Graphics paused • configuration remains editable')=>{
    capture.finish();graphicsGeneration++;$<HTMLSelectElement>('#acQuality').value='auto';root.querySelectorAll<HTMLButtonElement>('[data-expression]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.expression==='neutral')));$<HTMLSelectElement>('#acShot').value='full';$<HTMLSelectElement>('#acLighting').value='studio';graphicsLoading=false;graphicsFrame=false;assetState='paused';graphics?.dispose();graphics=null;const replacement=document.createElement('canvas');replacement.id='characterCanvas';replacement.hidden=true;replacement.dataset.rbRenderState='paused';canvas.replaceWith(replacement);canvas=replacement;preview.hidden=false;orbitHint.hidden=true;visualReport(reason);controls();
  };
  const enable=async()=>{
    if(graphics||graphicsLoading)return;const generation=++graphicsGeneration;graphicsLoading=true;graphicsFrame=false;assetState='loading';controls();visualReport('Loading textured human mesh and fitted wardrobe…');
    try{const {createStudioGraphics}=await import('./avatar.graphics');if(!current()||generation!==graphicsGeneration)return;canvas.hidden=false;
      graphics=createStudioGraphics(canvas,config,()=>{if(current()&&generation===graphicsGeneration&&!graphicsFrame){graphicsFrame=true;preview.hidden=true;orbitHint.hidden=false;canvas.dataset.rbRenderState='frame-rendered';controls();}},reason=>{if(current()&&generation===graphicsGeneration)queueMicrotask(()=>{if(current()&&generation===graphicsGeneration)pause('3D stopped: '+reason+'. Your Rich ID is still available.');});},(state,message)=>{if(current()&&generation===graphicsGeneration){assetState=state;canvas.dataset.rbAssetState=state;visualReport(state==='ready'?(message.includes('safe fallback')?message:'3D fit ready'):message);controls();}});
    }catch(error){if(current()&&generation===graphicsGeneration)pause('3D unavailable: '+(error instanceof Error?error.message:'graphics startup failed')+'. You can still save.');}
    finally{if(generation===graphicsGeneration){graphicsLoading=false;controls();}}
  };
  const showLivePreview=()=>{if(!mobile&&graphics)canvas.parentElement?.scrollIntoView({block:'center',behavior:'auto'});};
  const showFittingPreview=()=>{
    const viewport=$('#acViewport'),rect=viewport.getBoundingClientRect();
    const visibleHeight=Math.max(0,Math.min(window.innerHeight,rect.bottom)-Math.max(0,rect.top));
    if(visibleHeight<rect.height*.5)viewport.scrollIntoView({block:'center',behavior:'instant'});
  };
  const wardrobeTabs=[...root.querySelectorAll<HTMLButtonElement>('[data-wardrobe-tab]')];
  const setWardrobeTab=(active:WardrobeTab)=>{
    for(const tab of wardrobeTabs){const selected=tab.dataset.wardrobeTab===active;tab.tabIndex=selected?0:-1;tab.setAttribute('aria-selected',String(selected));}
    for(const panel of root.querySelectorAll<HTMLElement>('[data-wardrobe-panel]'))panel.hidden=panel.dataset.wardrobePanel!==active;
  };
  wardrobeTabs.forEach((tab,i)=>{
    tab.onclick=()=>setWardrobeTab(tab.dataset.wardrobeTab as WardrobeTab);
    tab.onkeydown=e=>{
      const index=e.key==='ArrowRight'?(i+1)%wardrobeTabs.length:e.key==='ArrowLeft'?(i+wardrobeTabs.length-1)%wardrobeTabs.length:e.key==='Home'?0:e.key==='End'?wardrobeTabs.length-1:-1;
      const next=wardrobeTabs[index];if(!next)return;e.preventDefault();setWardrobeTab(next.dataset.wardrobeTab as WardrobeTab);next.focus();
    };
  });
  const portraitFold=$<HTMLDetailsElement>('#acFaceStudio');
  const portraitButton=$<HTMLButtonElement>('#acPortraitView');
  const faceTabs=[...portraitFold.querySelectorAll<HTMLButtonElement>('[data-face-tab]')];
  const focusPortrait=()=>graphics?.face(true);
  const selectFace=(active:HTMLButtonElement)=>{
    for(const tab of faceTabs){const selected=tab===active;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;}
    for(const panel of portraitFold.querySelectorAll<HTMLElement>('[data-face-panel]'))panel.hidden=panel.dataset.facePanel!==active.dataset.faceTab;
    focusPortrait();
  };
  faceTabs.forEach((tab,i)=>{
    tab.onclick=()=>selectFace(tab);
    tab.onkeydown=e=>{
      const target=e.key==='ArrowRight'?(i+1)%faceTabs.length:e.key==='ArrowLeft'?(i+faceTabs.length-1)%faceTabs.length:e.key==='Home'?0:e.key==='End'?faceTabs.length-1:-1;
      if(target<0)return;
      e.preventDefault();const next=faceTabs[target];if(!next)return;selectFace(next);next.focus();
    };
  });
  portraitFold.addEventListener('toggle',()=>{if(portraitFold.open)focusPortrait();},{signal});
  portraitButton.onclick=async()=>{
    if(!graphics&&!graphicsLoading)await enable();
    if(!current())return;
    focusPortrait();showFittingPreview();
  };
  const fitOccasions:Readonly<Record<string,string>>={'money-road':'street','court-royal':'street','night-shift':'night','after-hours':'night','rooftop':'social','velvet-hour':'social','studio-executive':'social'};
  const occasion=$<HTMLSelectElement>('#acLookOccasion');
  occasion.addEventListener('change',()=>{
    let shown=0;
    for(const button of root.querySelectorAll<HTMLButtonElement>('[data-studio-look]')){
      const visible=occasion.value==='all'||fitOccasions[button.dataset.studioLook??'']===occasion.value;
      button.hidden=!visible;if(visible)shown++;
    }
    $('#acLookCount').textContent=shown+' '+(shown===1?'look':'looks');
  },{signal});
  root.querySelectorAll<HTMLButtonElement>('[data-studio-look]').forEach(b=>b.onclick=()=>{
    if(saving||reading)return;
    const fit=studioLookPatch(b.dataset.studioLook??'');if(!fit)return;
    config.look=normalizeLook({...config.look,...fit});changed();graphics?.face(false);
    if(!graphics&&!graphicsLoading)void enable();
    $('#acFitCheckStatus').textContent='Outfit applied to your draft. Save only if you want to keep it.';
    showFittingPreview();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-fit-view]').forEach(b=>b.onclick=()=>{
    const mode=b.dataset.fitView as StudioFitView;
    if(!graphics?.fitView(mode))return;
    $('#acFitCheckStatus').textContent=mode==='walk'?'Walk test playing. Nothing is saved.':b.textContent+' view. Nothing is saved.';
    showFittingPreview();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-expression]').forEach(b=>b.onclick=()=>{root.querySelectorAll<HTMLButtonElement>('[data-expression]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));graphics?.expression(b.dataset.expression as AvatarExpression,Number($<HTMLInputElement>('#acExpressionStrength').value));showLivePreview();});
  $<HTMLInputElement>('#acExpressionStrength').oninput=()=>{const active=root.querySelector<HTMLButtonElement>('[data-expression][aria-pressed="true"]');if(active)graphics?.expression(active.dataset.expression as AvatarExpression,Number($<HTMLInputElement>('#acExpressionStrength').value));};
  $<HTMLSelectElement>('#acQuality').onchange=e=>{const value=(e.currentTarget as HTMLSelectElement).value==='detail'?'detail':'auto';graphics?.quality(value);showLivePreview();};
  root.querySelectorAll<HTMLInputElement>('[data-sculpt]').forEach(el=>{el.oninput=()=>{const out=root.querySelector<HTMLOutputElement>('[data-sculpt-readout="'+el.dataset.sculpt+'"]');if(out)out.value=el.value;};el.onchange=()=>{config.look=normalizeLook({...config.look,[el.dataset.sculpt!]:el.value});changed();graphics?.face(!BODY_FIELDS.has(el.dataset.sculpt??''));};});
  $<HTMLButtonElement>('#acRetryAssets').onclick=()=>graphics?.update(config,true);start.onclick=()=>void enable();stop.onclick=()=>pause();retry.onclick=()=>void read();
  saveButtons.forEach(b=>b.onclick=()=>void save(b.id==='acSaveEnter'));
  name.oninput=()=>{config.name=name.value;dirty=true;$('#acPreviewName').textContent=name.value;report(identityReady?'Unsaved changes • save to Rich ID':'Reconnect Rich ID to save');controls();};
  build.onchange=()=>{config.build=build.value;changed();};style.onchange=()=>{config.style=style.value;config.look=normalizeLook({...config.look,...presets[style.value],wardrobeMode:'outfits',collection:'none',designerCut:'collection',designerPalette:'collection',designerAccent:'collection',designerFootwear:'collection'});changed();};aura.onchange=()=>{config.aura=aura.value;changed();};
  root.querySelectorAll<HTMLButtonElement>('[data-realism]').forEach(b=>b.onclick=()=>{config.look=normalizeLook({...config.look,identityMode:b.dataset.realism});changed();graphics?.face(true);});
  root.querySelectorAll<HTMLButtonElement>('[data-body-preset]').forEach(b=>b.onclick=()=>{const next=bodyPreset(config.look,b.dataset.bodyPreset as keyof typeof BODY_PRESETS);config.look=next.look;config.build=next.build;changed();graphics?.face(false);});
  root.querySelectorAll<HTMLButtonElement>('[data-reset-sculpt]').forEach(b=>b.onclick=()=>{const fields=b.dataset.resetSculpt?.split(',')??[],first=fields[0];if(!first)return;config.look=resetSculpt(config.look,fields);changed();graphics?.face(!BODY_FIELDS.has(first));});
  root.querySelectorAll<HTMLButtonElement>('[data-archetype]').forEach(b=>b.onclick=()=>{const key=b.dataset.archetype!;config.look=normalizeLook({...config.look,...archetypes[key]});if(key==='Titan')config.build='heroic';changed();graphics?.face(key!=='Titan');});
  root.querySelectorAll<HTMLButtonElement>('[data-collection]').forEach(b=>b.onclick=()=>{config.look=normalizeLook({...config.look,wardrobeMode:'outfits',collection:b.dataset.collection,designerCut:'collection',designerPalette:'collection',designerAccent:'collection',designerFootwear:'collection'});changed();graphics?.face(false);if(!graphics&&!graphicsLoading)void enable();showFittingPreview();});
  root.querySelectorAll<HTMLButtonElement>('[data-style]').forEach(b=>b.onclick=()=>{const key=b.dataset.style!;config.style=key;config.look=normalizeLook({...config.look,...presets[key],wardrobeMode:'outfits',collection:'none',designerCut:'collection',designerPalette:'collection',designerAccent:'collection',designerFootwear:'collection'});changed();graphics?.face(false);});
  root.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach(b=>b.onclick=()=>{config.gender=b.dataset.gender==='girl'?'girl':'boy';changed();});
  root.querySelectorAll<HTMLButtonElement>('[data-look-key]').forEach(e=>e.onclick=()=>{config.look=normalizeLook({...config.look,...(e.dataset.lookKey==='outfit'?{wardrobeMode:'outfits',collection:'none',designerCut:'collection',designerPalette:'collection',designerAccent:'collection',designerFootwear:'collection'}:{}),...(e.dataset.lookKey?.startsWith('fit')?{wardrobeMode:'mix'}:{}),...(e.dataset.lookKey?.startsWith('designer')?{wardrobeMode:'outfits'}:{}),[e.dataset.lookKey!]:e.dataset.lookValue});changed();if(e.dataset.lookKey?.startsWith('fit')||e.dataset.lookKey==='wardrobeMode'){graphics?.face(['fitEyewear','fitNeck'].includes(e.dataset.lookKey??''));return;}if(['face','jaw','nose','mouth','eyeShape','brows','browStyle','eyes','hair','hairColor','facialHair','skin','skinFinish','surfaceDetail','maturity','hat','earrings'].includes(e.dataset.lookKey??''))graphics?.face(true);else if(['height','weight','stance','outfit','shoes','wristwear','designerCut','designerPalette','designerAccent','designerFootwear','evolution','tattooArt','presence','eliteJewelry','signature','wings','regalia','mantle'].includes(e.dataset.lookKey??''))graphics?.face(false);});
  $<HTMLButtonElement>('#randomize').onclick=()=>{let candidate={...config.look};for(const key of ['skin','skinFinish','maturity','hair','hairColor','face','jaw','nose','mouth','eyeShape','eyes','brows','browStyle','height','weight','stance'] as const){const values=[...CHARACTER_OPTIONS[key]].filter(value=>!!hdRecipe(config.gender,{...candidate,[key]:value},config.build).params);if(values.length)candidate=normalizeLook({...candidate,[key]:values[Math.floor(Math.random()*values.length)]});}config.look=normalizeLook(candidate);changed();};
  $<HTMLButtonElement>('#acAddMotion').onclick=()=>{setTimeline(normalizeTimeline([...normalizeTimeline(config.timeline,config.routine),$<HTMLSelectElement>('#acMotionPick').value]));};$<HTMLButtonElement>('#acClearSequence').onclick=()=>{setTimeline([]);};$<HTMLButtonElement>('#acPlaySequence').onclick=()=>{const played=graphics?.routine(normalizeTimeline(config.timeline,config.routine));$('#acSequenceStatus').textContent=played?'Playing personal routine':'Start 3D before playing.';if(played)canvas.parentElement?.scrollIntoView({block:'center'});};
  root.querySelectorAll<HTMLButtonElement>('[data-routine]').forEach(b=>b.onclick=()=>{const key=b.dataset.routine as keyof typeof MOTION_ROUTINES;const played=graphics?.routine(MOTION_ROUTINES[key]);visualReport(played?'Playing '+key+' routine':'Routine requires HD rig');if(played)showLivePreview();});
  root.querySelectorAll<HTMLButtonElement>('[data-gesture]').forEach(b=>b.onclick=()=>{const available=graphics?.gesture(b.dataset.gesture!);if(available){visualReport('Gesture: '+b.dataset.gesture);showLivePreview();}else visualReport('This gesture is not available for the current rig.');});
  root.querySelectorAll<HTMLButtonElement>('[data-motion]').forEach(b=>b.onclick=()=>{graphics?.motion(b.dataset.motion as AvatarMotion);visualReport('Motion: '+b.dataset.motion);showLivePreview();});
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.onclick=()=>{switch(b.dataset.view){case 'front':graphics?.reset();break;case 'back':graphics?.reset();graphics?.rotate(Math.PI);break;case 'out':graphics?.zoom(-.15);break;case 'in':graphics?.zoom(.15);break;case 'face':graphics?.face(true);break;case 'body':graphics?.face(false);break;case 'reset':graphics?.reset();break;}});
  root.querySelector<HTMLAnchorElement>('.ac-direct-lobby')!.onclick=e=>{if(dirty||saving){e.preventDefault();report('Unsaved configuration. Use SAVE & ENTER.');}};
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();},{signal});
  renderConfig();controls();await read();
  if(current()&&identityReady&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden)void enable();
}
