(function atlasSeedExplorer(){
"use strict";
const $=id=>document.getElementById(id),canvas=$("map"),ctx=canvas.getContext("2d",{alpha:false});
const versions={
  java:[[1213,"1.21.3"],[1211,"1.21.1"],[1206,"1.20.6"],[1194,"1.19.4"],[1192,"1.19.2"],[1182,"1.18.2"]],
  bedrock:[[2650,"26.50"],[2620,"26.20"],[12160,"1.21.60"],[12150,"1.21.50"],[1210,"1.21"],[1200,"1.20"],[1190,"1.19"],[1180,"1.18.0"]]
};
const structures=[
  [1,"Village",0],[2,"Pillager outpost",0],[3,"Ruined portal",99],[4,"Desert pyramid",0],[5,"Jungle temple",0],[6,"Swamp hut",0],[7,"Igloo",0],[8,"Ocean ruin",0],[9,"Shipwreck",0],[10,"Ocean monument",0],[11,"Woodland mansion",0],[12,"Ancient city",0],[13,"Buried treasure",0],[14,"Nether fortress",-1],[15,"Bastion remnant",-1],[16,"End city",1],[17,"Trail ruins",0],[18,"Trial chambers",0]
];
const structureColors=["#000","#ffe082","#ff7685","#f2a65a","#dca15d","#67c587","#82b86b","#d8edf4","#60b8cf","#f3c862","#5daec1","#8f6bc6","#6475b9","#e0c76e","#bd5a53","#6c4b45","#cf92e1","#5bb59b","#df8a57"];
const biomeInfo={
  0:["Ocean","#326b8c"],1:["Plains","#82aa55"],2:["Desert","#d9c16b"],3:["Windswept hills","#71806f"],4:["Forest","#3f7b44"],5:["Taiga","#4e786b"],6:["Swamp","#4e7255"],7:["River","#3b82b8"],8:["Nether wastes","#9b4943"],9:["The End","#ddd89a"],10:["Frozen ocean","#86b5cb"],11:["Frozen river","#91c5d8"],12:["Snowy plains","#e8f1eb"],13:["Snowy mountains","#cad8d5"],14:["Mushroom fields","#9f5f9d"],15:["Mushroom shore","#b675a7"],16:["Beach","#e5d48c"],17:["Desert hills","#cdb568"],18:["Wooded hills","#497643"],19:["Taiga hills","#456d62"],20:["Mountain edge","#778779"],21:["Jungle","#3f8c37"],22:["Jungle hills","#367a32"],23:["Sparse jungle","#65a552"],24:["Deep ocean","#245370"],25:["Stony shore","#888c87"],26:["Snowy beach","#dbe4df"],27:["Birch forest","#72a85c"],28:["Birch hills","#658f53"],29:["Dark forest","#315c38"],30:["Snowy taiga","#7d9e94"],31:["Snowy taiga hills","#6e8e86"],32:["Old growth pine taiga","#526b58"],33:["Giant tree taiga hills","#425c50"],34:["Windswept forest","#667a63"],35:["Savanna","#a7ad4b"],36:["Savanna plateau","#969d42"],37:["Badlands","#b76543"],38:["Wooded badlands","#9e6948"],39:["Badlands plateau","#aa7049"],40:["Small End islands","#b6b56f"],41:["End midlands","#c6c782"],42:["End highlands","#dedc94"],43:["End barrens","#9c9c65"],44:["Warm ocean","#3ca7a5"],45:["Lukewarm ocean","#4197a8"],46:["Cold ocean","#4b789d"],47:["Deep warm ocean","#2f7c84"],48:["Deep lukewarm ocean","#316e83"],49:["Deep cold ocean","#345c7d"],50:["Deep frozen ocean","#4b6d87"],127:["The Void","#202124"],129:["Sunflower plains","#a7bd53"],130:["Desert lakes","#cdbb72"],131:["Windswept gravelly hills","#777b78"],132:["Flower forest","#5f9a4c"],133:["Taiga mountains","#4b6d62"],134:["Swamp hills","#41644e"],140:["Ice spikes","#c3e2e5"],149:["Modified jungle","#377b34"],151:["Modified jungle edge","#5d984e"],155:["Old growth birch forest","#649b56"],156:["Tall birch hills","#5b874d"],160:["Old growth spruce taiga","#405c4c"],161:["Giant spruce hills","#3d5449"],162:["Gravelly hills","#747b74"],163:["Windswept savanna","#8b9040"],164:["Windswept plateau","#7b813b"],165:["Eroded badlands","#a85d40"],168:["Bamboo jungle","#4d9d43"],169:["Bamboo jungle hills","#43883a"],170:["Soul sand valley","#755d54"],171:["Crimson forest","#8e3047"],172:["Warped forest","#24857d"],173:["Basalt deltas","#4a464c"],174:["Dripstone caves","#8a6e5b"],175:["Lush caves","#4e8d52"],177:["Meadow","#83b96c"],178:["Grove","#789b78"],179:["Snowy slopes","#dbe6e2"],180:["Jagged peaks","#a3aaa8"],181:["Frozen peaks","#becdcd"],182:["Stony peaks","#8a918b"],183:["Deep dark","#203d45"],184:["Mangrove swamp","#3f6e47"],185:["Cherry grove","#d694a9"],186:["Pale garden","#8d9b87"],187:["Sulfur caves","#b8ab45"],188:["Dappled forest","#5f8854"],189:["Ice caves","#81b6c3"]
};
const fallback=id=>[`Biome ${id}`,`hsl(${(id*47)%360} 35% ${35+(id%4)*7}%)`];
let worker,requestId=0,pending=0,last=null,bitmap=null,drag=null,renderTimer=0,waypoints=[],state={centerX:0,centerZ:0,scale:16};
let activeConfig = null;
let inFlight = false, nextRender = null;
const marksByWorld = new Map();

function setVersions() {
  const edition = $("edition").value;
  const select = $("version");
  const previousVersion = Number(select.value);
  select.replaceChildren();
  for (const [value, label] of versions[edition]) select.add(new Option(label, value));
  if (versions[edition].some(([value]) => value === previousVersion)) select.value = String(previousVersion);
  $("editionBadge").textContent = edition === "java" ? "Java · Cubiomes" : "Bedrock · experimental";
  refreshStructures();
}
function refreshStructures() {
  const dimension = Number($("dimension").value);
  const edition = $("edition").value;
  const version = Number($("version").value);
  const releases = versions[edition].map(([key]) => key);
  const firstRelease = edition === "java"
    ? {12: 1192, 17: 1206, 18: 1211}
    : {12: 1190, 17: 1200, 18: 1210};
  for (const label of $("structures").querySelectorAll("label")) {
    const id = Number(label.dataset.id);
    const structureDimension = structures.find(item => item[0] === id)[2];
    const inDimension = structureDimension === 99 ? dimension !== 1 : structureDimension === dimension;
    const supported = !firstRelease[id] || releases.indexOf(version) <= releases.indexOf(firstRelease[id]);
    label.hidden = !inDimension || !supported;
  }
}
function selectedStructures(){return [...$("structures").querySelectorAll("input:checked")].filter(input=>!input.closest("label").hidden).map(input=>Number(input.value))}
function buildStructures(){for(const [id,name,dimension] of structures){const label=document.createElement("label");label.dataset.id=id;const input=document.createElement("input");input.type="checkbox";input.id=`structure-${id}`;input.value=id;input.checked=[1,2,3,10,12,14,15,16,18].includes(id);input.onchange=requestRender;label.append(input,document.createTextNode(name));$("structures").append(label)}refreshStructures()}
function enableExports(enabled) {
  for (const id of ["copyView","savePng","addWaypoint"]) $(id).disabled = !enabled;
}
function renderFailure(message) {
  last = bitmap = activeConfig = null;
  enableExports(false);
  $("busy").hidden = true;
  $("hover").textContent = "";
  draw();
  status(message, true);
}
function ensureWorker() {
  if (worker) return;
  worker = new Worker("atlas-worker.js");
  worker.onmessage = ({data}) => {
    inFlight = false;
    if (nextRender) {
      const next = nextRender;
      nextRender = null;
      if (next.id === pending) dispatchRender(next);
    }
    if (data.id !== pending) return;
    if (!data.ok) return renderFailure(`Could not generate: ${data.error}`);
    last = data.result;
    const worldKey = [activeConfig.edition, activeConfig.version, activeConfig.seed, activeConfig.dimension].join("/");
    waypoints = marksByWorld.get(worldKey) || [];
    marksByWorld.set(worldKey, waypoints);
    renderWaypoints();
    bitmap = biomeBitmap(last);
    $("busy").hidden = true;
    enableExports(true);
    draw();
    syncUrl();
    const limit = last.markersLimited ? " · Marker limit reached. Zoom in to see more." : "";
    status(`${last.width} × ${last.height} cells · ${last.markers.length} markers · generated locally${limit}`);
  };
  worker.onerror = event => {
    pending = ++requestId;
    inFlight = false;
    nextRender = null;
    worker.terminate();
    worker = null;
    renderFailure(location.protocol === "file:" ? "Start the launcher in the offline package." : `Worker failed: ${event.message}`);
  };
}
function dispatchRender(job) {
  if (inFlight) {
    nextRender = job;
    return;
  }
  activeConfig = job.config;
  inFlight = true;
  worker.postMessage(job);
}
function config(){return{edition:$("edition").value,version:Number($("version").value),seed:$("seed").value.trim(),dimension:Number($("dimension").value),y:Number($("height").value),centerX:Math.round(state.centerX),centerZ:Math.round(state.centerZ),scale:state.scale,width:Math.max(160,Math.min(480,Math.round(canvas.clientWidth/2))),height:Math.max(140,Math.min(360,Math.round(canvas.clientHeight/2))),structures:selectedStructures()}}
function requestRender() {
  clearTimeout(renderTimer);
  pending = ++requestId;
  enableExports(false);
  renderTimer = setTimeout(() => {
    try {
      const c = config();
      if (!c.seed) throw Error("Enter a seed");
      if (!Number.isInteger(c.y) || c.y < -64 || c.y > 319) throw Error("Y must be from −64 to 319");
      ensureWorker();
      $("busy").hidden = false;
      status("Generating locally…");
      dispatchRender({id: pending, config: c});
    } catch (error) { renderFailure(error.message); }
  }, 80);
}
function biomeBitmap(result){const image=document.createElement("canvas");image.width=result.width;image.height=result.height;const imageContext=image.getContext("2d"),pixels=imageContext.createImageData(result.width,result.height);for(let index=0;index<result.biomeIds.length;index++){const color=(biomeInfo[result.biomeIds[index]]||fallback(result.biomeIds[index]))[1],match=color.match(/^#([0-9a-f]{6})$/i),number=match?parseInt(match[1],16):0x777777;pixels.data[index*4]=number>>16;pixels.data[index*4+1]=number>>8&255;pixels.data[index*4+2]=number&255;pixels.data[index*4+3]=255}imageContext.putImageData(pixels,0,0);return image}
function resize(){const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),width=Math.max(1,Math.round(rect.width*dpr)),height=Math.max(1,Math.round(rect.height*dpr));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;draw()}}
function transform(){const width=canvas.clientWidth,height=canvas.clientHeight,worldWidth=(last?.width||256)*state.scale,worldHeight=(last?.height||256)*state.scale;return{width,height,pxX:width/worldWidth,pxZ:height/worldHeight,toScreen(x,z){return{x:(x-state.centerX)*this.pxX+width/2,z:(z-state.centerZ)*this.pxZ+height/2}},toWorld(x,z){return{x:state.centerX+(x-width/2)/this.pxX,z:state.centerZ+(z-height/2)/this.pxZ}}}}
function draw(){resize();const width=canvas.clientWidth,height=canvas.clientHeight,dpr=canvas.width/Math.max(1,width);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#101a1d";ctx.fillRect(0,0,width,height);if(!last||!bitmap)return;const t=transform(),start=t.toScreen(last.x,last.z),end=t.toScreen(last.x+last.width*last.scale,last.z+last.height*last.scale);ctx.imageSmoothingEnabled=false;ctx.drawImage(bitmap,start.x,start.z,end.x-start.x,end.z-start.z);ctx.strokeStyle="#ffffff16";ctx.lineWidth=1;const grid=Math.max(16,Math.pow(2,Math.ceil(Math.log2(120/t.pxX))));ctx.beginPath();for(let x=Math.floor((state.centerX-width/2/t.pxX)/grid)*grid;x<state.centerX+width/2/t.pxX;x+=grid){const p=t.toScreen(x,0).x;ctx.moveTo(p,0);ctx.lineTo(p,height)}for(let z=Math.floor((state.centerZ-height/2/t.pxZ)/grid)*grid;z<state.centerZ+height/2/t.pxZ;z+=grid){const p=t.toScreen(0,z).z;ctx.moveTo(0,p);ctx.lineTo(width,p)}ctx.stroke();for(const marker of last.markers){const p=t.toScreen(marker.x,marker.z);if(p.x<0||p.z<0||p.x>width||p.z>height)continue;ctx.save();ctx.translate(p.x,p.z);ctx.rotate(Math.PI/4);ctx.fillStyle=structureColors[marker.type]||"#ff6573";ctx.strokeStyle="#101416";ctx.lineWidth=2;ctx.fillRect(-5,-5,10,10);ctx.strokeRect(-5,-5,10,10);ctx.restore()}for(const point of waypoints){const p=t.toScreen(point.x,point.z);ctx.beginPath();ctx.fillStyle="#c1a3ff";ctx.strokeStyle="#171322";ctx.lineWidth=2;ctx.arc(p.x,p.z,6,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle="#fff";ctx.font="12px system-ui";ctx.fillText(point.name,p.x+10,p.z-7)}$("centerLabel").textContent=`X ${Math.round(state.centerX).toLocaleString()} · Z ${Math.round(state.centerZ).toLocaleString()}`;$("coordX").value=Math.round(state.centerX);$("coordZ").value=Math.round(state.centerZ);$("zoomLabel").textContent=`${state.scale} block${state.scale===1?"":"s"} / cell`}
function status(text,error=false){$("engineState").textContent=text;$("engineState").style.color=error?"#ff9aa4":""}
function syncUrl() {
  if (!activeConfig) return;
  const c = activeConfig, url = new URL(location.href);
  const fields = {seed:c.seed, edition:c.edition, version:c.version, dim:c.dimension,
    x:c.centerX, z:c.centerZ, scale:c.scale, y:c.y, markers:c.structures.join(",")};
  for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value);
  url.searchParams.delete("from");
  history.replaceState(null, "", url);
}
function loadUrl() {
  const q = new URLSearchParams(location.search);
  if (versions[q.get("edition")] instanceof Array) $("edition").value = q.get("edition");
  setVersions();
  const version = q.get("version");
  if (versions[$("edition").value].some(([key]) => String(key) === version)) $("version").value = version;
  if (["0","-1","1"].includes(q.get("dim"))) $("dimension").value = q.get("dim");
  if (q.has("seed")) $("seed").value = q.get("seed");
  if (q.has("y")) $("height").value = q.get("y");
  for (const [key, target] of [["x","centerX"],["z","centerZ"]]) {
    const value = Number(q.get(key));
    if (Number.isFinite(value)) state[target] = boundCoordinate(Math.round(value));
  }
  const scale = Number(q.get("scale"));
  if ([1,4,16,64].includes(scale)) state.scale = scale;
  refreshStructures();
  if (q.has("markers")) {
    const markers = new Set(q.get("markers").split(","));
    for (const input of $("structures").querySelectorAll("input")) {
      if (!input.closest("label").hidden) input.checked = markers.has(input.value);
    }
  }
  $("savedVersionHint").hidden = q.get("from") !== "save";
}
function hover(event){if(!last)return;const rect=canvas.getBoundingClientRect(),world=transform().toWorld(event.clientX-rect.left,event.clientY-rect.top),ix=Math.floor((world.x-last.x)/last.scale),iz=Math.floor((world.z-last.z)/last.scale);if(ix<0||iz<0||ix>=last.width||iz>=last.height)return;const id=last.biomeIds[iz*last.width+ix],name=(biomeInfo[id]||fallback(id))[0],near=last.markers.reduce((best,marker)=>{const distance=Math.hypot(marker.x-world.x,marker.z-world.z);return!best||distance<best.distance?{marker,distance}:best},null);$("hover").textContent=`X ${Math.floor(world.x)} · Z ${Math.floor(world.z)} · ${name}${near&&near.distance<Math.max(40,last.scale*5)?` · ${structures.find(item=>item[0]===near.marker.type)?.[1]} ${Math.round(near.distance)} blocks away`:""}`}

const coordinateLimit = 30_000_000;
function boundCoordinate(value) {
  return Math.max(-coordinateLimit, Math.min(coordinateLimit, value));
}
function jumpToCoordinates() {
  const x = $("coordX").valueAsNumber;
  const z = $("coordZ").valueAsNumber;
  if (![x, z].every(value => Number.isSafeInteger(value) && Math.abs(value) <= coordinateLimit)) {
    status("Enter whole X and Z coordinates from −30,000,000 to 30,000,000.", true);
    return;
  }
  state.centerX = x;
  state.centerZ = z;
  requestRender();
}
$("edition").onchange=()=>{setVersions();requestRender()};$("version").onchange=()=>{refreshStructures();requestRender()};$("dimension").onchange=()=>{refreshStructures();requestRender()};$("height").onchange=requestRender;$("generate").onclick=requestRender;$("go").onclick=jumpToCoordinates;$("origin").onclick=()=>{state.centerX=state.centerZ=0;requestRender()};
function zoom(direction,event){const scales=[64,16,4,1],index=scales.indexOf(state.scale),next=scales[Math.max(0,Math.min(scales.length-1,index+direction))];if(next===state.scale)return;let anchor={x:state.centerX,z:state.centerZ};if(event){const rect=canvas.getBoundingClientRect();anchor=transform().toWorld(event.clientX-rect.left,event.clientY-rect.top)}const ratio=next/state.scale;state.centerX=boundCoordinate(anchor.x+(state.centerX-anchor.x)*ratio);state.centerZ=boundCoordinate(anchor.z+(state.centerZ-anchor.z)*ratio);state.scale=next;draw();requestRender()}
$("zoomIn").onclick=()=>zoom(1);$("zoomOut").onclick=()=>zoom(-1);$("clearStructures").onclick=()=>{for(const input of $("structures").querySelectorAll("input"))input.checked=false;requestRender()};$("copyView").onclick=async()=>{syncUrl();try{await navigator.clipboard.writeText(location.href);status("View link copied") }catch{status("Clipboard unavailable; copy the address bar URL",true)}};$("savePng").onclick=()=>canvas.toBlob(blob=>{if(!blob)return;const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=`vermillion-atlas-${activeConfig?.edition}-${activeConfig?.seed}.png`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)},"image/png");$("addWaypoint").onclick=()=>{waypoints.push({name:`Mark ${waypoints.length+1}`,x:Math.round(state.centerX),z:Math.round(state.centerZ)});renderWaypoints();draw()};$("clearWaypoints").onclick=()=>{waypoints.length=0;renderWaypoints();draw()};
function renderWaypoints(){$("waypoints").replaceChildren();for(const point of waypoints){const button=document.createElement("button");button.textContent=`${point.name} · ${point.x}, ${point.z}`;button.onclick=()=>{state.centerX=point.x;state.centerZ=point.z;requestRender()};$("waypoints").append(button)}}
canvas.onpointerdown=event=>{drag={x:event.clientX,z:event.clientY,cx:state.centerX,cz:state.centerZ};canvas.setPointerCapture(event.pointerId)};canvas.onpointermove=event=>{if(drag){const t=transform();state.centerX=boundCoordinate(drag.cx-(event.clientX-drag.x)/t.pxX);state.centerZ=boundCoordinate(drag.cz-(event.clientY-drag.z)/t.pxZ);draw()}hover(event)};canvas.onpointerup=canvas.onpointercancel=()=>{if(drag){drag=null;requestRender()}};canvas.addEventListener("wheel",event=>{event.preventDefault();zoom(event.deltaY<0?1:-1,event)},{passive:false});new ResizeObserver(()=>{draw();clearTimeout(renderTimer);renderTimer=setTimeout(requestRender,250)}).observe(canvas);

canvas.addEventListener("keydown", event => {
  const offset = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if (offset) {
    event.preventDefault();
    const step = state.scale * (event.shiftKey ? 64 : 16);
    state.centerX = boundCoordinate(state.centerX + offset[0]*step);
    state.centerZ = boundCoordinate(state.centerZ + offset[1]*step);
    draw(); requestRender();
  } else if (["+","=","-"].includes(event.key)) {
    event.preventDefault();
    zoom(event.key === "-" ? -1 : 1);
  }
});
buildStructures();loadUrl();draw();requestRender();
})();
