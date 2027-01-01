import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const V='20270101-5';
const records=JSON.parse(fs.readFileSync(path.join(root,'evidence.json'),'utf8'));
const all=[...records.flatMap(r=>r.related||[]),...records];
const get=(id,excerpt)=>{const r=all.find(x=>x.id===id&&(excerpt===undefined||x.excerpt===excerpt));if(!r)throw Error('Missing record '+id);return r};
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const saw='<span class="saw" lang="ar" role="img" aria-label="peace and blessings be upon him">ﷺ</span>';
const src=r=>`<a class="src" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.reference)}</a>`;
const listen=(key,label='Listen')=>{const [s,a]=key.split(':');return `<button class="listen" type="button" data-audio="${s.padStart(3,'0')}${a.padStart(3,'0')}" aria-label="${label}, Qur’an ${key}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M8 5v14l11-7z"/><path class="i-stop" d="M7 6h10v12H7z"/></svg><span>${label}</span></button>`};
const ayah=(r,cls='')=>`<figure class="text ${cls}"><blockquote><p class="ar quran" lang="ar" dir="rtl">${esc(r.arabic)}</p><p class="en">${esc(r.translation)}</p></blockquote><figcaption>${listen(r.verseKeys[0],r.excerpt?'Hear the full verse':'Listen')}${src(r)}</figcaption></figure>`;
const hadith=(r,cls='')=>`<figure class="text ${cls}"><blockquote><p class="ar" lang="ar" dir="rtl">${esc(r.arabic)}</p><p class="en">${esc(r.translation)}</p></blockquote><figcaption>${src(r)}</figcaption></figure>`;

/* Evidence one: seven verses, one shared phrase */
const PHRASE='ٱسْتَوَىٰ عَلَى ٱلْعَرْشِ',ALT='عَلَى ٱلْعَرْشِ ٱسْتَوَىٰ';
const seven=['q-7-54','q-10-3','q-13-2','q-20-5','q-25-59','q-32-4','q-57-4'].map(id=>id==='q-20-5'?get(id):get(id,true));
const row=(r,i)=>{const p=r.arabic.includes(PHRASE)?PHRASE:ALT;if(!r.arabic.endsWith(p))throw Error('Phrase not at end of '+r.id);
 const lead=r.arabic.slice(0,-p.length);const en=esc(r.translation).replace(/(rose over the Throne)/,'<mark>$1</mark>');
 return `<li class="verse" style="--i:${i}"><button type="button" class="verse-line" aria-expanded="${id0(r)}" aria-controls="v-${r.id}"><span class="verse-ref">${r.verseKeys[0]}</span><span class="verse-ar quran" lang="ar" dir="rtl"><span class="lead">${esc(lead)}</span><span class="phrase">${esc(p)}</span></span></button><div class="verse-open" id="v-${r.id}"><div><p class="ar quran" lang="ar" dir="rtl">${esc(lead)}<span class="phrase">${esc(p)}</span></p><p class="en">${en}</p><p class="row">${listen(r.verseKeys[0],r.excerpt?'Hear the full verse':'Listen')}${src(r)}</p></div></div></li>`};
const id0=r=>r.id==='q-20-5';

/* Hills with hedgerow trees, drawn once at build time */
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const hill=(base,amp,f,ph)=>x=>base-amp*(Math.sin(x*f+ph)*.6+Math.sin(x*f*2.3+ph*1.7)*.28+Math.sin(x*f*5.1+ph)*.07);
const layer=(fn,color,trees,size)=>{let d='M0 400';for(let x=0;x<=1600;x+=20)d+=`L${x} ${fn(x).toFixed(1)}`;d+='L1600 400Z';let t='';
 for(let i=0;i<trees;i++){const cx=rnd()*1600,n=2+Math.floor(rnd()*5);for(let k=0;k<n;k++){const x=cx+k*size*1.1+rnd()*size,r=size*(.6+rnd()*.7);t+=`M${(x-r).toFixed(1)} ${(fn(x)-r*.55).toFixed(1)}a${r.toFixed(1)} ${(r*1.05).toFixed(1)} 0 1 0 ${(2*r).toFixed(1)} 0a${r.toFixed(1)} ${(r*1.05).toFixed(1)} 0 1 0 ${(-2*r).toFixed(1)} 0`}}
 return `<path fill="${color}" d="${d}"/><path fill="${color}" d="${t}"/>`};
