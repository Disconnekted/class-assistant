// What some words mean to the app, whichever part of it understands them. For the tests.
const i = (name) => import(`../src/renderer/${name}.mjs`);
const [{readFollowWish},{readAloudWish},{wantsHelp},{readWarmUp,readWarmTalk},{readBreak},{readActivity,splitActivities,readCardTalk},{readScreen},{readHideMarks},{readTimer},{readBoardTalk},{readPrepWish},{parseInstruction},{readSwap}]=await Promise.all(['follow','reader','help','warmup-talk','word-break','activity-talk','screen','hide-marks','timer','board-talk','prep','command','photo-talk'].map(i));
export function meaning(t,st={}){
 const isI=(w)=>parseInstruction(w,{spoken:true}).commands.some(c=>c.action!=='ignore');
 let m;
 if(readFollowWish(t))return 'follow:'+readFollowWish(t);
 if(wantsHelp(t))return 'help';
 if(readWarmUp(t))return 'warm:'+readWarmUp(t);
 if(st.warm&&(m=readWarmTalk(t)))return 'warmtalk:'+m.do;
 if((m=readBreak(t)))return 'break:'+m.word;
 if(splitActivities(t))return 'split:'+splitActivities(t).map(x=>meaning(x,st)).join('+');
 if((m=readActivity(t)))return 'act:'+JSON.stringify(m);
 if(st.card&&(m=readCardTalk(t,{choices:true})))return 'card:'+JSON.stringify(m);
 if((m=readScreen(t,{hidden:!!st.hidden})))return 'screen:'+m;
 if((m=readHideMarks(t,{hidden:st.hm?'all':null,board:!!st.board})))return 'marks:'+JSON.stringify(m);
 if((m=readTimer(t,{running:!!st.timer})))return 'timer:'+JSON.stringify(m);
 if((m=readBoardTalk(t,{open:!!st.board,map:!!st.board,photos:!!st.board,busy:!!st.busy,finished:!!st.fin,spoken:true,isInstruction:isI,has:w=>/^(the )?(habitat|food)$/i.test(w.trim()),named:w=>/^(the )?(habitat|food)$/i.test(w.trim())})))return 'board:'+JSON.stringify(m);
 if(readPrepWish(t))return 'prep';
 if((m=readAloudWish(t)))return 'aloud:'+m;
 const c=parseInstruction(t,{spoken:true}).commands.map(({readings,about,...x})=>({...x,...(readings&&{r:readings[0]?.target})}));
 return c.length?'do:'+JSON.stringify(c):'-';
}
