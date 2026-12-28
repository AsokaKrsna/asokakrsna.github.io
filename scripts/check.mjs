// Run after npm run build. No browser or extra dependencies required.
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
const data = JSON.parse(await readFile('data/portfolio-data.json', 'utf8'));
for (const file of ['index.html','nerd.html']) {
  const html = await readFile(file, 'utf8');
  if(file==='nerd.html'){assert(html.length > 200);continue;}
  assert(!html.includes('{{') && !html.includes('>undefined'));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size,'Duplicate anchors');
  for (const [,value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if(value.startsWith('#')) assert(ids.includes(value.slice(1)), value);
    else if(!/^(https?:|mailto:|tel:)/.test(value)) await access(value.split('?')[0]);
  }
  for (const paper of data.research) if(paper.academic!==false && paper.doi) assert(html.includes(paper.doi),paper.title);
  const order=['about','research','publications','projects','background','honors','writing','beyond','contact'];
  assert.deepEqual(ids.filter(id=>order.includes(id)),order);
  console.log(file,'passed');
}

// A new publication can be appended without changing the bio or layout.
const {renderMain} = await import('../js/academic-render.js');
const future = structuredClone(data);
future.research.push({title:'Sample publication',year:'2098',status:'preprint'});
future.projects.unshift({title:'Sample software',academic:true,year:'2099'});
const test = renderMain(future);

assert(test.split('<section id="publications">')[1].split('</article>')[0].includes('Sample publication'));
assert(test.split('<section id="projects">')[1].split('</article>')[0].includes('Sample software'));
assert.equal(test.split('<section id="publications">')[0],renderMain(data).split('<section id="publications">')[0]);
console.log('Future entries passed');