const hills=`<svg class="hills" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${layer(hill(150,60,.0042,1.2),'#6f9dbd',22,4)}${layer(hill(215,55,.0034,3.9),'#3f7391',20,7)}${layer(hill(290,48,.003,.4),'#1f4f66',16,12)}${layer(hill(360,30,.0026,2.3),'#0e3245',9,20)}</svg>`;

/* Every text on the page is registered here, so the count and the closing wall can never drift from what is shown */
const used=new Map();
const isMark=c=>/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/.test(c);
const bare=t=>{const at=[];let out='';[...t].reduce((p,c)=>{if(!isMark(c)){at.push(p);out+=c}return p+c.length},0);return {out,at}};
const mark=(text,part,id)=>{if(!part)return esc(text);text=text.normalize('NFC');part=part.normalize('NFC');const t=bare(text),p=bare(part).out,k=t.out.indexOf(p);if(k<0)throw Error(`"${part}" not in ${id}`);const a=t.at[k],b=t.at[k+p.length]??text.length;return `${esc(text.slice(0,a))}<mark>${esc(text.slice(a,b))}</mark>${esc(text.slice(b))}`};
const T=(id,ar,en,who)=>{const r=get(id);if(ar)mark(r.arabic,ar,id);if(en)mark(r.translation,en,id);if(!used.has(id))used.set(id,{r,ar:ar||r.arabic});return {r,ar,en,who}};
const isQ=r=>!!r.verseKeys;
const item=({r,ar,en,who})=>`<li class="item"><p class="ar ${isQ(r)?'quran':''}" lang="ar" dir="rtl">${mark(r.arabic,ar,r.id)}</p><div><p class="en">${mark(r.translation,en,r.id)}</p><p class="ref">${src(r)}${who?`<span>${who}</span>`:''}</p></div></li>`;
const list=(...a)=>`<ul class="items">${a.map(item).join('')}</ul>`;
seven.forEach(r=>used.set(r.id+'@'+r.verseKeys[0],{r,ar:r.arabic.includes(PHRASE)?PHRASE:ALT}));

const ORD=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen'];
let at=0;const names=[];
const open=(cls,name,q)=>{const n=ORD[at++];names.push([n,name]);return `<section class="ev ${cls}" id="${n}" aria-labelledby="h-${n}"><div class="wrap"><p class="nth">Evidence ${n}</p><h2 id="h-${n}">${q}</h2>`};
const close='</div></section>';

/* One: the word fawqa */
const above=[T('q-16-50','مِّن فَوْقِهِمْ','above them','Allah says it about the angels'),T('q-6-18','فَوْقَ عِبَادِهِۦ','above His servants','Allah says it'),T('q-6-61','فَوْقَ عِبَادِهِۦ','above His servants','Allah says it again'),T('muslim-2713a','فَوْقَكَ','nothing above You','The Prophet '+saw+' says it in his duʿāʾ'),T('bukhari-3194','عِنْدَهُ فَوْقَ الْعَرْشِ','with Him above the Throne','The Prophet '+saw+' says it about the Book that is with Allah'),T('bukhari-7423','وَفَوْقَهُ عَرْشُ الرَّحْمَنِ','Above it is the Throne of the Most Merciful','The Prophet '+saw+' says it about the highest part of Paradise'),T('bukhari-7420','مِنْ فَوْقِ سَبْعِ سَمَوَاتٍ','from above seven heavens','His wife Zaynab said it, about her own marriage')];
const sent=['q-20-4','q-32-2','q-39-1','q-40-2','q-41-2','q-41-42','q-45-2','q-46-2','q-56-80','q-69-43'].map(id=>T(id));
const phrases=[['سُبْحَانَ اللَّهِ','Glory be to Allah'],['الْحَمْدُ لِلَّهِ','All praise is for Allah'],['لَا إِلَهَ إِلَّا اللَّهُ','None has the right to be worshipped but Allah'],['اللَّهُ أَكْبَرُ','Allah is the greatest']];
const tap=(r,k)=>`<p class="row">${listen(r.verseKeys[0],k)}${src(r)}</p>`;
['q-35-10','q-70-4','bukhari-555','muslim-162a','muslim-537a','muslim-772','muslim-1218a','q-40-36'].forEach(id=>T(id));

