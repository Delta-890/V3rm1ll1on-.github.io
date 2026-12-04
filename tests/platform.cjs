"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
function moduleFile(path,scope={}){const g={};new Function("globalThis",...Object.keys(scope),fs.readFileSync(path,"utf8"))(g,...Object.values(scope));return g}
let storage={},n=0;
const nexus=moduleFile("assets/nexus.js",{localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},crypto:{randomUUID:()=>String(++n)},URL}).VNexus;
let record=nexus.save("forge","Sample",{kind:"item"});nexus.organize(record.id,"Examples","Renamed");
nexus.save("forge","Renamed",{kind:"block"},record.id);
assert.equal(nexus.get(record.id).folder,"Examples");
let backup=nexus.backup();nexus.clear();nexus.merge(backup);assert.equal(nexus.get(record.id).folder,"Examples");
let single=nexus.get(record.id);nexus.clear();nexus.merge(single);assert.equal(nexus.get(single.id).folder,"Examples");
assert.throws(()=>nexus.save("world","Invalid folder",{seed:"262"},undefined,"a".repeat(61)));
assert.equal(nexus.list().length,1);
const {seedView}=moduleFile("assets/atlas-link.js",{URL}).VAtlasLink;
const base="http://localhost/project/atlas/seed/";
const link=seedView(base,{edition:"Bedrock",dimension:"Nether",seed:"9223372036854775807",center:{x:-9,z:20}});
assert.equal(link.pathname,"/project/atlas/seed/");
assert.equal(link.searchParams.get("seed"),"9223372036854775807");
assert.equal(link.searchParams.get("dim"),"-1");
assert.equal(seedView(base,{edition:"Demo",seed:"1"}),null);
assert.equal(seedView(base,{edition:"Java",dimension:"custom:moon",seed:"1"}),null);
let model=moduleFile("assets/model-studio.js",{document:{getElementById:()=>null}}).VModel;
// Mount the actual Forge editor too. The geometry-only test skips its startup.
const controls = new Map();
const editor = {document:{getElementById(id) {
  if (!controls.has(id)) controls.set(id,{value:"",getContext(){return {};},replaceChildren(){}});
  return controls.get(id);
}},Option:class {},ResizeObserver:class {observe(){}}};
require("node:vm").runInNewContext(fs.readFileSync("assets/model-studio.js","utf8"),editor);
assert.equal(editor.VModel.snapshot().cubes.length,1);
assert.equal(typeof editor.VModel.restore,"function");
let point=model.transform([1,0,0],"child",[{name:"body",pivot:[0,0,0]},{name:"child",parent:"body",pivot:[0,0,0]}],{child:[0,0,90],body:[0,0,90]});assert.ok(Math.abs(point[0]+1)<1e-6&&Math.abs(point[1])<1e-6);
let snap=moduleFile("assets/atlas-snapshots.js").VAtlasSnapshots;
let html=fs.readFileSync("atlas/index.html","utf8"),source=html.split("\n").find(l=>l.startsWith("function section("));
let section=new Function("w","dim","x","z","sy","palette","index","bed","assert","chunk","air","blockId",source+";return section(w,dim,x,z,sy,palette,index,bed)");
for(let size of [16,32,48]){
 let vol={dim:"Overworld",x:0,y:0,z:0,size,blocks:new Int32Array(size**3).fill(-1)},c={h:new Int16Array(256).fill(-999),b:new Uint32Array(256),layer:new Uint32Array(256)};
 section({volume:vol,layerY:0},"Overworld",0,0,0,["stone"],()=>0,false,assert.ok,()=>c,()=>false,()=>1);
 assert.equal(vol.blocks[15+size*15+size*size*15],1);assert.equal(vol.blocks.filter(x=>x===1).length,4096);
 let p={schema:1,names:["","stone"],dims:[["Overworld",[{x:0,z:0,...c}]]],count:1,volume:vol};
 assert.equal(snap.unpack(p).volume.size,size);
}
let fusion=moduleFile("assets/fusion-mesh.js",{document:{getElementById:()=>null}}).VFusionMesh;
let mesh=fusion.parseOBJ("v 0 0 0\nv 1 0 0\nv 0 1 0\nf -3/-1 -2/-1 -1/-1");
assert.ok(fusion.ply(mesh).endsWith("3 0 1 2\n"));assert.throws(()=>fusion.parseOBJ("v 0 0 0\nf 1 2 3"));
console.log("PASS: Nexus folders and backup, Forge hierarchical rotation, Atlas capture sizes and snapshots, Fusion OBJ conversion.");
