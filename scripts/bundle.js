
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..', '.build');
const saida = path.join(__dirname, '..', 'docs', 'app.js');
const modulos = {};

function varrer(dir) {
  for (const nome of fs.readdirSync(dir)) {
    const cheio = path.join(dir, nome);
    if (fs.statSync(cheio).isDirectory()) {
      if (nome !== 'testes') varrer(cheio);
    } else if (nome.endsWith('.js')) {
      const id = path.relative(raiz, cheio).replace(/\\/g, '/').replace(/\.js$/, '');
      modulos[id] = fs.readFileSync(cheio, 'utf8');
    }
  }
}
varrer(raiz);

let codigo = '(function(){\n"use strict";\nvar defs={};\nvar cache={};\n';
for (const [id, fonte] of Object.entries(modulos)) {
  codigo += `defs[${JSON.stringify(id)}]=function(module,exports,require){\n${fonte}\n};\n`;
}
codigo += `function resolver(de,pedido){
  var partes=de.split('/');partes.pop();
  pedido.split('/').forEach(function(p){
    if(p==='.'||p==='')return;
    if(p==='..')partes.pop();else partes.push(p);
  });
  return partes.join('/');
}
function carregar(id){
  if(cache[id])return cache[id].exports;
  if(!defs[id])throw new Error('Módulo não encontrado: '+id);
  var m=cache[id]={exports:{}};
  defs[id](m,m.exports,function(p){return carregar(resolver(id,p));});
  return m.exports;
}
carregar('ui/main');
})();\n`;
fs.mkdirSync(path.dirname(saida), { recursive: true });
fs.writeFileSync(saida, codigo);
console.log(`docs/app.js gerado (${Object.keys(modulos).length} módulos, ${(codigo.length / 1024).toFixed(1)} KB)`);
