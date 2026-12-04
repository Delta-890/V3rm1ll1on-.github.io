"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
vm.runInThisContext(fs.readFileSync("assets/forge.js","utf8"));
vm.runInThisContext(fs.readFileSync("assets/free-will.js","utf8"));
class Item{constructor(typeId,amount){this.typeId=typeId;this.amount=amount;this.maxAmount=typeId.includes("wooden_")?1:64}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId&&this.maxAmount>1}}
const code=VFreeWill.SCRIPT.replace(/^import[^\n]*\n/,""),f=new Function("world","system","ItemStack",code+"\nreturn {recipe,craft,eat,step,count};")({}, {runInterval(){},currentTick:100},Item);
function inv(arr){let a=arr.slice();return {size:a.length,getItem:i=>a[i]?.clone(),setItem:(i,v)=>a[i]=v?.clone(),a}}
let c=inv([new Item("minecraft:oak_log",5),...Array(11)]);for(let i=0;i<15;i++)f.craft(c);
for(let t of ["crafting_table","stick","wooden_pickaxe","wooden_sword"])assert.ok(f.count(c,"minecraft:"+t),t);
let full=inv([new Item("minecraft:oak_log",2),new Item("minecraft:stone",64)]);assert.equal(f.recipe(full,[["minecraft:oak_log",1]],"minecraft:oak_planks",4),false);assert.equal(full.a[0].amount,2);
let merge=inv([new Item("minecraft:oak_log",2),new Item("minecraft:oak_planks",60)]);assert.equal(f.recipe(merge,[["minecraft:oak_log",1]],"minecraft:oak_planks",4),true);assert.equal(merge.a[1].amount,64);
let food=inv([new Item("minecraft:apple",2)]),h={currentValue:10,effectiveMax:20,setCurrentValue(v){this.currentValue=v;return true}};assert.equal(f.eat({id:"a"},food,h,100),true);assert.equal(h.currentValue,14);assert.equal(food.a[0].amount,1);assert.equal(f.eat({id:"a"},food,h,101),false);
let r=VFreeWill.build(new Uint8Array([137,80,78,71,13,10,26,10])),bm=JSON.parse(r.b["manifest.json"]),rm=JSON.parse(r.r["manifest.json"]);assert.deepEqual(bm.header.version,[0,2,0]);assert.deepEqual(bm.dependencies[0].version,rm.header.version);assert.equal(bm.dependencies[0].uuid,rm.header.uuid);assert.equal(bm.modules.find(m=>m.type==="script").entry,"scripts/main.js");assert.ok(r.archive.length>1000);
console.log("PASS: Free Will crafting, inventory capacity, merging, healing cooldown and pack linkage (mocked, not Minecraft runtime).");
