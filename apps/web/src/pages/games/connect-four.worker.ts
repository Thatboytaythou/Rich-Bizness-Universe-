import {chooseColumn,chooseExtreme,AI_DEPTH,arenaOf,type Difficulty,type Position} from './connect-four.engine';
self.onmessage=(event:MessageEvent<{position:Position;difficulty:Difficulty;epoch:number}>)=>{
 const {position,difficulty,epoch}=event.data;
 const action=arenaOf(position)==='extreme'?chooseExtreme(position,difficulty):{technique:'drop',column:chooseColumn(position.board,AI_DEPTH[difficulty])};
 self.postMessage({action,epoch});
};
