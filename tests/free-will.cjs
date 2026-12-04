"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
vm.runInThisContext(fs.readFileSync("assets/forge.js","utf8"));
vm.runInThisContext(fs.readFileSync("assets/free-will.js","utf8"));
class Item{constructor(typeId,amount){this.typeId=typeId;this.amount=amount;this.maxAmount=/(pickaxe|sword)$/.test(typeId)?1:64;this.dur={damage:0,maxDurability:59}}clone(){let r=new Item(this.typeId,this.amount);r.dur={...this.dur};return r}getComponent(){return this.dur}isStackableWith(o){return this.typeId===o.typeId&&this.maxAmount>1}}
const code=VFreeWill.SCRIPT.replace(/^import[^\n]*\n/,""),f=new Function("world","system","ItemStack","EquipmentSlot",code+"\nreturn {recipe,craft,eat,step,count,equipBest,mine,threshold,personality,smelt,rememberHome,shelter,shelterPlan,identity,moveOne,share,storeSurplus,cooperate};")({}, {runInterval(){},currentTick:100},Item,{Mainhand:"main"});
function inv(arr){let a=arr.slice();return {size:a.length,getItem:i=>a[i]?.clone(),setItem:(i,v)=>a[i]=v?.clone(),a}}
let c=inv([new Item("minecraft:oak_log",5),...Array(11)]);for(let i=0;i<15;i++)f.craft(c);
for(let t of ["crafting_table","stick","wooden_pickaxe","wooden_sword"])assert.ok(f.count(c,"minecraft:"+t),t);
let full=inv([new Item("minecraft:oak_log",2),new Item("minecraft:stone",64)]);assert.equal(f.recipe(full,[["minecraft:oak_log",1]],"minecraft:oak_planks",4),false);assert.equal(full.a[0].amount,2);
let merge=inv([new Item("minecraft:oak_log",2),new Item("minecraft:oak_planks",60)]);assert.equal(f.recipe(merge,[["minecraft:oak_log",1]],"minecraft:oak_planks",4),true);assert.equal(merge.a[1].amount,64);
let food=inv([new Item("minecraft:apple",2)]),h={currentValue:10,effectiveMax:20,setCurrentValue(v){this.currentValue=v;return true}};assert.equal(f.eat({id:"a"},food,h,100),true);assert.equal(h.currentValue,14);assert.equal(food.a[0].amount,1);assert.equal(f.eat({id:"a"},food,h,101),false);
let r=VFreeWill.build(new Uint8Array([137,80,78,71,13,10,26,10])),bm=JSON.parse(r.b["manifest.json"]),rm=JSON.parse(r.r["manifest.json"]);assert.deepEqual(bm.header.version,[0,5,0]);assert.deepEqual(bm.dependencies[0].version,rm.header.version);assert.equal(bm.dependencies[0].uuid,rm.header.uuid);assert.equal(bm.modules.find(m=>m.type==="script").entry,"scripts/main.js");assert.ok(r.archive.length>1000);
console.log("PASS: Free Will crafting, inventory capacity, merging, healing cooldown and pack linkage (mocked, not Minecraft runtime).");

