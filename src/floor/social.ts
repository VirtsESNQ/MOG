import {floorSave,keep} from './save';
import {change,memOf,smallTalk,marketTalk,statsTalk,type Staff,type Facts} from './staff';
export const jobs=[
 {title:'Morning rounds',steps:['bar','desk','markets'],reward:150},
 {title:'Scout the club',steps:['chess','pool','poker'],reward:225},
 {title:'News run',steps:['news','broadcast','trades','equity'],reward:300}
];
export function jobText(){
 const j=floorSave().errand;
 if(!j)return 'Ask a colleague for a task';
 const spec=jobs[j.id]!;
 return spec.title+' · '+j.owner+' · '+(j.step===spec.steps.length?'Return to '+j.owner:spec.steps[j.step]+' next · '+j.step+'/'+spec.steps.length);
}
export function reach(place:string){
 const j=floorSave().errand;if(!j||jobs[j.id]?.steps[j.step]!==place)return '';
 keep(s=>s.errand!.step++);return jobText();
}
export function errand(name:string){
 const j=floorSave().errand;
 if(j){
   const spec=jobs[j.id]!;
   if(j.owner!==name||j.step!==spec.steps.length)return jobText();
   keep(s=>{s.cash+=spec.reward;s.best.errands=(s.best.errands??0)+1;delete s.errand;});
   change(name,m=>{m.rel+=1;m.last=spec.title;});
   return 'Good work. '+spec.reward+' chips for the run.';
 }
 keep(s=>s.errand={owner:name,id:(s.best.errands??0)%jobs.length,step:0});return jobText();
}
export function chat(person:Staff,f:Facts,line:string){
 const m=memOf(person.n),q=line.trim().toLowerCase();
 const nick=line.trim().match(/^(?:call me|my name is|ich heiße|nenn mich)\s+([\p{L} -]{1,28})$/iu)?.[1];
 if(nick){change(person.n,x=>x.nick=nick);return 'Good to meet you, '+nick+'.';}
 const prefix=m.nick?m.nick+', ':'';
 if(/(?:my name|ich hei|mein name|remember)/i.test(q))return m.nick?'You told me to call you '+m.nick+'.':'What should I call you? Try “Call me …”.';
 if(/work for me|task|mission|auftrag|aufgabe/.test(q))return errand(person.n);
 if(/market|price|quote|kurs|markt|nasdaq/.test(q))return marketTalk(person,f);
 if(/performance|profit|p&l|trades|verlust|gewinn/.test(q))return statsTalk(person,f);
 if(/friend|relationship|freun|like me/.test(q))return prefix+(m.rel>=2?'I trust you.':m.rel<0?'Give me a little space.':'We are still getting to know each other.')+' We have talked '+m.talks+' times.';
 if(/sorry|tut mir leid|entschuldig/.test(q)){change(person.n,x=>{if(x.rel<0&&x.last!=='apology')x.rel+=1;x.last='apology';});return 'Thanks for saying that.';}
 if(/joke|witz/.test(q))return person.joke;
 if(/your job|your role|beruf|wer bist/.test(q))return 'I am '+person.n+', the '+person.role.toLowerCase()+'.';
 if(/hello|hallo|hey|^hi\b|how are|wie geht/.test(q))return prefix+smallTalk(person,m.talks);
 return 'I can talk about the market, your results, our friendship or a task. Ask for a joke if you need a break.';
}
