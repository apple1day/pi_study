import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = fileURLToPath(new URL('../docs/diy-electronics/', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? files(resolve(dir, e.name)) : [resolve(dir, e.name)]);

test('DIY curriculum contains exactly 30 sequential labs with independent status', () => {
  const ids = [];
  for (let i=1; i<=6; i++) {
    const text = read('labs-'+i+'.md');
    const entries = text.split(/^## (?=\d{2} )/m).slice(1);
    assert.equal(entries.length, 5);
    for (const lab of entries) {
      ids.push(+lab.slice(0,2));
      for (const label of ['**器材**','### 接线','### 实验步骤','### 验收','**配套**','仿真：','实机：待实测']) assert.ok(lab.includes(label), label);
    }
  }
  assert.deepEqual(ids, Array.from({length:30}, (_,i)=>i+1));
  assert.equal((read('README.md').match(/^\| \d{2} \|/gm)||[]).length, 30);
});

test('DIY Markdown relative links resolve (anchors not checked)', () => {
  for (const path of files(root).filter(p=>p.endsWith('.md'))) {
    for (const match of readFileSync(path,'utf8').matchAll(/\]\(([^)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (!target || /^https?:\/\//.test(target)) continue;
      assert.ok(existsSync(resolve(dirname(path), decodeURIComponent(target))), path+' -> '+target);
    }
  }
});

test('Wokwi example endpoints and MCU GP pins are internally consistent', () => {
  const pins = {
    'wokwi-pi-pico': /^(GP(?:[0-9]|1[0-9]|2[0-2]|26|27|28)|GND\.[1-8]|3V3)$/,
    'wokwi-resistor': /^[12]$/,
    'wokwi-led': /^[AC]$/,
    'wokwi-pushbutton': /^[12]\.[lr]$/,
    'wokwi-potentiometer': /^(VCC|GND|SIG)$/,
  };
  for (const name of ['01-led','07-button','10-pwm','12-adc']) {
    const base = 'wokwi/'+name+'/';
    const data = JSON.parse(read(base+'diagram.json'));
    const parts = new Map(data.parts.map(p=>[p.id,p.type]));
    assert.equal(parts.size,data.parts.length);
    assert.equal(parts.get('pico'),'wokwi-pi-pico');
    const wired = new Set();
    for (const connection of data.connections) {
      assert.equal(connection.length,4);
      for (const endpoint of connection.slice(0,2)) {
        const [id,pin] = endpoint.split(':');
        assert.ok(pins[parts.get(id)]?.test(pin),endpoint);
        wired.add(endpoint);
      }
    }
    for (const match of read(base+'main.py').matchAll(/Pin\((\d+)/g)) assert.ok(wired.has('pico:GP'+match[1]));
  }
});

test('Falstad text examples have headers and connected passive components', () => {
  for (const name of ['01-ohm','02-divider','03-rc','04-rc-filter']) {
    const lines=read('falstad/'+name+'.txt').trim().split('\n');
    assert.ok(lines.shift().startsWith('$ '));
    const nodes=new Map();
    for (const line of lines) {
      const [type,x1,y1,x2,y2]=line.split(' ');
      assert.ok(['v','r','c','w','g'].includes(type));
      const ends=[x1+','+y1];
      if(type!=='g')ends.push(x2+','+y2);
      for(const end of ends)nodes.set(end,(nodes.get(end)||0)+1);
    }
    assert.ok([...nodes.values()].every(count=>count>=2),'open node in '+name);
  }
});
