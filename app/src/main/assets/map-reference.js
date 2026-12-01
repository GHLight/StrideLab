'use strict';
// WGS84 map references anchor explicitly labelled synthetic research routes.
(()=>{
  let enabled=false,viewReady=false,z=2,center=[0,0],nodes=[],gesture=null,request=0,chosenPlace='',userLocation=null,userAccuracy=null,locationPending=false,autoRecenter=false,undoStack=[],redoStack=[];
  const pointers=new Map(),map=$('referenceMap'),tiles=$('tiles'),overlay=$('referenceOverlay'),msg=$('mapMsg');
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),limit=85.05112878,world=(zoom=z)=>256*2**zoom;
  const wrap=x=>((x+180)%360+360)%360-180;
  function project(p,zoom=z){const s=world(zoom),lat=clamp(p[0],-limit,limit)*Math.PI/180;return [(p[1]+180)/360*s,(1-Math.asinh(Math.tan(lat))/Math.PI)/2*s];}
  function unproject(p,zoom=z){const s=world(zoom);return [clamp(Math.atan(Math.sinh(Math.PI*(1-2*clamp(p[1],0,s)/s)))*180/Math.PI,-limit,limit),wrap(p[0]/s*360-180)];}
  function distance(a,b){const rad=Math.PI/180,dlat=(b[0]-a[0])*rad,dlon=(b[1]-a[1])*rad,k=Math.sin(dlat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dlon/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(clamp(k,0,1)));}
  const controls=document.createElement('div');
  controls.innerHTML='<div class="toolbar" style="flex-wrap:nowrap"><input id="mapSearch" type="search" placeholder="搜索学校、道路或地名" aria-label="搜索地名" style="min-width:0;flex:1"><button id="mapSearchGo">搜索</button></div><div id="mapSearchResults" hidden></div>';
  controls.className='map-search-panel';controls.querySelector('.toolbar').classList.add('map-search-row');$('mapPanel').prepend(controls);
  // The dated product is optional; no borrowed or embedded service credentials.
  let imageryToken='';
  const esriBase='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
  const geovisBase='https://api.open.geovisearth.com';
  const providers={
    street:{name:'街道地图',max:19,url:(z,x,y)=>'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png',credit:'© OpenStreetMap contributors'},
    satellite:{name:'卫星影像 · Esri',max:19,url:(z,x,y)=>esriBase+'/tile/'+z+'/'+y+'/'+x,credit:'Source: Esri, Vantor, Earthstar Geographics, GIS User Community'},
    geovis2026:{name:'星图2026',max:18,url:(z,x,y)=>geovisBase+'/pj/base/v1/img/'+z+'/'+x+'/'+y+'?format=webp&tmsIds=w&token='+encodeURIComponent(imageryToken),credit:'影像来源：星图云开放平台 · 影像图2026（产品名称，不代表所有瓦片拍摄于2026年）'}
  };
  let provider='street';try{let saved=localStorage.getItem('stridelab.reference.provider');if(saved==='osm')saved='street';if(saved==='geovis2026')saved='satellite';if(Object.hasOwn(providers,saved))provider=saved;}catch(e){}
  const layer=document.createElement('label');layer.className='field';layer.innerHTML='<span>底图</span><select id="mapProvider"><option value="street">街道地图</option><option value="satellite">卫星影像</option><option value="geovis2026">星图2026</option></select>';controls.append(layer);
  const auth=document.createElement('div');auth.id='imageryAuth';auth.hidden=true;auth.innerHTML='<label class="field"><span>星图云应用 Token（本次会话）</span><input id="imageryToken" type="password" autocomplete="off" maxlength="512" placeholder="填写自己的授权 Token"></label><button id="imageryConnect" class="wide" type="button">加载星图影像</button><p class="hint">不保存或打包 Token。16级全球覆盖，中国大陆部分区域支持17–18级；商业使用须取得相应授权。影像日期及地物对齐须现场核验。</p>';controls.append(auth);
  const attribution=map.querySelector('.attribution');attribution.style.maxWidth='calc(100% - 12px)';attribution.style.fontSize='9px';
  const credits=document.createElement('details');credits.className='hint';credits.innerHTML='<summary>底图来源与说明</summary><p id="mapCredits"></p><p>联网请求会向所选地图服务发送当前视野瓦片请求；未上传模拟记录。底图切换不会改变已保存的坐标；不同影像可能存在测绘配准误差。</p>';controls.append(credits);
  const imageInfo=document.createElement('div');imageInfo.id='imageryInfo';imageInfo.hidden=true;imageInfo.innerHTML='<button id="imageryInspect" class="wide" type="button">查询当前影像拍摄信息</button><p id="imageryDate" class="hint" aria-live="polite">未查询拍摄日期</p>';controls.append(imageInfo);
  let metadataRequest=0,metadataView='';
  function currentTileZoom(){return Math.min(providers[provider].max,Math.floor(z));}
  function imageViewKey(){return provider+':'+currentTileZoom()+':'+center.map(n=>n.toFixed(7)).join(',');}
  function refreshImageryInfo(){
    imageInfo.hidden=provider==='street';
    $('imageryInspect').disabled=!enabled||!viewReady||provider==='street'||(provider==='geovis2026'&&!imageryToken);
    const key=imageViewKey();if(metadataView!==key){metadataView=key;metadataRequest++;$('imageryDate').textContent='当前中心点拍摄日期：未查询';}
  }
  function showProvider(){
    const p=providers[provider];$('mapProvider').value=provider;$('mapCredits').textContent=p.credit;
    auth.hidden=provider!=='geovis2026';
    attribution.textContent=provider==='street'?'© OpenStreetMap contributors':provider==='satellite'?'Esri · Vantor · Earthstar Geographics':'影像：星图云 · 2026版';
    refreshImageryInfo();
  }
  function reloadLayer(){metadataRequest++;metadataView='';tiles.replaceChildren();showProvider();draw();}
  showProvider();$('mapProvider').onchange=()=>{const selected=$('mapProvider').value;if(!Object.hasOwn(providers,selected))return;provider=selected;try{localStorage.setItem('stridelab.reference.provider',provider==='geovis2026'?'satellite':provider);}catch(e){}reloadLayer();};
  $('imageryConnect').onclick=()=>{imageryToken=$('imageryToken').value.trim();$('imageryToken').value='';reloadLayer();};
  window.StrideImageryMetadata=(id,ok,payload)=>{
    if(id!==metadataRequest||metadataView!==imageViewKey()||!enabled)return;
    const out=$('imageryDate');
    if(!ok){out.textContent='影像日期暂不可查询（网络、授权或服务限制）';return;}
    try{
      const data=typeof payload==='string'?JSON.parse(payload):payload;
      if(provider==='geovis2026'){
        const item=Array.isArray(data)?data[0]:null;
        if(!item||typeof item.datatime!=='string'||!item.datatime.trim())throw Error('no capture date');
        out.textContent='服务商返回的中心点元数据：'+item.datatime+(item.satellite?' · '+String(item.satellite):'')+'；接口未注明是否对应2026版瓦片，须复核。';
      }else{
        if(!Array.isArray(data.features))throw Error('invalid metadata');
        const entries=[];
        for(const row of data.features){
          const a=row.attributes||{};let date='';
          if(typeof a.SRC_DATE2==='number'&&Number.isFinite(a.SRC_DATE2)&&a.SRC_DATE2>0){const d=new Date(a.SRC_DATE2);if(Number.isFinite(d.getTime()))date=d.toISOString().slice(0,10);}
          if(!date&&/^\d{8}$/.test(String(a.SRC_DATE||''))){const s=String(a.SRC_DATE);const iso=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);const d=new Date(iso+'T00:00:00Z');if(Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso)date=iso;}
          if(date)entries.push(date+(a.NICE_NAME?' · '+String(a.NICE_NAME):'')+(typeof a.SRC_RES==='number'&&a.SRC_RES>0?' · '+a.SRC_RES+' m':''));
        }
        const unique=[...new Set(entries)];if(!unique.length)throw Error('no capture date');
        out.textContent='中心点影像元数据（可能含多个来源）：'+unique.slice(0,8).join('；')+(unique.length>8?'；另有'+(unique.length-8)+'条':'')+'。不代表整个视野。';
      }
    }catch(e){out.textContent='服务商未返回可确认的拍摄日期。';}
  };
  $('imageryInspect').onclick=()=>{
    if($('imageryInspect').disabled)return;const zoom=currentTileZoom();
    if(provider==='satellite'&&(zoom<10||zoom>23)||provider==='geovis2026'&&(zoom<14||zoom>18)){$('imageryDate').textContent='当前缩放级别不支持影像元数据，请放大地图后查询。';return;}
    const id=++metadataRequest,source=provider,lat=center[0],lon=center[1];
    $('imageryDate').textContent='正在查询当前中心点影像信息…';
    if(window.StrideAndroid&&typeof StrideAndroid.imageryMetadata==='function'){StrideAndroid.imageryMetadata(source,lat,lon,zoom,source==='geovis2026'?imageryToken:'',id);return;}
    const url=source==='satellite'?esriBase+'/'+(28-zoom)+'/query?'+new URLSearchParams({f:'json',where:'1=1',geometry:lon+','+lat,geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'SRC_DATE,SRC_DATE2,SRC_RES,NICE_NAME',returnGeometry:'false'}):geovisBase+'/v2/basedatainfo/map/meta?'+new URLSearchParams({lon,lat,zoomLevel:zoom,token:imageryToken});
    fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)}).then(r=>{if(!r.ok)throw Error('request failed');return r.json();}).then(d=>window.StrideImageryMetadata(id,true,d)).catch(()=>window.StrideImageryMetadata(id,false,null));
  };

  const HUD=document.createElement('div');HUD.style.cssText='position:absolute;top:8px;left:8px;background:#fafaf6ed;border:1px solid #dce2da;border-radius:8px;padding:4px 7px;font-size:11px;pointer-events:none;z-index:2';map.append(HUD);
  const zoomControls=document.createElement('div');zoomControls.style.cssText='position:absolute;right:8px;top:8px;display:grid;gap:4px;z-index:3';
  zoomControls.innerHTML='<button id="mapPlus" aria-label="放大地图" style="width:42px;height:42px;font-size:23px;padding:0">+</button><button id="mapMinus" aria-label="缩小地图" style="width:42px;height:42px;font-size:23px;padding:0">−</button>';
  zoomControls.className='map-floating-zoom';map.append(zoomControls);
  map.classList.add('navigation-map');map.hidden=false;
  const coordinateDetails=document.createElement('details');coordinateDetails.className='coordinate-details';const coordinateSummary=document.createElement('summary');coordinateSummary.textContent='手动坐标与地图工具';coordinateDetails.append(coordinateSummary);const coordinateGrid=$('mapLat').closest('.grid');coordinateGrid.before(coordinateDetails);coordinateDetails.append(coordinateGrid,$('mapCenter'));
  const footer=document.createElement('p');footer.className='hint';footer.textContent='单指平移，双指缩放；把中心准星对准地物后再添加。超过所选图源的原生瓦片级别只放大图像，不新增细节。';map.after(footer);
  const retry=document.createElement('button');retry.textContent='重试底图';retry.className='wide';retry.hidden=true;footer.after(retry);
  const place=document.createElement('p');place.className='hint';retry.after(place);
  function waitingForPosition(){
    map.hidden=false;msg.hidden=false;msg.textContent=locationPending?'正在获取当前位置…定位完成后显示底图。':'尚未确定地图位置。请搜索地名，再点击“前往此位置”；也可点击当前位置重试。';
    HUD.textContent='等待选择位置';zoomControls.hidden=true;attribution.hidden=true;fitButton.disabled=true;scaleBar.hidden=true;refreshImageryInfo();
    $('mapLat').value='';$('mapLon').value='';$('mapLat').placeholder='尚未定位';$('mapLon').placeholder='尚未定位';
    $('mapAdd').disabled=$('mapMove').disabled=insertButton.disabled=true;
  }
  function saveView(){if(!viewReady)return;try{localStorage.setItem('stridelab.reference.view',JSON.stringify({center,z}));}catch(e){}}
  function restoreView(){try{let v=JSON.parse(localStorage.getItem('stridelab.reference.view')||'null');if(v&&Array.isArray(v.center)&&v.center.length===2&&v.center.every(Number.isFinite)&&Number.isFinite(v.z)){center=[clamp(v.center[0],-limit,limit),wrap(v.center[1])];z=clamp(v.z,2,22);return true;}}catch(e){}return false;}
  const draftKey='stridelab.reference.draft.v1';
  let lastValidInterpolationCount=60;
  function snapshotRef(){const input=$('mapInterpolationCount'),v=Number(input.value),minimum=Math.max(nodes.length,$('mapClosed').checked?3:2);if(input.value.trim()!==''&&Number.isInteger(v)&&v>=minimum&&v<=1000)lastValidInterpolationCount=v;return {nodes:nodes.map(p=>p.slice()),closed:$('mapClosed').checked,interpolation:{mode:$('mapInterpolation').value,count:Math.max(minimum,lastValidInterpolationCount),smoothness:Number($('mapSmoothness').value),nominal_m:$('nominalRouteLength').value.trim()===''?null:Number($('nominalRouteLength').value)}};}
  function applyInterpolation(v){const x=v?.interpolation;if(!x)return;if(['linear','smooth'].includes(x.mode))$('mapInterpolation').value=x.mode;if(Number.isInteger(x.count)&&x.count>=2&&x.count<=1000){$('mapInterpolationCount').value=x.count;lastValidInterpolationCount=x.count;}if(Number.isFinite(x.smoothness)&&x.smoothness>=0&&x.smoothness<=100)$('mapSmoothness').value=x.smoothness;$('nominalRouteLength').value=Number.isFinite(x.nominal_m)&&x.nominal_m>0?x.nominal_m:'';}
  function persistDraft(){try{localStorage.setItem(draftKey,JSON.stringify(snapshotRef()));}catch(e){$('mapStatus').textContent='草稿保存失败，请手动保存参考点。';}}
  function loadDraft(){try{const v=JSON.parse(localStorage.getItem(draftKey)||'null');if(v&&Array.isArray(v.nodes)&&v.nodes.length<=120&&v.nodes.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=limit&&Math.abs(p[1])<=180)){nodes=v.nodes;$('mapClosed').checked=v.closed!==false;applyInterpolation(v);return true;}}catch(e){}return false;}
  function restoreRef(s){nodes=s.nodes.map(p=>p.slice());$('mapClosed').checked=s.closed;applyInterpolation(s);persistDraft();draw();stats();}
  function mutateRef(fn){undoStack.push(snapshotRef());if(undoStack.length>100)undoStack.shift();redoStack=[];fn();const field=$('mapInterpolationCount'),minimum=Math.max(nodes.length,$('mapClosed').checked?3:2);if(document.activeElement!==field&&field.value.trim()!==''&&Number.isInteger(Number(field.value))&&Number(field.value)<minimum)field.value=minimum;persistDraft();draw();stats();}
  const redoButton=document.createElement('button');redoButton.id='mapRedo';redoButton.textContent='重做';$('mapUndo').after(redoButton);
  const insertButton=document.createElement('button');insertButton.id='mapInsert';insertButton.textContent='在所选点后插入准星';$('mapMove').after(insertButton);
  const earlier=document.createElement('button'),later=document.createElement('button');earlier.id='mapNodeEarlier';later.id='mapNodeLater';earlier.textContent='所选点前移';later.textContent='所选点后移';$('mapReverse').after(earlier,later);
  function moveOrder(delta){const i=Number($('mapNode').value),j=i+delta;if(i<0||j<0||i>=nodes.length||j>=nodes.length)return;mutateRef(()=>{[nodes[i],nodes[j]]=[nodes[j],nodes[i]];});$('mapNode').value=String(j);updateOrder();}
  function updateOrder(){const i=Number($('mapNode').value);earlier.disabled=i<=0||i>=nodes.length;later.disabled=i<0||i>=nodes.length-1;}
  earlier.onclick=()=>moveOrder(-1);later.onclick=()=>moveOrder(1);$('mapNode').addEventListener('change',updateOrder);
  const expandButton=document.createElement('button');expandButton.id='mapExpand';expandButton.textContent='扩大地图';expandButton.setAttribute('aria-pressed','false');
  const locateButton=$('mapLocate'),oldActions=locateButton.closest('.toolbar');
  const dock=document.createElement('div');dock.className='map-floating-actions';dock.setAttribute('role','group');dock.setAttribute('aria-label','地图操作');
  const fitButton=document.createElement('button');fitButton.id='mapFit';fitButton.textContent='全览';fitButton.setAttribute('aria-label','查看完整参考路线');fitButton.disabled=true;
  const icons={locate:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>',expand:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg>',fit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5m8 0h5v5M3 16v5h5m13-5v5h-5"/><path d="m7 15 3-6 4 5 3-4"/></svg>'};
  function decorate(button,icon,label){button.replaceChildren();button.insertAdjacentHTML('beforeend',icon);const t=document.createElement('span');t.textContent=label;button.append(t);button.setAttribute('aria-label',label);}
  decorate(locateButton,icons.locate,'当前位置');decorate(expandButton,icons.expand,'扩大地图');decorate(fitButton,icons.fit,'查看完整参考路线');
  fitButton.querySelector('span').textContent='全览';locateButton.querySelector('span').textContent='定位';expandButton.querySelector('span').textContent='扩大';
  dock.append(locateButton,fitButton,expandButton);map.append(dock);oldActions.hidden=true;$('mapZoomOut').hidden=$('mapZoomIn').hidden=true;
  expandButton.onclick=()=>{const big=map.classList.toggle('map-expanded');expandButton.setAttribute('aria-pressed',String(big));expandButton.setAttribute('aria-label',big?'恢复地图大小':'扩大地图');expandButton.querySelector('span').textContent=big?'恢复':'扩大';draw();};
  fitButton.onclick=()=>{if(!enabled||!viewReady||!nodes.length)return;const ref=project(nodes[0],0),coords=nodes.map(p=>{const v=project(p,0);return [ref[0]+((v[0]-ref[0]+384)%256)-128,v[1]];});
    const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),d=Math.min(...ys),e=Math.max(...ys);
    const target=unproject([(a+b)/2,(d+e)/2],0),width=Math.max(48,map.clientWidth-112),height=Math.max(48,map.clientHeight-140);
    const fitted=Math.min(19,Math.log2(Math.min(width/Math.max(b-a,1e-8),height/Math.max(e-d,1e-8))));
    autoRecenter=false;setCenter(target[0],target[1],clamp(fitted,2,19));};
  const scaleBar=document.createElement('div');scaleBar.id='mapScaleBar';scaleBar.className='map-scale-bar';scaleBar.hidden=true;map.append(scaleBar);
  const imageSettings=document.createElement('div');imageSettings.className='map-image-settings';imageSettings.append(auth,imageInfo,credits);map.after(imageSettings);
  const libraryKey='stridelab.reference.library.v1';
  const library=document.createElement('details');library.className='reference-library';library.innerHTML='<summary>场地收藏</summary><label class="field"><span>场地名称</span><input id="referenceName" maxlength="60" placeholder="例如：学校操场"></label><button class="wide" id="referenceFavorite">收藏当前参考路线</button><label class="field"><span>已收藏场地</span><select id="referenceSaved"><option value="">暂无收藏</option></select></label><div class="toolbar"><button id="referenceOpen">打开场地</button><button id="referenceRemove">删除收藏</button></div><p class="hint" id="referenceLibraryStatus"></p>';
  $('mapSave').closest('.toolbar').after(library);
  const shapeCard=document.createElement('div');shapeCard.className='route-preview-card';shapeCard.id='routePreviewCard';
  shapeCard.innerHTML='<h3>② 路线预览</h3><p class="hint">蓝线：插值路线 · 虚线：原始标点</p><label class="field"><span>插值方式</span><select id="mapInterpolation"><option value="linear">直线插值</option><option value="smooth">平滑插值</option></select></label><label class="field"><span>预览节点数（含原标点）</span><input id="mapInterpolationCount" type="number" min="3" max="1000" step="1" value="60"></label><label id="mapSmoothWrap" class="field" hidden><span>平滑程度</span><input id="mapSmoothness" type="range" min="0" max="100" step="5" value="50"></label><div id="mapShapePreviewBox" class="canvas" hidden><svg id="mapShapePreview" viewBox="-125 -110 250 220" aria-label="局部路线插值预览"></svg></div><label class="field"><span>标称长度（米，可留空）</span><input id="nominalRouteLength" type="number" min="1" max="100000" step="any" placeholder="仅用于测距比较"></label><p id="referenceGeometryMetrics" class="hint"></p><p id="mapShapeStatus" class="hint" aria-live="polite">请先添加参考标点。</p><button id="mapUseShape" class="primary wide" disabled>使用此参考路线 →</button><button id="mapPreviewExport" class="wide" disabled>导出参考几何 GeoJSON</button><p class="hint">超过120点仅支持预览及 GeoJSON 导出。</p>';
  const markBar=$('mapAdd').closest('.toolbar');markBar.classList.add('mark-toolbar');
  const metrics=$('mapCount').closest('.grid');metrics.classList.add('map-metrics');markBar.before(metrics);markBar.after(shapeCard);
  const editFold=document.createElement('details');editFold.id='mapEditFold';editFold.className='map-tool-fold';editFold.innerHTML='<summary>编辑节点与闭合设置</summary>';
  shapeCard.after(editFold);editFold.append($('mapNode').closest('.field'),$('mapMove').closest('.toolbar'),$('mapClosed').closest('.row'));
  const toolsFold=document.createElement('details');toolsFold.id='mapStorageFold';toolsFold.className='map-tool-fold';toolsFold.innerHTML='<summary>保存与收藏</summary>';
  editFold.after(toolsFold);toolsFold.append($('mapSave').closest('.toolbar'),library);
  const sourceStatus=$('mapStatus');sourceStatus.setAttribute('aria-live','polite');metrics.after(sourceStatus);
  $('mapAdd').textContent='添加标点';$('mapSave').textContent='保存原始参考点';
  const legend=document.createElement('p');legend.className='hint';legend.textContent='蓝线 · 插值参考路线　虚线 · 原始连线';metrics.before(legend);
  let shapeKey=null,shapeResult=null;
  function refreshShape(){
    const count=$('mapInterpolationCount'),mode=$('mapInterpolation').value;
    count.min=String(Math.max(nodes.length,$('mapClosed').checked?3:2));
    $('mapSmoothWrap').hidden=mode!=='smooth';
    const key=JSON.stringify([snapshotRef(),count.value,mode,$('mapSmoothness').value]);if(key===shapeKey)return;shapeKey=key;shapeResult=null;
    $('mapUseShape').disabled=true;$('mapPreviewExport').disabled=true;$('referenceGeometryMetrics').textContent='';$('mapShapePreviewBox').hidden=true;$('mapShapePreview').replaceChildren();
    try{if(count.value.trim()===''||!Number.isInteger(Number(count.value))||Number(count.value)<Number(count.min)||Number(count.value)>Number(count.max))throw Error('请输入 '+count.min+'–'+count.max+' 之间的整数，原标点不会丢失。');const n=Number(count.value),fn=n>120?C.previewReferenceRoute:C.referenceLocalRoute;shapeResult=fn(nodes,$('mapClosed').checked,n,mode,Number($('mapSmoothness').value)/100);
      const svg=$('mapShapePreview');svg.setAttribute('viewBox',localViewBox(shapeResult.points));
      const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',path(shapeResult.points,shapeResult.closed));p.setAttribute('fill',shapeResult.closed?'#b9ceb833':'none');p.setAttribute('stroke','#416c55');p.setAttribute('stroke-width','2.2');p.setAttribute('vector-effect','non-scaling-stroke');p.setAttribute('stroke-linejoin','round');svg.append(p);
      $('mapShapePreviewBox').hidden=false;$('mapUseShape').disabled=!!shapeResult.preview_only;$('mapPreviewExport').disabled=false;
      $('mapShapeStatus').textContent=nodes.length+' 个标点 → '+shapeResult.points.length+' 个插值节点 · '+shapeResult.length_m.toFixed(1)+' 米'+(shapeResult.closed?'闭合':'开放')+'参考几何。'+(shapeResult.preview_only?' 仅高分辨率参考预览。':'');
      const raw=nodes.reduce((sum,p,i)=>sum+(i?distance(nodes[i-1],p):0),0)+(shapeResult.closed?distance(nodes.at(-1),nodes[0]):0),nom=Number($('nominalRouteLength').value),delta=shapeResult.length_m-raw;
      $('referenceGeometryMetrics').textContent='原标点测距 '+raw.toFixed(1)+' m · 插值长度变化 '+(delta>=0?'+':'')+delta.toFixed(2)+' m'+(nom>0&&nom<=100000?' · 标称 '+nom.toFixed(1)+' m · 差值 '+(shapeResult.length_m-nom).toFixed(1)+' m':'');
    }catch(e){$('mapShapeStatus').textContent=nodes.length<($('mapClosed').checked?3:2)?'请继续添加标点，闭合路线至少3个点，开放路线至少2个点。':e.message;}
  }
  for(const id of ['mapInterpolation','mapInterpolationCount','mapSmoothness','nominalRouteLength'])$(id).addEventListener('input',()=>{refreshShape();draw();if(id!=='mapInterpolationCount'||($('mapInterpolationCount').value.trim()!==''&&$('mapInterpolationCount').validity.valid))persistDraft();});
  $('mapUseShape').onclick=()=>{try{if(busy)throw Error('请先结束当前生成任务');if(!shapeResult||shapeResult.preview_only)throw Error('请将节点数设为120以内，再应用路线。');mutate(()=>{points=shapeResult.points.map(p=>p.slice());closed=shapeResult.closed;routeReference=C.validateReference(shapeResult.georeference);$('positionMode').value='geo';selected=-1;});$('mapShapeStatus').textContent='已应用此预览路线，可在高级路线编辑中撤销。';go('sim');window.scrollTo(0,0);}catch(e){$('mapShapeStatus').textContent=e.message;}};
  $('mapPreviewExport').onclick=()=>{try{if(!shapeResult)throw Error('请先生成有效参考几何');const result=shapeResult,ps=result.points.map(p=>{const [lat,lon]=C.toGeographic(p,result.georeference);return [lon,lat];});if(result.closed)ps.push(ps[0].slice());deliver('StrideLab_reference_geometry.geojson',JSON.stringify({type:'Feature',properties:{purpose:'reference_geometry_only',source_crs:'WGS84',interpolation:result.mode,original_mark_count:nodes.length,interpolation_node_count:result.points.length,reference_length_m:result.length_m},geometry:{type:'LineString',coordinates:ps}},null,2),'application/geo+json');}catch(e){$('mapShapeStatus').textContent=e.message;}};
  function libraryRead(){const v=JSON.parse(localStorage.getItem(libraryKey)||'[]');if(!Array.isArray(v)||v.length>50)throw Error('收藏数据无效');return v;}
  function libraryWrite(v){if(v.length>50)throw Error('最多收藏50个场地');localStorage.setItem(libraryKey,JSON.stringify(v));}
  function libraryRender(){try{const list=libraryRead(),select=$('referenceSaved'),old=select.value;select.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent=list.length?'选择收藏场地':'暂无收藏';select.append(empty);for(const item of list){const op=document.createElement('option');op.value=item.id;op.textContent=item.name+' · '+item.nodes.length+' 点';select.append(op);}if(list.some(v=>v.id===old))select.value=old;$('referenceOpen').disabled=$('referenceRemove').disabled=!select.value;$('referenceLibraryStatus').textContent=list.length+' 个本地收藏；打开场地后可应用参考路线。';}catch(e){$('referenceLibraryStatus').textContent=e.message;}}
  $('referenceSaved').onchange=()=>{delete $('referenceRemove').dataset.confirm;libraryRender();};
  $('referenceFavorite').onclick=()=>{try{const name=$('referenceName').value.trim();if(!name)throw Error('请填写场地名称');if(nodes.length<($('mapClosed').checked?3:2))throw Error('参考点不足');const list=libraryRead();if(list.some(v=>v.name===name))throw Error('已有同名收藏，请使用不同名称');const id=Date.now().toString(36)+'-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36);list.push({id,name,...snapshotRef(),source_crs:'WGS84',purpose:'reference_only',created_at:new Date().toISOString()});libraryWrite(list);libraryRender();$('referenceSaved').value=id;libraryRender();$('referenceLibraryStatus').textContent='已收藏 '+name;}catch(e){$('referenceLibraryStatus').textContent=e.message;}};
  $('referenceOpen').onclick=()=>{try{const v=libraryRead().find(item=>item.id===$('referenceSaved').value);if(!v)return;if(!Array.isArray(v.nodes)||v.nodes.length>120||v.nodes.length<2||!v.nodes.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=limit&&Math.abs(p[1])<=180))throw Error('收藏坐标无效');autoRecenter=false;mutateRef(()=>{nodes=v.nodes.map(p=>p.slice());$('mapClosed').checked=v.closed!==false;applyInterpolation(v);});chosenPlace=v.name;setCenter(...nodes[0],18);$('referenceName').value=v.name;$('referenceLibraryStatus').textContent='已打开 '+v.name+'，可撤销本次切换。';}catch(e){$('referenceLibraryStatus').textContent=e.message;}};
  $('referenceRemove').onclick=()=>{try{const id=$('referenceSaved').value;if(!id)return;if($('referenceRemove').dataset.confirm!==id){$('referenceRemove').dataset.confirm=id;$('referenceLibraryStatus').textContent='再次点击删除收藏以确认；当前草稿不会删除。';return;}delete $('referenceRemove').dataset.confirm;libraryWrite(libraryRead().filter(v=>v.id!==id));libraryRender();}catch(e){$('referenceLibraryStatus').textContent=e.message;}};
  libraryRender();
  function stats(){let d=0;for(let i=1;i<nodes.length;i++)d+=distance(nodes[i-1],nodes[i]);if($('mapClosed').checked&&nodes.length>2)d+=distance(nodes.at(-1),nodes[0]);const selected=$('mapNode').value;$('mapNode').innerHTML='<option value="-1">选择节点</option>'+nodes.map((p,i)=>'<option value="'+i+'">节点 '+(i+1)+'</option>').join('');if(Number(selected)<nodes.length)$('mapNode').value=selected;updateOrder();$('mapUndo').disabled=!undoStack.length;redoButton.disabled=!redoStack.length;$('mapCount').textContent=nodes.length;fitButton.disabled=!nodes.length||!viewReady;refreshShape();$('mapLength').textContent=nodes.length>1?d.toFixed(1):'—';}
  function tileState(){if(!enabled)return;if(!viewReady){waitingForPosition();return;}if(provider==='geovis2026'&&!imageryToken){msg.hidden=false;msg.textContent='请填写自己的星图云授权 Token，或切换回 Esri 卫星影像。';retry.hidden=true;$('mapAdd').disabled=$('mapMove').disabled=insertButton.disabled=true;place.textContent='未授权，未发送星图瓦片请求。';return;}const imgs=[...tiles.children],ok=imgs.filter(i=>i.dataset.state==='ok').length,failed=imgs.filter(i=>i.dataset.state==='error').length;msg.hidden=ok>0;msg.textContent=failed===imgs.length&&imgs.length?'在线底图未能加载。可切换底图或检查网络后重试；可手动录入已知坐标。':'地图加载中…';retry.hidden=!failed;place.textContent=(chosenPlace?'搜索定位：'+chosenPlace+'。 ':'')+(ok? (failed?'部分地图瓦片未加载。':'地名、道路等由在线底图提供。'):'底图未就绪，暂不允许地图选点。');const w=map.clientWidth/2,h=map.clientHeight/2,central=imgs.some(i=>i.dataset.state==='ok'&&parseFloat(i.style.left)<=w&&parseFloat(i.style.left)+parseFloat(i.style.width)>w&&parseFloat(i.style.top)<=h&&parseFloat(i.style.top)+parseFloat(i.style.height)>h);$('mapAdd').disabled=!central;$('mapMove').disabled=!central;insertButton.disabled=!central;}
  let frame=0;
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
  function draw(){if(!enabled)return;if(!viewReady){waitingForPosition();return;}zoomControls.hidden=false;attribution.hidden=false;refreshImageryInfo();let w=map.clientWidth,h=map.clientHeight;if(!w||!h)return;const c=project(center),left=c[0]-w/2,top=c[1]-h/2;
    const xy=p=>{let a=project(p),dx=a[0]-c[0];if(dx>world()/2)dx-=world();if(dx< -world()/2)dx+=world();return [dx+w/2,a[1]-top];};
    overlay.setAttribute('viewBox','0 0 '+w+' '+h);let q=nodes.map(xy),path=q.map((p,i)=>(i?'L':'M')+p[0]+','+p[1]).join(' ')+(q.length>2&&$('mapClosed').checked?' Z':'');
    overlay.innerHTML='<path d="'+path+'" stroke="#38594a" stroke-width="2" stroke-dasharray="5 4" fill="none"/>'+q.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="9" fill="#405f50" stroke="white" stroke-width="2"/><text x="'+p[0]+'" y="'+(p[1]+3)+'" fill="white" text-anchor="middle" font-size="9">'+(i+1)+'</text>').join('')+'<path d="M'+(w/2-13)+' '+h/2+'h26 M'+w/2+' '+(h/2-13)+'v26" stroke="#fff" stroke-width="4"/><path d="M'+(w/2-13)+' '+h/2+'h26 M'+w/2+' '+(h/2-13)+'v26" stroke="#263b34" stroke-width="1.5"/>';
    refreshShape();
    if(shapeResult){try{const fitted=shapeResult.points.map(p=>xy(C.toGeographic(p,shapeResult.georeference))),d=fitted.map((p,i)=>(i?'L':'M')+p.join(',')).join(' ')+(shapeResult.closed?' Z':'');const el=document.createElementNS('http://www.w3.org/2000/svg','path');el.id='mapFittedOverlay';el.setAttribute('d',d);el.setAttribute('stroke','#277bb8');el.setAttribute('stroke-width','3');el.setAttribute('stroke-linejoin','round');el.setAttribute('fill','none');overlay.prepend(el);}catch(e){$('mapShapeStatus').textContent=e.message;}}
    if(userLocation){const [x,y]=xy(userLocation),mpp=40075016.686*Math.cos(userLocation[0]*Math.PI/180)/world(),r=userAccuracy===null?14:clamp(userAccuracy/Math.max(mpp,.000001),8,1000000);overlay.insertAdjacentHTML('afterbegin','<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#4285f4" opacity=".16"/><circle id="currentLocationMarker" cx="'+x+'" cy="'+y+'" r="7" fill="#4285f4" stroke="white" stroke-width="2.5"/>');}
    let tz=currentTileZoom(),n=2**tz,size=256*2**(z-tz),needed=new Set(),existing=new Map([...tiles.children].map(i=>[i.dataset.key,i]));
    if(provider!=='geovis2026'||imageryToken)for(let y=Math.floor(top/size);y<=Math.floor((top+h)/size);y++)for(let x=Math.floor(left/size);x<=Math.floor((left+w)/size);x++){
      if(y<0||y>=n)continue;let key=tz+':'+x+':'+y,im=existing.get(key);needed.add(key);
      if(!im){im=document.createElement('img');im.dataset.key=key;im.dataset.state='loading';im.alt='';im.draggable=false;
        im.onload=()=>{im.dataset.state='ok';tileState();};im.onerror=()=>{im.dataset.state='error';tileState();};
        im.src=providers[provider].url(tz,((x%n+n)%n),y);tiles.append(im);}
      Object.assign(im.style,{left:(x*size-left)+'px',top:(y*size-top)+'px',width:size+'px',height:size+'px'});
    }
    for(let el of [...tiles.children])if(!needed.has(el.dataset.key))el.remove();
    $('mapLat').value=center[0].toFixed(7);$('mapLon').value=center[1].toFixed(7);
    let metresPerPixel=40075016.686*Math.cos(center[0]*Math.PI/180)/world(),scale=metresPerPixel*80;
    const power=10**Math.floor(Math.log10(scale)),step=[5,2,1].find(n=>n*power<=scale)||1,meters=power*step;
    scaleBar.hidden=false;scaleBar.style.setProperty('--scale-width',Math.round(meters/metresPerPixel)+'px');scaleBar.textContent=meters>=1000?(meters/1000)+' km':Number(meters.toPrecision(3))+' m';
    HUD.textContent=providers[provider].name+' · '+z.toFixed(1)+'级';
    stats();tileState();
  }
  function setCenter(lat,lon,zoom=17){if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>limit||Math.abs(lon)>180){$('mapStatus').textContent='请输入有效的地图中心坐标。';return;}center=[lat,wrap(lon)];z=clamp(zoom,2,22);viewReady=true;map.hidden=false;draw();saveView();}
  function zoomBy(delta){if(!viewReady)return;autoRecenter=false;z=clamp(z+delta,2,22);draw();saveView();}
  function locate(lat,lon,accuracy){locationPending=false;userAccuracy=Number.isFinite(accuracy)&&accuracy>=0?accuracy:null;lat=Number(lat);lon=Number(lon);if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>limit||Math.abs(lon)>180){window.StrideMapLocationError();return;}userLocation=[lat,wrap(lon)];if(!enabled)return;if(autoRecenter||!viewReady){chosenPlace='当前位置';setCenter(lat,lon,18);}else draw();autoRecenter=false;$('mapStatus').textContent='蓝点表示当前位置'+(userAccuracy===null?'；精度未知':'；定位精度约 '+Math.round(userAccuracy)+' m')+'。可拖动地图或双指缩放。';}
  window.StrideMapLocation=locate;window.StrideMapLocationError=()=>{locationPending=false;autoRecenter=false;if(enabled&&!viewReady)waitingForPosition();$('mapStatus').textContent='定位不可用或权限未授予。可搜索地名、输入坐标或重新定位。';};
  $('mapSearchGo').onclick=()=>{let query=$('mapSearch').value.trim();if(!query)return;let id=++request;$('mapSearchResults').hidden=false;$('mapSearchResults').textContent='正在搜索…';if(window.StrideAndroid&&typeof StrideAndroid.searchPlace==='function'){StrideAndroid.searchPlace(query,id);setTimeout(()=>{if(request===id&&$('mapSearchResults').textContent==='正在搜索…')$('mapSearchResults').textContent='搜索超时，可重试或输入坐标。';},15000);}else $('mapSearchResults').textContent='此环境没有地名搜索服务，可手动输入坐标。';};
  $('mapSearch').addEventListener('keydown',e=>{if(e.key==='Enter')$('mapSearchGo').click();});
  window.StrideMapSearchResults=(id,results)=>{if(id!==request)return;let box=$('mapSearchResults');box.replaceChildren();if(!Array.isArray(results)||!results.length){box.textContent='未找到地名或搜索服务不可用；可尝试完整地址或手动输入坐标。';return;}const guide=document.createElement('p');guide.className='hint';guide.textContent='请选择与目的地相符的结果。点击下方按钮后才会前往地图：';box.append(guide);for(let result of results){if(!Number.isFinite(result.lat)||!Number.isFinite(result.lon))continue;let b=document.createElement('button');b.className='wide';b.style.marginBottom='4px';b.textContent='前往此位置：'+result.label;b.onclick=()=>{autoRecenter=false;chosenPlace=result.label;setCenter(result.lat,result.lon,18);box.hidden=true;$('mapStatus').textContent='已前往：'+result.label+'。底图加载后可选点。';map.scrollIntoView({block:'center'});};box.append(b);}};
  $('mapEnable').onclick=()=>{enabled=!enabled;$('mapPanel').hidden=!enabled;$('mapEnable').textContent=enabled?'关闭在线地图':'启用在线地图';if(enabled){nodes=geo.map(p=>p.slice());loadDraft();viewReady=restoreView();if(!viewReady&&nodes.length){center=nodes[0].slice();z=18;viewReady=true;}map.hidden=false;$('mapAdd').disabled=$('mapMove').disabled=insertButton.disabled=!viewReady;stats();if(viewReady){draw();}else{waitingForPosition();$('mapStatus').textContent='请搜索场地名称、点击当前位置，或输入已知坐标开始。';}requestLocation(true);}else{autoRecenter=false;metadataRequest++;refreshImageryInfo();saveView();tiles.replaceChildren();pointers.clear();gesture=null;}};
  $('mapCenter').onclick=()=>{if(!$('mapLat').value.trim()||!$('mapLon').value.trim()){$('mapStatus').textContent='请先填写纬度和经度，不能将未定位状态当作0,0。';return;}autoRecenter=false;chosenPlace='';setCenter(Number($('mapLat').value),Number($('mapLon').value),Math.max(17,z));};
  function requestLocation(automatic=false){if(locationPending)return;autoRecenter=!automatic||!viewReady;locationPending=true;if(enabled&&!viewReady)waitingForPosition();$('mapStatus').textContent='正在定位当前位置…';if(window.StrideAndroid&&typeof StrideAndroid.locate==='function'){StrideAndroid.locate();return;}if(navigator.geolocation)navigator.geolocation.getCurrentPosition(p=>locate(p.coords.latitude,p.coords.longitude,p.coords.accuracy),window.StrideMapLocationError,{timeout:10000,enableHighAccuracy:true});else window.StrideMapLocationError();}
  $('mapLocate').onclick=()=>{autoRecenter=true;if(userLocation){chosenPlace='当前位置';setCenter(...userLocation,18);}requestLocation();};
  $('mapZoomIn').onclick=$('mapPlus').onclick=()=>zoomBy(1);$('mapZoomOut').onclick=$('mapMinus').onclick=()=>zoomBy(-1);
  retry.onclick=()=>{for(let el of [...tiles.children])if(el.dataset.state==='error')el.remove();draw();};
  $('mapAdd').onclick=()=>{if(nodes.length>=120){$('mapStatus').textContent='最多120个参考节点。';return;}if(nodes.some(p=>distance(p,center)<0.05)){$('mapStatus').textContent='该位置已有参考节点。';return;}mutateRef(()=>nodes.push(center.slice()));};$('mapUndo').onclick=()=>{if(!undoStack.length)return;redoStack.push(snapshotRef());restoreRef(undoStack.pop());};redoButton.onclick=()=>{if(!redoStack.length)return;undoStack.push(snapshotRef());restoreRef(redoStack.pop());};$('mapClear').onclick=()=>{if(nodes.length)mutateRef(()=>{nodes=[];});};$('mapMove').onclick=()=>{let i=Number($('mapNode').value);if(i>=0&&i<nodes.length){mutateRef(()=>{nodes[i]=center.slice();});}};$('mapDelete').onclick=()=>{let i=Number($('mapNode').value);if(i>=0&&i<nodes.length){mutateRef(()=>nodes.splice(i,1));}};$('mapReverse').onclick=()=>mutateRef(()=>nodes.reverse());insertButton.onclick=()=>{const i=Number($('mapNode').value);if(i<0||i>=nodes.length||nodes.length>=120){$('mapStatus').textContent='请先选择节点，最多120个参考节点。';return;}mutateRef(()=>nodes.splice(i+1,0,center.slice()));};$('mapClosed').onchange=()=>{const next=$('mapClosed').checked;$('mapClosed').checked=!next;mutateRef(()=>{$('mapClosed').checked=next;});};$('mapSave').onclick=()=>{geo=nodes.map(p=>p.slice());try{localStorage.setItem('stridelab.reference.closed',JSON.stringify($('mapClosed').checked));}catch(e){}persistDraft();geoDisplay();save();saveView();$('mapStatus').textContent='参考点已保存，可在下方独立导出 GeoJSON。';};
  function local(e){let r=map.getBoundingClientRect();return [e.clientX-r.left-map.clientLeft,e.clientY-r.top-map.clientTop];}
  function mid(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2];}
  function begin(){let a=[...pointers.values()];if(!a.length){gesture=null;return;}let m=a.length>1?mid(a[0],a[1]):a[0],c=project(center),off=[m[0]-map.clientWidth/2,m[1]-map.clientHeight/2];gesture={z,anchor:unproject([c[0]+off[0],c[1]+off[1]]),span:a.length>1?Math.max(1,Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])):0};}
  map.addEventListener('pointerdown',e=>{if(!viewReady||e.target.closest('a,button'))return;e.preventDefault();autoRecenter=false;pointers.set(e.pointerId,local(e));map.setPointerCapture(e.pointerId);begin();});
  map.addEventListener('pointermove',e=>{if(!gesture||!pointers.has(e.pointerId))return;e.preventDefault();pointers.set(e.pointerId,local(e));let a=[...pointers.values()],m=a.length>1?mid(a[0],a[1]):a[0];if(gesture.span&&a.length>1)z=clamp(gesture.z+Math.log2(Math.max(1,Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]))/gesture.span),2,22);let anchor=project(gesture.anchor);center=unproject([anchor[0]-m[0]+map.clientWidth/2,anchor[1]-m[1]+map.clientHeight/2]);schedule();});
  function stop(e){if(!pointers.delete(e.pointerId))return;begin();draw();saveView();}
  map.addEventListener('pointerup',stop);map.addEventListener('pointercancel',stop);map.addEventListener('lostpointercapture',stop);
  map.addEventListener('wheel',e=>{e.preventDefault();zoomBy(e.deltaY<0?.5:-.5);},{passive:false});window.addEventListener('resize',()=>draw());window.addEventListener('pagehide',()=>{if(enabled)persistDraft();});
  if(window.StrideAndroid&&typeof StrideAndroid.locate==='function')$('mapEnable').click();
})();
