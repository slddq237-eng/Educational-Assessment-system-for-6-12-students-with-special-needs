/* 在瀏覽器裡產生 Word 檔：不用外加程式庫，自己組 XML 和 ZIP（只存放、不壓縮） */
async function wordFile(P, book, fmt){
  const it=[];for(const n of lessonKeys(book)){const L=BOOKS[book].lessons[n];for(const c of (L.write||'')+(L.read||'')){const r=Parts.layer(c,1);if(r&&r.parts.length===2&&r.parts.includes(P)&&!it.some(x=>x.c===c))it.push({c,p:r.parts,ok:r.status==='已確認',w:wordOf(c,book)})}}
  await Promise.all(['BpmfOnly','BpmfKai','TWKai'].map(f=>document.fonts.load(`80px ${f}`,it.map(x=>x.w+x.p.join('')).join('')+P)));
  const media=[],K='標楷體',U='微軟正黑體',X=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const png=async(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');await draw(g);const b=await new Promise(r=>c.toBlob(r));media.push(new Uint8Array(await b.arrayBuffer()));return media.length};
  const pic=(id,wmm,hmm,alt,pos=0)=>{const cx=Math.round(wmm*36000),cy=Math.round(hmm*36000),u=pic.n=(pic.n||0)+1;return `<w:r><w:rPr><w:position w:val="${pos}"/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${u}" name="圖${u}" descr="${X(alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${u}" name="圖${u}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="m${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`};
  /* 文字：sz 是點數 */
  /* 文字一律套「樣式」，不直接設字型大小：老師在 Word 改樣式，整份一起變 */
  const NAME={'34k':'要學的字','34kB5B5B5':'描的灰字','38k':'示範的字','20k':'語詞的字','30k':'看注音寫字的字','16bi':'階段標籤','14b':'小題名稱','12.5':'階段說明','12':'說明文字','22b':'學習單標題','14':'老師說的話','16k':'老師說的字','18':'算式符號','11':'小字','13':'比一比說明','12b':'表格標題','14k':'內文的字','11444444':'欄位名稱'},ST={};
  const R=(t,sz=12,o={})=>{const key=sz+(o.k?'k':'')+(o.b?'b':'')+(o.inv?'i':'')+(o.color||'');if(!ST[key])ST[key]={id:'z'+(Object.keys(ST).length+1),name:NAME[key]||'文字'+key,xml:`<w:rFonts w:ascii="${o.k?K:U}" w:hAnsi="${o.k?K:U}" w:eastAsia="${o.k?K:U}"/>${o.b?'<w:b/>':''}${o.inv?'<w:color w:val="FFFFFF"/>':o.color?`<w:color w:val="${o.color}"/>`:''}<w:sz w:val="${Math.round(sz*2)}"/>${o.inv?'<w:shd w:val="clear" w:color="auto" w:fill="222222"/>':''}`};
    return `<w:r><w:rPr><w:rStyle w:val="${ST[key].id}"/><w:rFonts w:hint="eastAsia"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`};
  const p=(runs,o={})=>`<w:p><w:pPr>${o.brk?'<w:pageBreakBefore/>':''}${o.top?'<w:pBdr><w:top w:val="dashed" w:sz="6" w:space="4" w:color="555555"/></w:pBdr>':''}${o.bottom?'<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="222222"/></w:pBdr>':''}${o.tab?`<w:tabs><w:tab w:val="right" w:pos="${W}"/></w:tabs>`:''}<w:spacing w:before="${o.bf||0}" w:after="${o.af||0}" w:line="${o.line||240}" w:lineRule="${o.exact?'exact':'auto'}"/>${o.jc?`<w:jc w:val="${o.jc}"/>`:''}</w:pPr>${runs}</w:p>`;
  const W=9740,bd=(s,z=8)=>['top','left','bottom','right'].map(x=>`<w:${x} w:val="${s}" w:sz="${z}" w:space="0" w:color="222222"/>`).join('');
  const tc=(w,c,o={})=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span?`<w:gridSpan w:val="${o.span}"/>`:''}${o.box?`<w:tcBorders>${bd('single',o.z||8)}</w:tcBorders>`:''}${o.fill?`<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`:''}<w:vAlign w:val="${o.va||'center'}"/></w:tcPr>${c}</w:tc>`;
  const tr=(c,h,rule='exact')=>`<w:tr><w:trPr><w:cantSplit/>${h?`<w:trHeight w:val="${h}" w:hRule="${rule}"/>`:''}</w:trPr>${c}</w:tr>`;
  const tbl=(cols,rows,o={})=>`<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a,b)=>a+b)}" w:type="dxa"/>${o.grid?`<w:tblBorders>${bd('single',4)}<w:insideH w:val="single" w:sz="4" w:space="0" w:color="777777"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="777777"/></w:tblBorders>`:o.frame?`<w:tblBorders>${bd('single',12)}</w:tblBorders>`:''}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${o.pad||0}" w:type="dxa"/><w:right w:w="${o.pad||0}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(c=>`<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
  /* 圖：直排注音（Word 的注音標示沒辦法保證排在右邊）、偏旁（老師電腦的標楷體不一定有）、字寶 */
  const zyC={},zy=async(t,mm)=>{if(!zyC[t])zyC[t]=await png(104,200,g=>{g.fillStyle='#222';g.font='200px BpmfOnly';g.textBaseline='alphabetic';const M=g.measureText(t);window.zyMax=Math.max(window.zyMax||0,M.actualBoundingBoxRight+M.actualBoundingBoxLeft);g.fillText(t,6+M.actualBoundingBoxLeft,172)});return pic(zyC[t],mm*.52,mm,'注音',-Math.round(mm/.3528*.28))};
  const ptC={},isChar=c=>!!WORDS[c]||/[一-龥]/.test(c)&&!'氵犭扌忄亻阝辶艹⺮攵⺼彳衤礻訁釒飠糹'.includes(c);
  const part=async(c,sz,color)=>{if(isChar(c))return R(c,sz,{k:1,color});const k=c+(color||'');if(!ptC[k])ptC[k]=await png(200,200,g=>{g.fillStyle='#'+(color||'222222');g.font='200px TWKai';g.fillText(c,0,172)});const mm=sz*.3528;return pic(ptC[k],mm,mm,c,-Math.round(sz*.28))};
  const zb=await png(264,332,async g=>{const s=`<svg xmlns="http://www.w3.org/2000/svg" width="264" height="332" viewBox="-6 -6 132 166"><rect x="30" y="132" width="16" height="18" rx="7" fill="#999"/><rect x="74" y="132" width="16" height="18" rx="7" fill="#999"/><rect width="120" height="140" rx="30" fill="#fff" stroke="#222" stroke-width="5"/><circle cx="42" cy="22" r="7"/><circle cx="78" cy="22" r="7"/><path d="M54 27q6 6 12 0" stroke="#222" stroke-width="4" fill="none"/><rect x="16" y="42" width="88" height="88" rx="10" fill="#fff" stroke="#222" stroke-width="3"/></svg>`;const i=new Image();i.src='data:image/svg+xml,'+encodeURIComponent(s);await i.decode();g.drawImage(i,0,0);g.fillStyle='#222';g.font='148px TWKai';g.textAlign='center';g.fillText(P,132,238)});
  const chars=w=>Bpmf.text(w).match(/.[\u{E01E0}-\u{E01EF}]?/gu);
  const word=async(x,sz,hole)=>{let s='';for(const t of chars(x.w)){const c=[...t][0];s+=(hole&&c===x.c?R('□',sz,{k:1}):R(c,sz,{k:1}))+await zy(t,sz*.3528*1.05)}return s};
  const pos=x=>{const s=Parts.struct(x.c);return s.includes('上下')?['上面','下面']:s.includes('包圍')?['外面','裡面']:['左邊','右邊']};
  /* 部件的意思圖（自己畫的線條圖）：名稱、SVG 內容（100×100） */
  const L='fill="none" stroke="#222" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"';
  const ICON={日:['太陽',`<circle cx="50" cy="50" r="20" ${L}/><path d="M50 8v13M50 79v13M8 50h13M79 50h13M20 20l9 9M71 71l9 9M80 20l-9 9M29 71l-9 9" ${L}/><path d="M43 53q7 7 14 0" ${L}/><circle cx="43" cy="45" r="2.5"/><circle cx="57" cy="45" r="2.5"/>`],
   目:['眼睛',`<path d="M8 54Q50 14 92 54Q50 90 8 54z" ${L}/><circle cx="50" cy="53" r="15" ${L}/><circle cx="50" cy="53" r="7"/><path d="M24 27l-6-9M50 20V9M76 27l6-9" ${L}/>`],
   氵:['水',`<path d="M32 12Q14 38 32 46Q50 38 32 12zM68 12Q50 38 68 46Q86 38 68 12z" ${L}/><path d="M8 64q10.500-10 21 0t21 0t21 0t21 0M8 84q10.500-10 21 0t21 0t21 0t21 0" ${L}/>`],
   犭:['狗、動物',`<path d="M27 30Q50 14 73 30Q82 62 50 88Q18 62 27 30z" ${L}/><path d="M28 28Q8 22 9 54Q16 64 26 52M72 28Q92 22 91 54Q84 64 74 52" ${L}/><circle cx="39" cy="46" r="4"/><circle cx="61" cy="46" r="4"/><path d="M43 61h14l-7 8zM50 69v6" ${L.replace('fill="none"','fill="#222"')}/>`]};
  const MEAN={晴:['太陽出來了',`<circle cx="62" cy="34" r="17" ${L}/><path d="M62 5v6M85 11l-4 5M93 34h-6M38 11l5 5M88 56l-5-4" ${L}/><path d="M22 86Q6 84 9 68Q13 56 27 59Q34 42 50 49Q60 52 61 63Q77 62 77 75Q76 86 64 86z" ${L.replace('"none"','"#fff"')}/>`],
   猜:['想想看答案',`<circle cx="38" cy="62" r="28" ${L}/><circle cx="29" cy="57" r="3"/><circle cx="48" cy="57" r="3"/><path d="M32 74q6-4 12 0" ${L}/><path d="M68 20Q70 7 82 8Q94 10 92 22Q90 30 81 33V41" ${L}/><circle cx="81" cy="52" r="3.500"/>`],
   睛:['看東西的眼睛',`<circle cx="50" cy="50" r="42" ${L}/><circle cx="33" cy="46" r="12" ${L}/><circle cx="67" cy="46" r="12" ${L}/><circle cx="34" cy="47" r="6"/><circle cx="66" cy="47" r="6"/><path d="M38 72q12 9 24 0" ${L}/><path d="M22 28q8-7 17-3M61 25q9-4 17 3" ${L}/>`],
   清:['水很乾淨',`<path d="M24 22L31 90H65L72 22z" ${L}/><path d="M27 44q10-7 21 0t21 0" ${L}/><path d="M86 14v16M78 22h16M88 52v10M83 57h10" ${L}/>`]};
  for(const k in MEAN)ICON['字'+k]=MEAN[k];
  const icC={},icon=async(c,mm)=>{if(!ICON[c])return '';if(!icC[c])icC[c]=await png(400,400,async g=>{const im=new Image();im.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 100 100">${ICON[c][1]}</svg>`);await im.decode();g.drawImage(im,0,0)});return pic(icC[c],mm,mm,ICON[c][0])};
  const diff=x=>x.p[0]===P?x.p[1]:x.p[0],di=x=>x.p[0]===P?1:0,H=900,Bx=900,mid={jc:'center'};
  const [m,a,b,c]=it,pm=pos(m),sub=`都有「${P}」的字　${bookName(book)}`,nm='班級＿＿＿＿　姓名＿＿＿＿＿＿',dt='日期＿＿＿＿＿＿';
  const op=t=>tc(620,p(R(t,18),mid)),ch=async(w,c,sz=34,o={})=>tc(w,p(await part(c,sz),mid),o),bx=async(t,w=Bx)=>tc(w,p(t?await part(t,34,'B5B5B5'):'',mid),{box:1}),wd=async(x,w,hole)=>tc(w,p(await word(x,20,hole)));
  /* 圖示格：圖在左、意思在右 */
  const ic=async(x,w,mm=12.5,txt=1)=>tc(w,p((txt?'':R('  ',12))+await icon(diff(x),mm)+(txt&&ICON[diff(x)]?R(' '+ICON[diff(x)][0],11):'')));
  /* 所有字排成一欄：每一直行放同一種東西，上下可以對照 */
  const list=async(cols,xs,f,h=H)=>tbl(cols,await Promise.all(xs.map(async x=>tr((await Promise.all(await f(x))).join(''),h))));
  const gapRow=(cols,h=90)=>tr(cols.map(w=>tc(w,p('',{line:20,exact:1}))).join(''),h);
  const spaced=async(cols,xs,f,h=H)=>{const o=[];for(const [i,x] of xs.entries()){if(i)o.push(gapRow(cols));o.push(tr((await Promise.all(await f(x))).join(''),h))}return tbl(cols,o)};
  const head=(t,r1,r2,brk)=>p('',{brk,line:20,exact:1})+tbl([900,4600,4240],[tr(tc(900,p(pic(zb,13,16.3,'字寶')))+tc(4600,p(R(t,22,{b:1}))+p(R(sub,12)))+tc(4240,p(R(r1,12),{jc:'right',af:120})+(r2?p(R(r2,12),{jc:'right'}):'')),980)])+p('',{bottom:1,line:60,exact:1});
  const sec=(t,s)=>p(R(`　${t}　`,16,{b:1,inv:1})+R(`　${s}`,12.5),{bf:150,af:90}),st=(n,t,s,r)=>p(R(`${n} ${t}`,14,{b:1})+R(`　${s}`,12)+(r?'<w:r><w:tab/></w:r>'+r:''),{bf:130,af:80,tab:!!r});
  const say=async s=>{let o='';for(const x of s)o+=typeof x==='string'?R(x,14):await part(x[0],16);return o};
  const sc=R(`答對＿＿／${it.length}`,12),nw=nm;let d='';
  /* 正面：看老師做、一起做 */
  const pw=(c,w,mm)=>icon(c,mm).then(r=>tc(w,p(r,mid))),tx=(t,w)=>tc(w,p(R(t||'',11))),gp=w=>tc(w,p(''));
  const c1=[1900,880,360,880,820,940,360,900,860,1500],hd=['語詞','字','','不一樣','部件的意思','','','一樣','字的意思',''];
  d+=head('部件計算機',nm,dt)+sec('看老師做','先看、先聽，比比看哪裡一樣、哪裡不一樣');
  {const hc=tc(1900,p(R('語詞',11,{color:'444444'})))+tc(880,p(R('字',11,{color:'444444'}),mid))+gp(360)+tc(880,p(R('不一樣',11,{color:'444444'}),mid))+tc(1760,p(R('部件的意思',11,{color:'444444'})),{span:2})+gp(360)+tc(900,p(R('一樣',11,{color:'444444'}),mid))+tc(2360,p(R('字的意思',11,{color:'444444'})),{span:2});
   const eq=t=>tc(360,p(R(t,18),mid)),rows=[tr(hc,310)];
   for(const x of it)rows.push(tr([await wd(x,1900),await ch(880,x.c),eq('＝'),await ch(880,diff(x)),await pw(diff(x),820,11.5),tx((ICON[diff(x)]||[])[0],940),eq('＋'),tc(900,p(await part(P,34),mid),{fill:'E4E4E4'}),await pw('字'+x.c,860,12.5),tx((MEAN[x.c]||[])[0],1500)].join(''),800));
   d+=tbl([W],[tr(tc(W,tbl(c1,rows)+p(await say([[m.c],`的${pm[0]}是`,[m.p[0]],`，${pm[1]}是`,[m.p[1]],`，合起來就是${m.w}的`,[m.c],'。']),{bf:90,af:60,jc:'center'})),4000,'atLeast')],{frame:1,pad:110});}
  d+=p(R('比一比',14,{b:1})+R('　每個字都有的部件是＿＿＿＿。把不一樣的部件圈起來。',13),{bf:110});
  const E=[800,330,Bx,330,Bx],F=[800,330,Bx,760,330,800],e3=(t,w=330)=>tc(w,p(R(t,18),mid)),c2=[1900,...E,480,...F];
  d+=sec('一起做','跟老師一起說，再寫');
  d+=tbl([1900+E.reduce((a,b)=>a+b)+480,F.reduce((a,b)=>a+b)],[tr(tc(5760+(Bx-900)*2-10,p(R('① 描一描',14,{b:1})+R('　照著灰色的字描',12)))+tc(F.reduce((a,b)=>a+b),p(R('② 補一塊',14,{b:1})+R('　看圖想，少了哪一塊？',12))),400)]);
  {const R2=[c,a,m,b],o=[];for(let i=0;i<it.length;i++){const x=it[i],y=R2[i%4];if(i)o.push(gapRow(c2,70));
    o.push(tr([await wd(x,1900),await ch(800,x.c),e3('＝'),await bx(diff(x)),e3('＋'),await bx(P),gp(480),await ch(800,y.c),e3('＝'),await bx(),await pw(diff(y),760,11.5),e3('＋'),await ch(800,P)].join(''),H))}d+=tbl(c2,o);}
  const pick=[600,300,600,300,Bx,100,1880],c3=[...pick,W-2*pick.reduce((a,b)=>a+b),...pick];
  const P1=async x=>[await ch(600,diff(x),30),e3('＋',300),await ch(600,P,30),e3('＝',300),await bx(),gp(100),await wd(x,1880,1)].join('');
  d+=st('③','選一選','從字庫選一個字寫進去',R('字庫：',12)+R([a,c,b,m].map(x=>x.c).join('　'),20,{k:1}))+tbl(c3,[tr(await P1(b)+gp(c3[7])+await P1(a),H),gapRow(c3,70),tr(await P1(m)+gp(c3[7])+await P1(c),H)]);
  /* 反面：自己做 */
  const B2=1060,own=[1000,480,1000,480,B2,250,2100],oS=own.reduce((a,b)=>a+b),dw=W-oS-300;
  d+=p(R('　自己做　',16,{b:1,inv:1})+R('　自己想、自己寫，寫完再對答案',12.5)+'<w:r><w:tab/></w:r>'+R(`部件計算機（反面）`,11),{brk:1,tab:1,bottom:1,af:60});
  d+=tbl([oS+300,dw],[tr(tc(oS+300,p(R('① 拼起來',14,{b:1})+R('　兩個部件合起來是什麼字？　',12)+sc))+tc(dw,p(R('② 畫一畫',14,{b:1}))),440)]);
  {const o=[];for(const [i,x] of [c,b,m,a].entries()){if(i)o.push(gapRow([oS],90));o.push(tr([await ch(1000,diff(x)),e3('＋',480),await ch(1000,P),e3('＝',480),await bx('',B2),gp(250),await wd(x,2100,1)].join(''),1060))}
   const inner=tbl(own,o.map((r,i)=>i%2?gapRow(own,90):r));
   d+=tbl([oS+300,dw],[tr(tc(oS+300,inner+p('',{line:20,exact:1}),{va:'top'})+tc(dw,p(R('選一個字，畫出它的意思。',11),{bf:80,jc:'center'})+p(R('我選的字：＿＿＿',11),{jc:'center'}),{box:1,va:'top'}),4560,'atLeast')]);}
  d+=p(R('沿虛線往後摺，看不到上面再寫',11),{top:1,jc:'center',bf:300,af:120})+st('③','看注音寫字','想想看怎麼寫，再想一個有這個字的語詞',sc);
  {const c4=[1150,B2,520,2650,W-4320-B2];d+=await spaced(c4,[b,a,m,c],async x=>{const t=chars(x.w),k=t.findIndex(y=>[...y][0]===x.c),f=async ys=>{let s='';for(const y of ys)s+=R([...y][0],30,{k:1})+await zy(y,11.2);return s};return [tc(c4[0],p(await f(t.slice(0,k)),{jc:'right'})),bx('',B2),tc(520,p(await zy(t[k],12),{jc:'right'})),tc(2650,p(await f(t.slice(k+1)))),tc(c4[4],p(R('語詞：＿＿＿＿＿＿＿＿',14)))]},1060);}
  /* 老師用 */
  const T=(w,runs)=>tc(w,runs.map((r,i)=>p(r,{bf:i?30:30,af:20,line:270})).join(''),{va:'top'});const Tg=(w,r)=>tc(w,p(r,{bf:40,af:40}),{va:'top',fill:'EEEEEE'}),tw=[1350,5890,2500],B=t=>R(t,12,{b:1}),N=async(...s)=>{let o='';for(const x of s)o+=typeof x==='string'?R(x,12):await part(x[0],14);return o};
  d+=head('教學步驟','老師用','',1)+p('',{line:160,exact:1})+tbl(tw,[
   tr(Tg(1450,B('階段'))+Tg(6090,B('老師怎麼說、怎麼做'))+Tg(2200,B('給的提示'))),
   tr(Tg(1450,B('看老師做'))+T(6090,[await N('指著字說：「這個字是',[m.c],`，${m.w}的`,[m.c],`。${pm[0]}是`,[m.p[0]],`，${pm[1]}是`,[m.p[1]],'，合起來就是',[m.c],'。」其他字照著做。'),await N('指著圖說：「',[diff(m)],`的意思是${(ICON[diff(m)]||[''])[0]}。」再指右邊的圖說：「`,[m.c],`是${(MEAN[m.c]||[''])[0]}。」請學生說說看，兩張圖有什麼關係。`),await N('由上往下比：「這幾個字都有',[P],'，不一樣的是哪一塊？」')])+T(2200,[await N('答案和圖全部印出來')])),
   tr(Tg(1450,B('一起做'))+T(6090,[B('① 描一描')+await N('：一起說「',[a.c],`的${pos(a)[0]}是`,[a.p[0]],`，${pos(a)[1]}是`,[a.p[1]],'」，邊說邊描。'),B('② 補一塊')+await N('：指著圖問「這是什麼？是哪一個部件？」等學生說完再寫。'),B('③ 選一選')+await N('：問「',[b.p[0]],'和',[b.p[1]],'合起來是什麼字？」學生從字庫選。')])+T(2200,[await N('① 灰字和圖'),await N('② 圖和一塊部件'),await N('③ 只給字庫')])),
   tr(Tg(1450,B('自己做'))+T(6090,[await N('翻到反面。學生自己寫，老師先不提示，寫完再一起對答案。做第 ③ 題前，先沿虛線往後摺。')])+T(2200,[await N('① 只給部件和語詞'),await N('③ 只給注音和語詞')]))],{grid:1,pad:110});
  const h2=(t)=>p(R(t,14,{b:1}),{bf:120,af:10});
  d+=h2('寫錯了怎麼辦')+p(R('馬上告訴學生正確答案 → 一起說一次、寫一次 → 請學生自己再做一次。',12),{line:260});
  d+=h2('什麼時候翻到反面')+p(R('「一起做」的題目，學生不太需要老師幫忙就能答對。「自己做」還會錯的字，回到正面再練。',12),{line:260});
  d+=h2('圖示要注意')+p(R('左邊的圖是部件的意思，右邊的圖是字的意思。有些字看不太出關係，例如猜和狗，不用勉強解釋。',12),{line:260});
  d+=h2('解答');{const A=[];for(let i=0;i<it.length;i+=2){let r='';for(const x of [it[i],it[i+1]])r+=tc(4870,p(x?await N([x.c],'＝',[x.p[0]],'＋',[x.p[1]],`（${x.w}）`):''));A.push(tr(r,400,'atLeast'))}d+=tbl([4870,4870],A)}
  const au=it.filter(x=>!x.ok).map(x=>x.c).join('、');if(au)d+=p(R('電腦自動拆的字，請先看一下對不對：'+au,11),{bf:160});
  if(fmt){
    const used=Object.entries(ST).filter(([,s])=>!s.name.startsWith('文字')),find=n=>used.find(([,s])=>s.name===n);
    const SMP={要學的字:m.c,描的灰字:m.p[1],示範的字:m.c,語詞的字:m.w,看注音寫字的字:m.w[0],階段標籤:'　看老師做　',小題名稱:'① 描一描',階段說明:'跟老師一起說，再寫',說明文字:'照著灰色的字描',學習單標題:'部件計算機',老師說的話:'的左邊是',老師說的字:m.c,算式符號:'＝　＋',小字:'沿虛線往後摺',比一比說明:'每個字都有的部件是',表格標題:'階段',內文的字:m.c,欄位名稱:'一樣'};
    const fw=[2300,2900,2340,2200],cell=(w,r,o={})=>tc(w,p(r,{bf:30,af:30}),o),hh=ts=>tr(ts.map((t,i)=>cell(fw[i],R(t,12,{b:1}),{fill:'EEEEEE'})).join('')),row=(n,ex,now)=>tr(cell(fw[0],R(n,12))+cell(fw[1],ex)+cell(fw[2],R(now,12))+cell(fw[3],''));
    const order=['學習單標題','階段標籤','階段說明','小題名稱','說明文字','示範的字','要學的字','描的灰字','語詞的字','看注音寫字的字','算式符號','老師說的話','老師說的字','比一比說明','欄位名稱','小字'];
    const raw=(id,t)=>`<w:r><w:rPr><w:rStyle w:val="${id}"/><w:rFonts w:hint="eastAsia"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
    d=head('學習單格式設定表','老師用','').replace(X(sub),'以後的新學習單都照這份的格式做')+p(R('直接改「現在的樣子」那一格（換字型、改大小、改粗細），或把想要的寫在「想改成」。改好後把檔案傳給 Claude。',12),{bf:140,af:120,line:260});
    d+=p(R('一、文字',14,{b:1}),{bf:60,af:60})+tbl(fw,[hh(['用在哪裡','現在的樣子','字型和大小','想改成']),...order.map(find).filter(Boolean).map(([k,s])=>row(s.name,raw(s.id,SMP[s.name]||s.name),`${k.includes('k')?K:U} ${parseFloat(k.replace('B5B5B5','').replace('444444',''))} 點`))],{grid:1,pad:110});
    d+=p(R('二、格子、圖和頁面',14,{b:1}),{brk:1,af:60})+tbl(fw,[hh(['項目','說明','現在','想改成']),
      ...[['作答格','學生寫字的方格','正面 1.6、反面 1.9 公分'],['作答格的線','要不要加十字虛線','只有外框'],['圖示','部件的意思圖、字的意思圖','約 1.2 公分，黑白線條'],['注音','放在字的右邊、直排','每個語詞都有'],['相同的部件','示範表裡的「一樣」那一欄','淺灰底'],['份量','生字上下排成一欄對照','4 個字，一張紙兩面'],['紙張','A4 直式','上 1.5、下 1.2、左右 1.9 公分'],['頁首','字寶、標題、班級、姓名、日期','只在正面'],['顏色','方便影印','全部黑白']].map(([a,b,c])=>row(a,R(b,12),c))],{grid:1,pad:110});
    d+=p(R('三、每一份學習單的順序',14,{b:1}),{bf:260,af:60})+tbl(fw,[hh(['階段','內容','給的提示','想改成']),
      ...[['看老師做','老師示範，學生看和聽','答案和圖全部印出來'],['一起做 ①','描一描','灰字和圖'],['一起做 ②','補一塊','圖和一塊部件'],['一起做 ③','選一選','只給字庫'],['自己做 ①','拼起來','只給部件和語詞'],['自己做 ②','畫一畫','沒有'],['自己做 ③','看注音寫字、想語詞','只給注音和語詞'],['老師用','教學步驟、寫錯怎麼辦、解答','']].map(([a,b,c])=>row(a,R(b,12),c))],{grid:1,pad:110});
    d+=p(R('四、其他想加或想拿掉的',14,{b:1}),{bf:260,af:60})+tbl([W],[tr(tc(W,p('')),2200)],{frame:1});
  }
  const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',XH='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',RT='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',PK='http://schemas.openxmlformats.org/package/2006/';
  const files={'[Content_Types].xml':`${XH}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
   '_rels/.rels':`${XH}<Relationships xmlns="${PK}relationships"><Relationship Id="r1" Type="${RT}officeDocument" Target="word/document.xml"/></Relationships>`,
   'word/_rels/document.xml.rels':`${XH}<Relationships xmlns="${PK}relationships"><Relationship Id="s1" Type="${RT}styles" Target="styles.xml"/>${media.map((_,i)=>`<Relationship Id="m${i+1}" Type="${RT}image" Target="media/m${i+1}.png"/>`).join('')}</Relationships>`,
   'word/styles.xml':`${XH}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${U}" w:hAnsi="${U}" w:eastAsia="${U}"/><w:sz w:val="24"/><w:lang w:val="en-US" w:eastAsia="zh-TW"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${Object.values(ST).map(s=>`<w:style w:type="character" w:customStyle="1" w:styleId="${s.id}"><w:name w:val="學習單 ${s.name}"/><w:uiPriority w:val="1"/><w:qFormat/><w:rPr>${s.xml}</w:rPr></w:style>`).join('')}</w:styles>`,
   'word/document.xml':`${XH}<w:document ${NS}><w:body>${d}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="1083" w:bottom="700" w:left="1083" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`};
  media.forEach((b,i)=>files[`word/media/m${i+1}.png`]=b);
  /* ZIP */
  const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^c>>>8;return ~c>>>0},en=new TextEncoder(),out=[],cd=[];let off=0;
  const hdr=(sig,f)=>{const b=new Uint8Array(f.reduce((s,[n])=>s+n,0)+4),v=new DataView(b.buffer);v.setUint32(0,sig,true);let o=4;for(const [n,x] of f){n===4?v.setUint32(o,x,true):v.setUint16(o,x,true);o+=n}return b};
  for(const [n,s] of Object.entries(files)){const nb=en.encode(n),b=typeof s==='string'?en.encode(s):s,cr=crc(b),f=[[2,20],[2,0x800],[2,0],[2,0],[2,0x5c21],[4,cr],[4,b.length],[4,b.length],[2,nb.length],[2,0]],h=hdr(0x04034b50,f);out.push(h,nb,b);cd.push(hdr(0x02014b50,[[2,20],...f,[2,0],[2,0],[2,0],[4,0],[4,off]]),nb);off+=h.length+nb.length+b.length}
  const cs=cd.reduce((s,x)=>s+x.length,0),n=Object.keys(files).length;
  return new Blob([...out,...cd,hdr(0x06054b50,[[2,0],[2,0],[2,n],[2,n],[4,cs],[4,off],[2,0]])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
