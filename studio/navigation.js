'use strict';
// Only fragment routes taken from the public content registry may cross the two local origins.
function createStudioNavigation(config){
 const routes=new Set(config.routes);
 const normalize=value=>routes.has(value)?value:'';
 const current=()=>normalize(location.hash);
 const query=new URLSearchParams(location.search);
 const returnRoute=normalize(query.get('return')||'');
 function studio(route=returnRoute,flow=false){
  const url=new URL('/studio/',config.author);if(normalize(route))url.searchParams.set('return',normalize(route));if(flow)url.searchParams.set('portraitFlow','1');return url.href;
 }
 function site(route=returnRoute){return config.site+'/'+normalize(route)}
 function author(route,action='',back=returnRoute){
  const url=new URL('/',config.author);url.searchParams.set('return',normalize(back));
  if((action==='project'&&route==='#projects/arefevpro')||(action==='journal'&&route==='#journal'))url.searchParams.set('studioAction',action);
  url.hash=normalize(route);return url.href;
 }
 function remove(flag){const url=new URL(location.href);if(url.searchParams.has(flag)){url.searchParams.delete(flag);history.replaceState(history.state,'',url.href)}}
 return {current,returnRoute,hasReturn:query.has('return'),site,studio,author,remove};
}
