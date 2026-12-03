import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
// Normal checkout: npm install && npm run build. Fallback supports the local Harness fixture.
const {build}=await import('tsdown').catch(()=>import('../../deepseek-harness/node_modules/tsdown/dist/index.mjs'));
const dependency=name=>{try{return import.meta.resolve(name);}catch{return pathToFileURL(resolve('.state/desktop-0.2.2-rc.5/node_modules',name,name==='zod'?'index.js':'lib/index.js')).href;}};
const alias=Object.fromEntries(['zod','@deepseek-ai/dsh-typert-protocol'].map(name=>[name,fileURLToPath(dependency(name))]));
await build({entry:['src/client.mjs'],outDir:'.state/client-build',format:'cjs',platform:'browser',external:['react'],alias,noExternal:[/.*/],dts:false,clean:false,config:false});
mkdirSync('dist',{recursive:true});
const code=readFileSync('.state/client-build/client.cjs','utf8');
writeFileSync('dist/client.js',`window.__ModuleLoader__.load({id:'dsh-context-budget',factory:require=>{var module={exports:{}};var exports=module.exports;\n${code}\nreturn module.exports;}});`);
await build({entry:['src/panel-host.mjs'],outDir:'dist',format:'esm',platform:'node',external:['@deepseek-ai/cordis'],alias,noExternal:[/.*/],dts:false,clean:false,config:false,outExtensions:()=>({js:'.mjs'})});
