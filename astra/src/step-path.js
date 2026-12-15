// ME2.5 authored contact-to-contact foot trajectories. Pure, deterministic, normalized time.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function stepWindow(t,contact,leg,options={}){
 const c=clamp(contact),out=t<=c,u=out?(c?t/c:1):(c<1?(t-c)/(1-c):1);
 const first=(leg===0)===(options.rightFirst===true);
 const leading=out?first:!first,overlap=options.overlap??.15;
 const start=leading?0: .5-overlap,end=leading ? .5+overlap : 1;
 const phase=clamp((u-start)/(end-start));
 return {out,phase,progress:smooth(phase),lift:Math.sin(Math.PI*phase)**2,planted:phase===0||phase===1};
}
export function stepTarget(t,contact,leg,anchors,options={}){
 const w=stepWindow(t,contact,leg,options),a=anchors[w.out?0:1],b=anchors[w.out?1:2];
 const p=a.map((v,i)=>v+(b[i]-v)*w.progress);
 p[1]+=(options.lift??.065)*w.lift;
 return {position:p,planted:w.planted};
}