const sections=[
open('fawq','He says “above”','If He isn’t above, why does He keep saying “above”?')+`<p class="say">The Arabic word is <b lang="ar" dir="rtl" class="in">فَوْقَ</b>, <i>fawqa</i>. It means above. Watch who uses it.</p></div>
 <div class="wrap fawq-grid"><p class="giant" lang="ar" dir="rtl" aria-hidden="true">فَوْقَ</p><ol class="stack">${above.map(({r,ar,en,who})=>`<li><p class="who">${who}</p><p class="ar ${isQ(r)?'quran':''}" lang="ar" dir="rtl">${mark(r.arabic,ar,r.id)}</p><p class="en">${mark(r.translation,en,r.id)}</p><p class="ref">${src(r)}</p></li>`).join('')}</ol>`+close,

open('istiwa','He says it seven times','He said it seven times. How many would be enough?')+`<p class="say">Seven places in the Qur’an say He rose over the Throne, with the same three Arabic words. Tap a line to read it and hear it.</p><ol class="verses">${seven.map(row).join('')}</ol>`+close,

open('rise','Words go up to Him','How can your words go up to Him, if He isn’t above you?')+`${ayah(get('q-35-10'),'centre')}<p class="say">Say one of these now. You’ve just read where good words go.</p>
 <div class="phrases">${phrases.map(([a,e])=>`<p class="phrase-text"><b lang="ar" dir="rtl">${a}</b><span>${e}</span></p>`).join('')}</div>
 ${list(T('muslim-179a','يُرْفَعُ إِلَيْهِ','raised to Him'),T('bukhari-7430','يَصْعَدُ إِلَى اللَّهِ','ascends to Allah'),T('q-32-5','ثُمَّ يَعْرُجُ إِلَيْهِ','then it ascends to Him'))}`+close,

open('shift','The angels go up to Him','When the angels go back to Him, which way do they go?')+`<p class="say">Two groups take turns with us. They meet at ʿAṣr and at Fajr. Drag along to follow one night.</p>
 SHIFTBOX
 <p class="say big" id="shift-say" aria-live="polite">ʿAṣr. Both groups are with you as you pray.</p><p class="note">He already knows. He asks them all the same. ${src(get('bukhari-555'))}</p>
 ${ayah(get('q-70-4'))}`+close,

open('ascent','He went back up to his Lord','Why go back up to ask Him, if He was already there beside him?')+`<div class="two"><div><p class="say">Jibrīl took the Prophet&nbsp;${saw} up through the seven heavens. Allah gave him fifty prayers a day.</p><p class="say">He came <b>down</b> to Mūsā, who told him to go back and ask for fewer. So he went <b>back to his Lord</b>. Then down to Mūsā. Then back to his Lord. Each time, five were taken away.</p><p class="note">${src(get('muslim-162a'))}</p></div>
 <div class="fifty"><p class="num"><b id="left">50</b><span id="left-say">prayers every day and night</span></p><div class="dots" id="dots" aria-hidden="true">${'<i></i>'.repeat(50)}</div><div class="ask"><button class="btn" type="button" id="ask">He went back and asked</button><button class="quiet" type="button" id="ask-reset" hidden>Start again</button></div><p class="say big" id="five-say" role="status"></p></div></div>
 <p class="lead-in">And ʿĪsā, peace be upon him. Raised where?</p>${list(T('q-4-158','رَّفَعَهُ ٱللَّهُ إِلَيْهِ','raised him to Himself'),T('q-3-55','وَرَافِعُكَ إِلَىَّ','raising you to Me'))}`+close,

open('sent','The Qur’an came down from Him','How can it come down from Him, if He isn’t above?')+`<p class="say">You say it all the time: the Qur’an was sent <b>down</b>. These ten verses say who it came down from.</p>
 <ul class="rain">${sent.map(({r},i)=>`<li style="--i:${i}"><p class="quran" lang="ar" dir="rtl">${esc(r.arabic)}</p><p>${esc(r.translation)}</p>${src(r)}</li>`).join('')}</ul>
 ${list(T('q-16-102','مِن رَّبِّكَ','from your Lord'))}`+close,

open('talk','The girl who was asked','If “in heaven” was the wrong answer, why did he call her a believer?')+`<p class="say">She was a slave who looked after a flock near Mount Uḥud. Her owner had struck her, and the Prophet&nbsp;${saw} took it very seriously. The man offered to free her, so the Prophet&nbsp;${saw} sent for her and asked two questions.</p></div>
 <div class="talk-track"><ol class="lines">
  <li class="him"><span>He asked</span><b lang="ar" dir="rtl">أَيْنَ اللَّهُ</b><p>“Where is Allah?”</p></li>
  <li class="her"><span>She said</span><b lang="ar" dir="rtl">فِي السَّمَاءِ</b><p>“In heaven.”</p></li>
  <li class="him"><span>He asked</span><b lang="ar" dir="rtl">مَنْ أَنَا</b><p>“Who am I?”</p></li>
  <li class="her"><span>She said</span><b lang="ar" dir="rtl">أَنْتَ رَسُولُ اللَّهِ</b><p>“You are Allah’s Messenger.”</p></li>
  <li class="him last"><span>He said</span><b lang="ar" dir="rtl">أَعْتِقْهَا فَإِنَّهَا مُؤْمِنَةٌ</b><p>“Set her free, for she is a believer.”</p></li></ol></div>
 <div class="wrap"><p class="say big mid">He asked “where”. She answered. He didn’t correct her.</p><p class="note mid">${src(get('muslim-537a'))}</p><p class="lead-in">And she wasn’t the only one to say it.</p>
 ${list(T('q-67-16','مَّن فِى ٱلسَّمَآءِ','the One in heaven'),T('q-67-17','مَّن فِى ٱلسَّمَآءِ','the One in heaven'),T('bukhari-4351','مَنْ فِي السَّمَاءِ','the One in heaven'),T('tirmidhi-1924','مَنْ فِي السَّمَاءِ','the One in heaven'))}<p class="note">“In heaven” means high above. It doesn’t mean the sky surrounds Him.</p>`+close,

open('sajdah','You call Him the Most High','Your face is on the ground. Why do you call Him the Most High?')+`<p class="say">It’s the lowest you can go. And that is exactly where you say this:</p><div class="floor"><p class="huge" lang="ar" dir="rtl">${esc(get('muslim-772').arabic)}</p><p class="en huge-en">${esc(get('muslim-772').translation)}</p><p class="row">${src(get('muslim-772'))}</p></div>
 <p class="lead-in">It’s His name, all through the Qur’an.</p>${list(T('q-87-1','ٱلْأَعْلَى','the Most High'),T('q-92-20','ٱلْأَعْلَىٰ','the Most High'),T('q-2-255','ٱلْعَلِىُّ','the Most High'),T('q-42-4','ٱلْعَلِىُّ','the Most High'),T('q-22-62','ٱلْعَلِىُّ','the Most High'),T('q-34-23','ٱلْعَلِىُّ','the Most High'),T('q-13-9','ٱلْمُتَعَالِ','the Most Exalted'))}`+close,

open('crowd','Everyone looks up','When you’re desperate, why do your hands go up?')+`${list(T('abudawud-1488','رَفَعَ يَدَيْهِ إِلَيْهِ','raises his hands to Him'),T('muslim-1015','يَمُدُّ يَدَيْهِ إِلَى السَّمَاءِ','stretching both hands towards heaven'),T('q-2-144','تَقَلُّبَ وَجْهِكَ فِى ٱلسَّمَآءِ','turning your face towards heaven'))}
 <div class="two arafah"><div><p class="say">At ʿArafah, in front of everyone, the people testified that the Prophet&nbsp;${saw} had delivered the message. He raised his finger towards the sky, then towards the people, and said three times:</p><p class="note">${src(get('muslim-1218a'))} <button class="quiet" type="button" id="again">Watch again</button></p></div>
 <p class="witness" aria-label="O Allah, bear witness, three times"><span>O Allah, bear witness.</span><span>O Allah, bear witness.</span><span>O Allah, bear witness.</span></p></div></div><canvas id="people" aria-hidden="true"></canvas></section>`,

open('with','Those who are with Him','If He were everywhere, wouldn’t everyone be “with Him”?')+`<p class="say">The Qur’an says everything belongs to Him. Then it singles out some who are <b>with</b> Him.</p>${list(T('q-21-19','وَمَنْ عِندَهُۥ','those who are with Him'),T('q-7-206','ٱلَّذِينَ عِندَ رَبِّكَ','those who are with your Lord'.replace('those','Those')),T('q-41-38','فَٱلَّذِينَ عِندَ رَبِّكَ','Those who are with your Lord'))}`+close,

open('tower','Pharaoh looked up','Who gave Pharaoh the idea to look up?')+`<div class="two"><div><p class="say">Mūsā called Pharaoh to Allah. Pharaoh’s answer was to order a tower, so he could climb up and look for Mūsā’s God.</p>
 <figure class="text small"><blockquote><p class="ar quran" lang="ar" dir="rtl">${esc(get('q-40-36').arabic)}</p><p class="en">${esc(get('q-40-36').translation)}</p></blockquote><figcaption>${listen('40:36')}${src(get('q-40-36'))}</figcaption></figure>
 <p class="note">These are Pharaoh’s words, and the Qur’an condemns him for them. Scholars cite them because they show where Mūsā had told him his Lord is.</p></div>TOWERVIEW</div>`+close,

open('think','Think it through','Before creation there was only Allah. So where did He create it?')+`${list(T('bukhari-3191','وَلَمْ يَكُنْ شَىْءٌ غَيْرُهُ','nothing other than Him'))}<p class="say">There are only so many answers. Try each one.</p>
 <div class="choices"><button type="button" aria-pressed="false" data-say="Then everything foul in creation, even the devils, would be inside Him. Far exalted is He above that.">Inside Himself</button><button type="button" aria-pressed="false" data-say="Then He’d be in every filthy place on earth. Far exalted is He above that.">Outside, then He went into it</button><button type="button" aria-pressed="false" data-right="1" data-say="Yes. He is separate from everything He made. So which befits Him: to be above it, or beneath it?">Outside, separate from Him</button></div><p class="say big" id="think-say" role="status"></p>
 <p class="note">And if someone says He’s neither inside the creation nor outside it, ask them: how would you describe something that doesn’t exist?</p>`+close,

open('summit','Nothing above Him','So what is above Him?')+`<p class="say">Before sleeping, the Prophet&nbsp;${saw} answered that himself:</p><p class="huge" lang="ar" dir="rtl">${esc(get('muslim-2713a').arabic)}</p><p class="en huge-en">${esc(get('muslim-2713a').translation)}</p><p class="row">${src(get('muslim-2713a'))}</p>`+close
];
/* reuse the two drawn scenes from their own files */
const scene=n=>fs.readFileSync(path.join(root,'scenes',n),'utf8').trim();
const body=sections.join('\n').replace('SHIFTBOX',scene('shift.html')).replace('TOWERVIEW',scene('tower.html'));