let stone=inv([new Item("minecraft:crafting_table",1),new Item("minecraft:stick",8),new Item("minecraft:cobblestone",5),new Item("minecraft:wooden_pickaxe",1),...Array(8)]);
for(let i=0;i<10;i++)f.craft(stone);
assert.equal(f.count(stone,"minecraft:stone_pickaxe"),1);
assert.equal(f.count(stone,"minecraft:stone_sword"),1);
let hand;const eq={getEquipment:()=>hand?.clone(),setEquipment:(k,v)=>{hand=v?.clone();return true}};
assert.equal(f.equipBest(stone,eq,["minecraft:stone_sword","minecraft:wooden_sword"]),true);
assert.equal(hand.typeId,"minecraft:stone_sword");
assert.equal(f.count(stone,"minecraft:stone_sword"),0);
assert.ok(f.threshold("cautious",true)>f.threshold("bold",false));
let props=new Map(),enabled=false,block={typeId:"minecraft:stone",permutation:"minecraft:stone",setType(t){this.typeId=t},setPermutation(t){this.typeId=t}};
let e={location:{x:0,y:64,z:0},dimension:{id:"minecraft:overworld",getBlock:()=>block},hasTag:()=>enabled,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
assert.equal(f.mine(e,stone,eq),"");assert.equal(block.typeId,"minecraft:stone");
enabled=true;assert.equal(f.mine(e,stone,eq),"Mined stone with pickaxe");assert.equal(block.typeId,"minecraft:air");assert.equal(f.count(stone,"minecraft:cobblestone"),1);assert.equal(props.get("fw_stone_mined"),1);
assert.equal(stone.a.find(i=>i?.typeId==="minecraft:stone_pickaxe").dur.damage,1);
block.typeId="minecraft:stone";e.location.x=20;assert.equal(f.mine(e,stone,eq),"");assert.equal(block.typeId,"minecraft:stone");
e.location.x=0;props.set("fw_stone_mined",12);assert.equal(f.mine(e,stone,eq),"");
let trait=f.personality(e);assert.equal(f.personality(e),trait);
console.log("PASS: stone tier, equipment swap, persistent traits, mining permissions, durability, zone and quota (mocked).");

let iron=inv([new Item("minecraft:crafting_table",1),new Item("minecraft:furnace",1),new Item("minecraft:raw_iron",5),new Item("minecraft:coal",5),new Item("minecraft:stick",8),...Array(7)]);
let savedProps=new Map(),builder={location:{x:0,y:64,z:0},dimension:{id:"minecraft:overworld"},hasTag:()=>true,getDynamicProperty:k=>savedProps.get(k),setDynamicProperty:(k,v)=>savedProps.set(k,v)};
assert.equal(f.smelt(builder,iron,0),true);assert.equal(f.smelt(builder,iron,1),false);
for(let i=1;i<5;i++)assert.equal(f.smelt(builder,iron,i*200),true);
assert.equal(f.count(iron,"minecraft:iron_ingot"),5);assert.equal(f.count(iron,"minecraft:coal"),0);assert.equal(f.count(iron,"minecraft:raw_iron"),0);
for(let i=0;i<8;i++)f.craft(iron);
assert.equal(f.count(iron,"minecraft:iron_pickaxe"),1);assert.equal(f.count(iron,"minecraft:iron_sword"),1);
let home=f.rememberHome(builder);builder.location.x=1;assert.deepEqual(f.rememberHome(builder),home);
savedProps.set("fw_test_anchor",JSON.stringify(home));
let blocks=new Map();builder.dimension.getBlock=p=>{let key=[p.x,p.y,p.z].join(",");return {get typeId(){return blocks.get(key)||(p.y===63?"minecraft:stone":"minecraft:air")},setType:t=>blocks.set(key,t)}};
builder.dimension.getEntities=()=>[];
let lumber=inv([new Item("minecraft:oak_planks",17),...Array(11)]);
builder.hasTag=()=>false;assert.equal(f.shelter(builder,lumber),"");assert.equal(blocks.size,0);
builder.hasTag=()=>true;
let first=f.shelterPlan(home)[0],key=[first.x,first.y,first.z].join(",");blocks.set(key,"minecraft:chest");assert.equal(f.shelter(builder,lumber),"");assert.equal(f.count(lumber,"minecraft:oak_planks"),17);blocks.delete(key);
for(let i=0;i<17;i++)assert.ok(f.shelter(builder,lumber));
assert.equal(blocks.size,17);assert.equal(f.count(lumber,"minecraft:oak_planks"),0);assert.equal(f.shelter(builder,lumber),"");
let grain=inv([new Item("minecraft:crafting_table",1),new Item("minecraft:wheat",3),...Array(10)]);assert.equal(f.craft(grain),"Crafted bread");assert.equal(f.count(grain,"minecraft:bread"),1);
console.log("PASS: iron processing, fuel balance, cooldown, home persistence, canopy permission, obstruction, material and quota checks, bread recipe (mocked).");

function citizen(agentId,role,inventory){let p=new Map([["fw_profession",role]]);return {id:agentId,typeId:"vermillion:free_will",getDynamicProperty:k=>p.get(k),setDynamicProperty:(k,v)=>p.set(k,v),getComponent:k=>k==="minecraft:inventory"?{container:inventory}:{currentValue:15},props:p}}
let donor=inv([new Item("minecraft:oak_planks",30),...Array(11)]),recipient=inv([new Item("minecraft:oak_planks",1),...Array(11)]),miner=citizen("miner","miner",donor),worker=citizen("builder","builder",recipient);
let ident=f.identity(miner);assert.deepEqual(f.identity(miner),ident);
assert.ok(f.share(miner,donor,[worker],100));assert.equal(f.count(donor,"minecraft:oak_planks"),29);assert.equal(f.count(recipient,"minecraft:oak_planks"),2);assert.equal(f.share(miner,donor,[worker],101),"");
let blocked=inv([new Item("minecraft:stone",64)]);assert.equal(f.moveOne(donor,blocked,"minecraft:oak_planks"),false);assert.equal(f.count(donor,"minecraft:oak_planks"),29);
assert.equal(f.cooperate(miner,[worker],100),1);
let chest=inv([undefined,undefined]),openStorage=false;miner.location={x:0,y:64,z:0};miner.dimension={id:"minecraft:overworld",getBlock:p=>p.x===-2?{typeId:"minecraft:chest",getComponent:()=>({container:chest})}:undefined};miner.hasTag=t=>openStorage&&t==="fw_test_storage";
assert.equal(f.storeSurplus(miner,donor,100),"");openStorage=true;assert.ok(f.storeSurplus(miner,donor,100));assert.equal(f.count(chest,"minecraft:oak_planks"),1);assert.equal(f.count(donor,"minecraft:oak_planks"),28);assert.equal(f.storeSurplus(miner,donor,101),"");miner.location.x=10;assert.equal(f.storeSurplus(miner,donor,300),"");
console.log("PASS: persistent names/professions, resource conservation, full recipient, sharing cooldown, ally count, storage permission and region checks (mocked).");
