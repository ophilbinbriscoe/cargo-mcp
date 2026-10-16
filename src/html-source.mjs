// Cargo Code View alphabetizes attributes. Ignore only order/spacing between
// unique attributes, retaining their literal names, values and quoting. Text,
// comments, raw-text elements, closing tags and malformed markup stay exact.
function openingTag(tag){
 const start=tag.match(/^<([A-Za-z][A-Za-z0-9:_-]*)/);if(!start)return tag;
 let i=start[0].length;const attributes=[],names=new Set();
 while(i<tag.length){
  const gap=tag.slice(i).match(/^\s*/)[0];i+=gap.length;
  if(tag.slice(i)==='>'||tag.slice(i)==='/>')return '<'+start[1]+(attributes.length?' '+attributes.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).map(a=>a.raw).join(' '):'')+tag.slice(i);
  if(!gap)return tag;
  const begin=i,name=tag.slice(i).match(/^[A-Za-z_:][A-Za-z0-9_:.-]*/)?.[0];if(!name||names.has(name.toLowerCase()))return tag;names.add(name.toLowerCase());i+=name.length;
  const afterName=i;i+=tag.slice(i).match(/^\s*/)[0].length;
  if(tag[i]==='='){
   i++;i+=tag.slice(i).match(/^\s*/)[0].length;
   if(tag[i]==='"'||tag[i]==="'"){const quote=tag[i++],end=tag.indexOf(quote,i);if(end<0)return tag;i=end+1;}
   else{const value=tag.slice(i).match(/^[^\s"'`=<>]+/)?.[0];if(!value)return tag;i+=value.length;}
  }else i=afterName;
  attributes.push({name,raw:tag.slice(begin,i)});
 }
 return tag;
}
export function normalizeHTMLAttributeOrder(source){
 if(typeof source!=='string')return source;
 let i=0,result='';
 while(i<source.length){
  const at=source.indexOf('<',i);if(at<0){result+=source.slice(i);break;}result+=source.slice(i,at);
  if(source.startsWith('<!--',at)){const end=source.indexOf('-->',at+4);if(end<0){result+=source.slice(at);break;}result+=source.slice(at,end+3);i=end+3;continue;}
  if(source.startsWith('<!',at)||source.startsWith('<?',at)){result+=source.slice(at);break;}
  const name=source.slice(at).match(/^<([A-Za-z][A-Za-z0-9:_-]*)(?=[\s/>])/);if(!name){result+='<';i=at+1;continue;}
  let end=at+name[0].length,quote=null;
  for(;end<source.length;end++){const c=source[end];if(quote){if(c===quote)quote=null;}else if(c==='"'||c==="'")quote=c;else if(c==='>')break;}
  if(end===source.length){result+=source.slice(at);break;}
  result+=openingTag(source.slice(at,end+1));i=end+1;
  if(/^(script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext)$/i.test(name[1])){
   if(/^plaintext$/i.test(name[1])){result+=source.slice(i);break;}
   const close=new RegExp('</'+name[1]+'\\s*>','ig');close.lastIndex=i;const match=close.exec(source);
   if(!match){result+=source.slice(i);break;}result+=source.slice(i,close.lastIndex);i=close.lastIndex;
  }
 }
 return result;
}
export const actionComparable=(op,value)=>op.action==='code.page_html'?normalizeHTMLAttributeOrder(value):value;
