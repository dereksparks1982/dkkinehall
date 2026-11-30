"use strict";
/* Minimal dependency-free simulation of the shared dialog-preparation logic.
 * Does not replace actual Ubuntu Electron modal/keyboard/pointer acceptance.
 * node docs/tests/dialog-single-dismiss.cjs
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../ui-dismiss.js"),"utf8");
const start=source.indexOf(" const dismissButton=d=>");
const end=source.indexOf(" let scheduled=false;",start);
assert(start>=0&&end>start,"Shared dialog policy was not found");
class Button{
 constructor(text="",parent=null,classes=[]){
  this.textContent=text;this.parentElement=parent;this.type="button";
  this.dataset={};this.disabled=false;this.attrs={};this.classes=new Set(classes);
  this.classList={add:name=>this.classes.add(name)};
 }
 matches(selector){return selector.split(",").some(s=>
  s===".dk-ui-close"&&this.classes.has("dk-ui-close")||
  s===".dk-movie-details-close"&&this.classes.has("dk-movie-details-close")||
  s==="[data-dk-dialog-close]"&&Object.hasOwn(this.dataset,"dkDialogClose"));}
 getAttribute(name){return this.attrs[name]??null;}
 setAttribute(name,val){this.attrs[name]=val;}
 closest(selector){return selector.split(",").some(x=>x==="."+this.parentElement?.className)?this.parentElement:null;}
}
const makeDialog=buttons=>({
 open:true,buttons:[...buttons],
 querySelectorAll(query){assert.equal(query,"button");return this.buttons;},
 prepend(button){this.buttons=this.buttons.filter(x=>x!==button);this.buttons.unshift(button);button.parentElement=this;}
});
const doc={createElement:tag=>{assert.equal(tag,"button");return new Button();}};
const {prepare}=vm.runInNewContext("(()=>{"+source.slice(start,end)+"return {prepare};})()",{
 document:doc,pair:en=>en,closeDialog:d=>{d.closed=true;return true;}
});
const header={className:"dk-studio-header"};
const studioX=new Button("×",header,["dk-ui-close"]);
const studio=makeDialog([studioX]);prepare(studio);prepare(studio);
assert.equal(studio.buttons.length,1);assert.equal(studioX.textContent,"×");

const originalClose=new Button("Close",{className:"footer"});
const oldHandler=()=>{};originalClose.onclick=oldHandler;originalClose.disabled=true;
const withClose=makeDialog([originalClose]);prepare(withClose);prepare(withClose);
assert.equal(withClose.buttons.length,1);
assert.equal(withClose.buttons[0],originalClose);
assert.equal(originalClose.onclick,oldHandler);
assert.equal(originalClose.disabled,true);
assert.equal(originalClose.textContent,"×");
assert.equal(originalClose.attrs["aria-label"],"Close");

const empty=makeDialog([]);prepare(empty);prepare(empty);
assert.equal(empty.buttons.length,1);
assert.equal(empty.buttons[0].textContent,"×");
assert.equal(typeof empty.buttons[0].onclick,"function");

const cancel=new Button("Cancel",{className:"footer"});
const needsExplicitX=makeDialog([cancel]);prepare(needsExplicitX);
assert.equal(needsExplicitX.buttons.length,2);
assert.equal(cancel.textContent,"Cancel");
console.log("Shared dialog dismissal simulation passed: single X; original guard preserved.");