/* The wall: every text shown above, all at once */
const wall=[...used.values()].filter(w=>w.r.id!=='bukhari-3191')/* shows He needs no place; not itself a text of highness */;const texts=wall.length,qn=wall.filter(w=>isQ(w.r)).length;
const short=a=>{const w=a.split(' ');return w.length>5?w.slice(0,5).join(' '):a};
const wallHtml=`<section class="wall" id="wall" aria-labelledby="h-wall"><div class="wrap"><h2 id="h-wall">That’s <span id="tally">${texts}</span> texts. Which one will you explain away?</h2><p class="say">${qn} from the Qur’an, the rest from the Sunnah and a Companion. Different words, different moments, one answer. Tap any of them.</p></div>
 <div class="stars-box"><div class="stars">${wall.map(({r,ar},i)=>`<button type="button" class="${isQ(r)?'quran':''}" style="--i:${i};--s:${[1,1.25,.9,1.1,.95,1.4,1][i%7]}" lang="ar" dir="rtl" data-ar="${esc(r.arabic)}" data-en="${esc(r.translation)}" data-ref="${esc(r.reference)}" data-url="${esc(r.url)}">${esc(short(ar))}</button>`).join('')}</div><div class="picked" id="picked" role="status"></div></div>
 <div class="wrap">
 <figure class="thousand"><blockquote><p>“In the Qur’an there are a thousand proofs or more showing that Allah is high above creation and above His servants.”</p></blockquote><figcaption>A leading Shāfiʿī scholar, quoted by Ibn Taymiyyah. <a class="src" href="sources/#scholar-thousand">Arabic and source</a></figcaption></figure></div></section>`;

