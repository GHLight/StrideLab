'use strict';
/* HelpRun workspace: reparent existing live controls rather than clone them.
   Keep engine, data-source labels, existing event handlers and stored state intact. */
window.addEventListener('DOMContentLoaded',()=>{
 const by=id=>document.getElementById(id),make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e;};
 const button=(txt,fn,cls='workspace-button')=>{const b=make('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b;};
 const heading=(node,num,title,sub)=>{const old=node.querySelector(':scope > h3');if(old)old.remove();const h=make('div','workspace-heading');const n=make('span','workspace-number',num);const words=make('div','workspace-heading-copy');words.append(make('h3','',title));if(sub)words.append(make('p','',sub));h.append(n,words);node.prepend(h);};
 const jump=(host,items)=>{const bar=make('div','workspace-jump');bar.setAttribute('role','group');bar.setAttribute('aria-label','页面区块');for(const [label,target] of items){if(!target)continue;const b=button(label,()=>{if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start',behavior:'auto'});});bar.append(b);}host.append(bar);return bar;};
 const titlebar=(section,code,title,sub)=>{const h=section.querySelector(':scope > h2'),p=section.querySelector(':scope > p.muted');const block=make('div','workspace-title');block.append(make('div','workspace-kicker',code));h.textContent=title;block.append(h);p.textContent=sub;block.append(p);section.prepend(block);return block;};
 const route=by('route'),sim=by('sim'),analysis=by('analysis'),files=by('files');
 const rt=titlebar(route,'01 / ROUTE','场地编辑','参考路线工作台');
 const st=titlebar(sim,'02 / SIMULATION','跑步模拟','配置与检查 · 合成数据，非实测');
 const at=titlebar(analysis,'03 / ANALYSIS','运动分析','查看合成样本与数据质量');
 const ft=titlebar(files,'04 / LIBRARY','文件中心','管理本地实验与合成数据文件');

 // Map-first canvas + independently collapsible dock. Keep actual map in normal flow,
 // and all provider/attribution controls available without modal overlays.
 const map=by('referenceMap'),panel=by('mapPanel'),mapCard=by('mapEnable').closest('.card');
 mapCard.classList.add('workspace-map-card');panel.classList.add('workspace-map-panel');
 const search=panel.querySelector('.map-search-panel'),layers=by('mapProvider').closest('.field');
 const coords=panel.querySelector('.coordinate-details'),image=panel.querySelector('.map-image-settings');
 const metrics=by('mapCount').closest('.grid'),actions=by('mapAdd').closest('.toolbar');
 const preview=by('routePreviewCard'),edit=by('mapEditFold'),storage=by('mapStorageFold'),status=by('mapStatus');
 const stage=make('div','workspace-map-stage');stage.id='helpMapStage';
 const strip=make('div','workspace-map-strip');strip.append(search);stage.append(strip,map);
 const layerArea=make('div','workspace-map-layers');layerArea.append(layers);stage.append(layerArea);
 const dock=make('div','workspace-route-dock');dock.id='helpRouteDock';
 const handle=button('路线工具  /  收起',()=>setDock(!collapsed),'workspace-dock-handle');handle.id='helpDockToggle';handle.setAttribute('aria-controls','helpDockBody');
 const body=make('div','workspace-dock-body');body.id='helpDockBody';
 dock.append(handle,metrics,actions,body);body.append(status,preview,edit,storage);
 if(coords)body.append(coords);if(image)body.append(image);
 panel.prepend(stage,dock);
 let collapsed=false;
 function setDock(value){collapsed=value;body.hidden=value;handle.setAttribute('aria-expanded',String(!value));handle.textContent=value?'路线工具  /  展开':'路线工具  /  收起';}
 setDock(false);
 let startY=null;handle.addEventListener('pointerdown',e=>{startY=e.clientY;handle.setPointerCapture(e.pointerId);});handle.addEventListener('pointerup',e=>{if(startY!==null&&Math.abs(e.clientY-startY)>28){const next=e.clientY>startY;setDock(next);e.preventDefault();handle.addEventListener('click',ev=>ev.stopImmediatePropagation(),{capture:true,once:true});}startY=null;});handle.addEventListener('pointercancel',()=>{startY=null;});
 heading(preview,'02','路线预览','检查参考几何');
 const settings=make('div','workspace-route-tools');settings.append(by('manualRouteFold'),by('referenceExportFold'));route.append(settings);
 const routeLink=make('div','workspace-inline-note','地图与局部路线为独立参考工具。');settings.prepend(routeLink);

 // Split the previous mixed parameter card into a real route settings section.
 const basics=by('simulationBasics'),time=by('simulationTime'),advanced=by('motionAdvancedFold'),active=by('activeRouteCard');
 const routeSection=make('div','card workspace-form-section');routeSection.id='helpRouteSettings';
 const divider=basics.querySelector(':scope > hr'),routeHead=basics.querySelector('.route-settings-title');
 if(divider&&routeHead){let node=divider.nextSibling;while(node){const next=node.nextSibling;if(node!==routeHead)routeSection.append(node);node=next;}divider.remove();routeHead.remove();}
 const mode=by('positionMode').closest('.field');
 const top=make('div','workspace-route-context');top.append(mode,active);
 st.after(top);
 basics.after(routeSection);
 for(const card of [basics,time,routeSection])card.classList.add('workspace-form-section');
 heading(basics,'01','基础参数','距离与时长');
 heading(routeSection,'02','路线设置','当前参考几何');
 heading(time,'03','时间配置','实验时间轴');
 const preflight=by('preflightSummary').closest('.card');heading(preflight,'04','生成前检查','参数与数据来源');
 const action=by('simulationActions');const actionbar=make('div','workspace-sim-actions');actionbar.id='helpSimActions';action.before(actionbar);actionbar.append(action);
 jump(st,[['基础',basics],['路线',routeSection],['时间',time],['高级',advanced],['检查',preflight]]);
 // Sample navigation and chart selection: independent of the underlying sample renderer.
 const results=by('results'),overview=by('sampleSelect').closest('.card'),trace=by('trace').closest('.card'),quality=by('qualitySummary').closest('.card'),charts=by('speedChart').closest('.card'),statistics=by('statStepChart').closest('.card'),table=by('summaryBody').closest('.card');
 overview.classList.add('workspace-analysis-hero');heading(overview,'01','样本概览','模型结果 · 非实测');
 const sample=by('sampleSelect'),chooser=sample.closest('.field'),sampleNav=make('div','workspace-sample-nav');
 const prev=button('‹',()=>move(-1)),next=button('›',()=>move(1));prev.setAttribute('aria-label','上一条样本');next.setAttribute('aria-label','下一条样本');
 const move=d=>{const index=sample.selectedIndex+d;if(index>=0&&index<sample.options.length){sample.selectedIndex=index;sample.dispatchEvent(new Event('change',{bubbles:true}));syncSample();}};
 function syncSample(){prev.disabled=sample.selectedIndex<=0;next.disabled=sample.selectedIndex<0||sample.selectedIndex>=sample.options.length-1;}
 chooser.before(sampleNav);sampleNav.append(prev,chooser,next);sample.addEventListener('change',syncSample);new MutationObserver(syncSample).observe(sample,{childList:true});syncSample();
 heading(trace,'02','轨迹对照','模型与模拟观测');
 heading(charts,'03','指标曲线','选择需要查看的指标');
 const metricBar=make('div','workspace-metric-tabs');metricBar.setAttribute('role','group');metricBar.setAttribute('aria-label','指标曲线');
 const metricItems=[['速度','speedChart'],['心率','hrChart'],['步频','cadChart']];
 function chooseMetric(id){for(const [name,key]of metricItems){by(key).hidden=key!==id;metricBar.querySelector('[data-metric="'+key+'"]').setAttribute('aria-pressed',String(key===id));}}
 for(const [name,key]of metricItems){const b=button(name,()=>chooseMetric(key));b.dataset.metric=key;metricBar.append(b);}
 charts.querySelector('.workspace-heading').after(metricBar);chooseMetric('speedChart');
 heading(quality,'04','数据检查','一致性与误差');
 heading(statistics,'05','运动统计','模型分布');heading(table,'06','全部记录','当前实验样本');
 results.append(overview,trace,charts,quality,statistics,table,results.querySelector('button[data-go="files"]'));
 jump(at,[['概览',overview],['轨迹',trace],['曲线',charts],['质量',quality],['记录',table]]);
 // Real separate export workspace sections and navigation; use existing actions.
 const exportOverview=files.querySelector('.export-overview'),batch=by('downloadFitBatch').closest('.card'),single=by('fileSampleSelect').closest('.card'),history=by('fileHistoryFold');
 exportOverview.classList.add('workspace-file-hero');batch.classList.add('workspace-file-section');single.classList.add('workspace-file-section');
 heading(batch,'01','批量文件','本次合成实验');heading(single,'02','单条记录','选中样本与文件格式');
 jump(ft,[['本次',exportOverview],['批量',batch],['单条',single],['历史',history]]);
 const source=document.createElement('span');source.className='workspace-global-source';source.textContent='模拟研究 · 非实测';document.querySelector('header').append(source);
 const originalBack=window.StrideHandleBack;window.StrideHandleBack=()=>{if(!by('helpDialog').open&&route.classList.contains('active')&&!collapsed&&!panel.hidden&&window.scrollY>stage.offsetTop+stage.offsetHeight){stage.scrollIntoView({block:'start'});return true;}return originalBack();};
 document.querySelectorAll('nav button').forEach(b=>{b.addEventListener('click',()=>{for(const x of document.querySelectorAll('nav button'))x.setAttribute('aria-current',x.classList.contains('active')?'page':'false');});});document.querySelector('nav button.active').setAttribute('aria-current','page');
 document.documentElement.dataset.helpWorkspace='2';
});
