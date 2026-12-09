import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const version=process.argv[2];
if(!/^\d+$/.test(version||''))throw Error('Indica una versión numérica: npm run release:client -- 6');
for(const name of fs.readdirSync(root).filter(name=>name.endsWith('.js')&&name!=='sw.js')){
 const file=path.join(root,name),source=fs.readFileSync(file,'utf8');
 const next=source.replace(/((?:from\s+|import\s*\()\s*['"])(\.\/[^'"?]+\.js)(?:\?[^'"]*)?(['"])/g,`$1$2?v=${version}$3`);
 if(next!==source)fs.writeFileSync(file,next);
}
const html=path.join(root,'index.html');
fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace(/(\.\/(?:style\.css|app\.js))(?:\?[^"']*)?/g,`$1?v=${version}`));
const worker=path.join(root,'sw.js');
fs.writeFileSync(worker,fs.readFileSync(worker,'utf8').replace(/bolsillo-shell-v\d+/,`bolsillo-shell-v${version}`).replace(/(['"])(\.\/[^'"?]+\.(?:js|css))(?:\?[^'"]*)?(['"])/g,`$1$2?v=${version}$3`));
console.log(`Versión de cliente ${version}: módulos, estilos y caché actualizados.`);
