// The wallet: one character, drawn in code. Moods are joy, side, sob and shut.
const Pet = (() => {
const N='#141d4d',P='#ff8fb4',D='#ef6c99',L='#8fc4ff';
const limb=(d,c=P)=>`<path d="${d}" fill="none" stroke="${N}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="8.500" stroke-linecap="round" stroke-linejoin="round"/>`;
const shoe=(x,y,f=1)=>`<path transform="translate(${x} ${y}) scale(${f} 1)" d="M-9-9h15c2 7 17 5 17 15H-9z" fill="#ffcf33" stroke="${N}" stroke-width="4.500" stroke-linejoin="round"/>`;
const S=`stroke="${N}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
const EYE={
 sob:x=>`<ellipse cx="${x}" cy="118" rx="17" ry="20" fill="#fff" ${S}/><circle cx="${x}" cy="120" r="12" fill="${N}"/><circle cx="${x-4}" cy="114" r="4.500" fill="#fff"/><circle cx="${x+5}" cy="124" r="2.500" fill="#fff"/><path d="M${x-14} 128q14 8 28 0q-3 10-14 10t-14-10z" fill="${L}"/>`,
 joy:x=>`<path d="M${x-14} 121q14-19 28 0" fill="none" ${S} />`,
 side:x=>`<ellipse cx="${x}" cy="118" rx="16" ry="18" fill="#fff" ${S}/><circle cx="${x+6}" cy="121" r="9" fill="${N}"/><path d="M${x-17} 111q17-9 34 0v-14h-34z" fill="${P}"/><path d="M${x-17} 111h34" ${S}/>`,
 shut:x=>`<path d="M${x-13} 111l19 8-19 8" transform="${x>110?`rotate(180 ${x-1} 119)`:''}" fill="none" ${S}/>`};
const MOUTH={sob:`<path d="M96 158q14-15 28 0" fill="none" ${S}/>`,joy:`<path d="M92 137h36q-2 24-18 24t-18-24z" fill="${N}"/><path d="M100 154q10-7 20 0-4 6-10 6t-10-6z" fill="#ff5d6c"/>`,side:`<path d="M99 153q12-5 22 2" fill="none" ${S}/>`,shut:`<path d="M88 160q6-22 22-22t22 22q-22-8-44 0z" fill="${N}"/>`};
const drop=(x,y,s=1,r=0)=>`<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0-13c6 9 10 13 10 19a10 10 0 0 1-20 0c0-6 4-10 10-19z" fill="${L}" stroke="${N}" stroke-width="${4/s}" stroke-linejoin="round"/>`;
const ARMS={up:limb('M42 128Q14 112 12 78')+limb('M190 140Q220 118 222 84'),down:limb('M42 130Q18 146 22 172')+limb('M186 150Q210 160 206 180'),hips:limb('M42 124Q8 138 44 158')+limb('M186 150Q222 158 190 168'),face:''};
function pet(m,arms='down',o={}){return `<svg viewBox="-6 ${o.top??20} 250 ${o.h??220}" class="pet" aria-hidden="true">${o.behind||''}${arms!='face'?ARMS[arms]:''}
${o.legs===0?'':limb('M84 184v26')+limb('M136 184v26')+shoe(82,216,-1)+shoe(138,216)}
<path d="M46 84Q46 62 68 61L160 57Q178 57 179 78L180 100 46 104z" fill="${D}" ${S}/>${o.mid||''}
<path d="M40 98Q40 80 58 81L170 77Q190 77 190 97L192 166Q192 187 172 188L60 191Q39 191 39 170z" fill="${P}" ${S}/>
<path d="M50 99Q50 91 60 91L168 87Q180 87 180 98L182 164Q182 177 170 178L62 181Q49 181 49 168z" fill="none" stroke="#fff" stroke-width="2.600" stroke-dasharray="7 6" stroke-linecap="round" opacity=".85"/>
<path d="M194 116h-22a14 14 0 0 0 0 29h23q9 0 9-9v-11q0-9-10-9z" fill="${D}" ${S}/><circle cx="174" cy="130" r="6" fill="#ffcf33" stroke="${N}" stroke-width="4"/>
<ellipse cx="64" cy="146" rx="9" ry="6" fill="#ff5d8f" opacity=".7"/><ellipse cx="150" cy="${m=='sob'?152:148}" rx="8" ry="5" fill="#ff5d8f" opacity=".7"/>
${EYE[m](84)}${EYE[m](134)}${MOUTH[m]}${m=='sob'?drop(62,154,1.05,12)+drop(154,166,.85,-10):''}${m=='shut'?`<path d="M72 126c-28 0-46 14-56 36M144 126c30 0 50 14 58 36" fill="none" stroke="${N}" stroke-width="14" stroke-linecap="round"/><path d="M72 126c-28 0-46 14-56 36M144 126c30 0 50 14 58 36" fill="none" stroke="${L}" stroke-width="7" stroke-linecap="round"/>`+drop(8,184,.9)+drop(214,186,.8):''}${o.front||''}</svg>`}
const note=(x,y,r,t)=>`<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-46" y="-26" width="92" height="60" rx="6" fill="#35c46a" ${S}/><circle r="13" cy="0" fill="#d8ffe2" stroke="${N}" stroke-width="4"/><path d="M-36-16v10M36-16v10" ${S}/></g>`;
const snork=`<path d="M56 100q54-10 106 0v38q-52 10-106 0z" fill="#bfe6ff" opacity=".5"/><path d="M56 100q54-10 106 0v38q-52 10-106 0z" fill="none" stroke="#ffcf33" stroke-width="7"/><path d="M53 97q56-11 112 0v44q-56 11-112 0z" fill="none" stroke="${N}" stroke-width="4"/>`+limb('M120 160Q30 178 26 120V42','#ffcf33');

const cash = n => (n > 1 ? note(88,46,-12) : '') + (n ? note(140,42,10) : '');
// just the face, for places where the whole wallet does not fit
const face = m => `<svg class="pf" viewBox="48 84 124 84" aria-hidden="true">${EYE[m](84)}${EYE[m](134)}${MOUTH[m]}</svg>`;
return {
  float: (m, notes, under) => pet(m, 'up', {top: -10, h: 212, legs: 0, behind: cash(notes), front: under ? snork : ''}),
  stand: (m, arms, notes = 0) => pet(m, arms || {joy: 'up', side: 'hips', sob: 'down', shut: 'face'}[m], notes ? {top: -10, h: 250, behind: cash(notes)} : {top: 44, h: 196}),
  face, features: m => EYE[m](84) + EYE[m](134) + MOUTH[m],
};
})();