const q57=records.find(r=>r.id==='q-57-4'),mal=get('salaf-malik');
const ext=(u,t)=>`<a class="src" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
const faq=[
 ['“Rose over the Throne” just means He took control of it.',`<p>Took control from whom? Who held it before Him?</p><p>A man once said this to Ibn al-Aʿrābī, one of the great scholars of the Arabic language. He told him to be quiet: you only say someone “took control” of a thing when he had a rival for it.</p><p>And Allah controls everything. So why say it about the Throne alone, seven times?</p><p><a class="src" href="sources/#salaf-ibn-arabi">Read Ibn al-Aʿrābī’s answer</a></p>`],
 ['“Above” just means higher in rank.',`<p>He is higher in rank, and in power. Nobody disputes that. But rank doesn’t explain the rest.</p><p>Do words <i>rise up</i> to a rank? Do angels climb to one? Does a book come <i>down</i> from one? And when Zaynab said “from above seven heavens”, was she counting ranks?</p><p>In 16:50 the Arabic is <i>min fawqihim</i>, “from above them”. Scholars point out that this wording is for something that really is above. ${ext('https://shamela.ws/book/10549/281','Commentary on al-Ṭaḥāwiyyah')}</p>`],
 ['“In heaven” would mean the sky contains Him.',`<p>No. The Arabic <i>fī</i> can also mean “on” or “over”. Pharaoh threatened to crucify the magicians <i>fī</i> the trunks of palm trees. On them, not inside them. ${ext('https://quran.com/20/71','Qur’an 20:71')}</p><p>The sky is something He made. Nothing He made can hold Him or surround Him.</p>`],
 ['But He says He is with us wherever we are.',`<p>Read the whole verse. It says He “rose over the Throne”, <b>and</b> “He is with you wherever you are, and Allah sees all that you do.” Both, in one verse.</p><p class="row">${listen('57:4')}${src(q57)}</p><p>Ibn ʿAbd al-Barr reports how the scholars of the Companions and their students explained it: “He is over the Throne, and His knowledge is in every place.” <a class="src" href="sources/#ijma-ibn-abd-al-barr">Read his words</a></p>`],
 ['But He is closer than the jugular vein.',`<p>Ibn Kathīr explains that verse as His angels, who are nearer to a person than his jugular vein. The very next verse is about the two angels recording what you do. ${ext('https://quran.com/50/16-17','Qur’an 50:16–17')}</p>`],
 ['But He is “God in heaven and God on earth”.',`<p>Yes: the One worshipped in heaven and worshipped on earth. That is how Qatādah, a student of the Companions, explained it. It’s about who is worshipped, not where He is. ${ext('https://quran.com/43/84','Qur’an 43:84')}</p>`],
 ['We only raise our hands because the sky is the qiblah of duʿāʾ.',`<p>At Badr the Prophet&nbsp;${saw} turned to face the qiblah, <b>and</b> stretched out his hands to his Lord. The qiblah of duʿāʾ is the Kaʿbah. So why do the hands go up? ${ext('https://sunnah.com/muslim:1763','Ṣaḥīḥ Muslim 1763')}</p>`],
 ['If He is above the Throne, how can He descend every night?',`<p>That only clashes if His descent is like ours. When we come down to one place, we leave another. That’s a rule for created bodies, and nothing is like Him.</p><p>Both are authentic, so we affirm both and don’t ask how. Isḥāq ibn Rāhawayh said He descends without the Throne being empty of Him. Ḥammād ibn Zayd said He is above the Throne, and draws near to His creation as He wills. ${ext('https://ar.wikisource.org/wiki/'+encodeURIComponent('مجموع_الفتاوى/المجلد_السادس_عشر/فصل_في_تنازع_العلماء_في_إثبات_الأفعال_اللازمة_لله_كالاستواء_والمجيء'),'Both quoted by Ibn Taymiyyah')}</p><p>The hadith itself doesn’t mention the Throne being empty or not, and scholars who affirm the descent have differed over saying it. What they agree on is the descent, and that He is above.</p><p>${src(get('bukhari-1145'))}</p>`],
 ['If He is above, He must be in a created place.',`<p>What do you mean by “place”?</p><p>If you mean something created that holds Him or surrounds Him, then no. He was there when there was no place, no sky and no Throne. He doesn’t need any of it. All of it needs Him. ${src(get('bukhari-3191'))}</p><p>If you only mean that He is above the creation and separate from it, then yes, that’s what the texts say. And how could “above everything created” be one more created thing?</p><p>Ibn Taymiyyah answers the word “direction” in the same way. ${ext('https://ar.wikisource.org/wiki/'+encodeURIComponent('الرسالة_التدمرية')+'/2','Al-Tadmuriyyah')}</p>`],
 ['Then how did He rise over it?',`<p>We aren’t told, so we don’t guess. Imam Mālik was asked exactly this:</p><p class="en">“${esc(mal.translation)}”</p><p><a class="src" href="sources/#salaf-malik">Read the report</a></p>`],
 ['So is He far away from me?',`<p>No. He is above you and He is near, and He answers.</p>${ayah(get('q-2-186'),'small')}`],
 ['Do all Muslims explain these texts this way?',`<p>No. Scholars of the Ashʿarī and Māturīdī schools say they shouldn’t be taken to mean a direction. Some leave the meaning to Allah, and others explain it as rank and authority.</p><p>This page gives the Athari, or Salafi, understanding: take the words as they came, without comparing Allah to anything and without asking how. You’ve read the texts. Ask yourself which reading fits them.</p><p><a class="src" href="sources/#reading-guide">How the sources were chosen</a></p>`]
];
const early=[['salaf-awzai','Al-Awzāʿī','died 157 AH'],['salaf-malik','Mālik ibn Anas','died 179 AH'],['salaf-ibn-mubarak','ʿAbd Allāh ibn al-Mubārak','died 181 AH'],['salaf-razis','Abū Zurʿah and Abū Ḥātim al-Rāzī','died 264 and 277 AH'],['salaf-darimi','ʿUthmān ibn Saʿīd al-Dārimī','died 280 AH']];

const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1c5a9f"><meta name="robots" content="noindex,nofollow"><title>Where is Allah? | Wycombe Dawah</title><meta name="description" content="Allah is above the heavens, above His Throne. ${texts} texts from the Qur’an and Sunnah, told simply."><meta property="og:title" content="Where is Allah?"><meta property="og:description" content="${texts} texts from the Qur’an and Sunnah. One answer."><meta property="og:type" content="website"><meta property="og:url" content="https://wycombedawah.com/ain-allah/"><meta property="og:image" content="https://wycombedawah.com/ain-allah/og.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/yasser/icon-192.png"><link rel="apple-touch-icon" href="/yasser/apple-touch-icon.png"><link rel="preload" href="fonts/amiri-arabic-700-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="fonts.css?v=${V}"><link rel="stylesheet" href="story.css?v=${V}">
<script>document.documentElement.classList.add('js');if(/^#(q-|muslim-|bukhari-|salaf-|ijma|scholar|quran$|sunnah$|wording$|principles$|fawq-|above-|four-|sitting|reading-guide)/.test(location.hash))location.replace('sources/'+location.hash)</script><script src="story.js?v=${V}" defer></script></head>
<body><a class="skip" href="#one">Skip to the evidence</a>
<canvas id="sky" aria-hidden="true"></canvas>
<header class="top"><a class="brand" href="/"><img src="logo-small.webp" width="44" height="44" alt=""><span>Wycombe Dawah</span></a><a class="top-link" href="sources/">All sources</a></header>
<nav class="rail" aria-label="Evidence">${names.map(([id,t])=>`<a href="#${id}"><span>${t}</span></a>`).join('')}</nav>
<main>
<section class="hero" id="top">
 <div class="hero-in"><p class="bismillah" lang="ar" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ</p>
 <p class="question-ar" lang="ar" dir="rtl">أَيْنَ اللَّهُ؟</p><p class="question">Where is Allah?</p>
 <h1>Allah is above the heavens, above His Throne.</h1>
 <p class="sub">He said it. His Prophet&nbsp;${saw} taught it. The first Muslims believed it. Here are ${texts} texts. See if you can read them any other way.</p>
 <a class="btn" href="#one">See the evidence</a></div>${hills}</section>
${body}
${wallHtml}
<section class="stop"><div class="wrap"><h2>The picture stops here</h2>
 <p class="say">Everything you just rose through, the hills, the clouds and the stars, is creation. We don’t draw what is beyond it, and we don’t try to imagine it.</p>${ayah(get('q-42-11'),'centre')}</div></section>
<section class="plain" id="questions"><div class="wrap"><h2>“But couldn’t it mean something else?”</h2><p class="say">These are the strongest replies people give. Tap one.</p><div class="faq">${faq.map(([q,a])=>`<details><summary>${q}</summary><div>${a}</div></details>`).join('')}</div></div></section>
<section class="plain" id="early"><div class="wrap"><h2>Did the first Muslims read it this way?</h2><p class="say">Here they are, in their own words.</p><div class="early">${early.map(([id,n,d])=>{const r=get(id);return `<figure><figcaption><b>${n}</b><span>${d}</span></figcaption><blockquote><p class="en">“${esc(r.translation.replace(' [its how]',''))}”</p><p><a class="src" href="sources/#${id}">Arabic and source</a></p></blockquote></figure>`}).join('')}</div></div></section>
<section class="end"><div class="wrap"><h2>He is above you, and He is listening</h2><p class="say">The Prophet&nbsp;${saw} told us that in the last third of every night, our Lord descends to the lowest heaven, in a way that befits Him, and says:</p>
 <p class="call">“Who calls upon Me, so that I may answer him? Who asks of Me, so that I may give to him? Who seeks My forgiveness, so that I may forgive him?”</p><p class="row">${src(get('bukhari-1145'))}</p>
 <div class="ask"><button class="btn" type="button" id="share">Share this page</button><a class="quiet" href="sources/">Read every source</a></div><p id="share-say" class="note" role="status"></p></div></section>
</main>
<footer><p>Wycombe Dawah. English passages are translations of the meaning. Recitation by Yasser al-Dosari, from EveryAyah. <a class="src" href="sources/">Full Arabic texts, context and references</a></p></footer>
<noscript><style>.verse-open{grid-template-rows:1fr!important;visibility:visible!important}</style></noscript></body></html>`;
console.log(`${texts} texts on the page, ${qn} from the Qur’an.`);
fs.writeFileSync(path.join(root,'index.html'),html);
console.log('Rendered the story page.');
