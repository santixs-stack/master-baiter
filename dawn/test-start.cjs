// Run node test-start.cjs from dawn/. No browser or external dependencies.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const code=readFileSync('lake.js','utf8')
const ctx=new Proxy({}, {get:()=>()=>ctx})
ctx.addColorStop=()=>{}
const document={createElement:()=>({getContext:()=>ctx})}
for(const [w,h] of [[0,0],[0,844],[390,0],[1,4000],[4000,1],[390,844],[844,390]]){
 const result=vm.runInNewContext(code+'\nbuildLake(w,h,1,0)',{w,h,document},{timeout:1000})
 if(!w||!h)assert.equal(result,null)
 else {assert.equal(typeof result,'function');result.release()}
}
console.log('Collapsed, narrow, portrait and wide layouts passed')