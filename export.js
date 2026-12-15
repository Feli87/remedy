import {readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs'
import {baseline} from './research.js'
const target = 'dist/'
mkdirSync(target,{recursive:true})
const assets = ['air.css','air.html','air.js','app.js','assistant.js','board.js','director.js','editorial.css','engine.js','estudio.html','globe.js','index.html','journey.js','operations.css','operations.html','operations.js','style.css','validation.html','validation.js','year.js','globalsync.html','globalsync.js','globalsync.css','gs-globe.js','network.js']
for(const name of assets){
  let source=readFileSync(name,'utf8')
    .replaceAll('href="/','href="./').replaceAll('src="/','src="./')
    .replaceAll("url('/","url('./").replaceAll("fetch('/land.json')","fetch('./land.json')").replaceAll("fetch('/airports.json')","fetch('./airports.json')")
    .replaceAll("fetch('/api/copilot')","fetch('./offline.json')")
    .replaceAll("fetch('/api/copilot',","offlineOnly(")
  if(source.includes('offlineOnly('))source+="\nfunction offlineOnly(){return Promise.reject(new Error('Offline demo'))}\n"
  if(name.endsWith('.html'))source=source.replace('<nav>', '<nav><a href="https://github.com/Feli87/remedy" rel="noreferrer">GitHub ↗</a>')
  writeFileSync(target+name,source)
}
writeFileSync(target+'offline.json',JSON.stringify({enabled:false,models:[],baseline}))
for(const name of ['land.json','airports.json','inter-light.woff2','inter.woff2','jet.woff2','LICENSE-Inter.txt','LICENSE-JetBrainsMono.txt']) copyFileSync(name,target+name)
