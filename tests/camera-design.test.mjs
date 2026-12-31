import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_COMPONENTS, CAMERA_SOURCES, cameraPorts, cameraConnections } from '../dist/camera-design.js';

const camera = (id, type='csi_camera', port='auto') => ({id,type,x:720,y:120,props:{port}});
const project = (board, ...components) => ({board,components,wires:[]});
const clone = value => JSON.parse(JSON.stringify(value));
const freeze = value => {
  if (value && typeof value === 'object') {Object.values(value).forEach(freeze); Object.freeze(value);}
  return value;
};

test('camera components describe dedicated interfaces and cannot create GPIO terminals', () => {
  assert.deepEqual(Object.keys(CAMERA_COMPONENTS), ['csi_camera','usb_camera']);
  for (const component of Object.values(CAMERA_COMPONENTS)) {
    assert.deepEqual(component.terminals, []);
    assert.equal(component.defaults.port, 'auto');
    assert.ok(component.width > 0 && component.height > 0);
    assert.match(component.description, /这里不/);
    assert.throws(() => component.terminals.push({id:'GPIO'}), TypeError);
  }
  assert.equal(CAMERA_COMPONENTS.csi_camera.cameraSidePins, 15);
});

test('Pi 4B has one dedicated 15-pin CSI; Pi 5 exposes two 22-pin CAM/DISP sockets', () => {
  const pi4 = cameraPorts('pi4b'), pi5 = cameraPorts('pi5');
  assert.deepEqual(pi4.filter(port => port.kind === 'csi').map(port => [port.id,port.connectorPins,port.lanes]), [['csi',15,2]]);
  assert.deepEqual(pi5.filter(port => port.kind === 'csi').map(port => [port.id,port.connectorPins,port.lanes]), [['cam0',22,4],['cam1',22,4]]);
  assert.equal(pi4.filter(port => port.kind === 'usb').length, 4);
  assert.equal(pi5.filter(port => port.kind === 'usb').length, 4);
  assert.ok(!pi4.some(port => /dsi|hdmi|gpio|power/.test(port.id)));
  assert.throws(() => cameraPorts('unsupported'), /pi4b.*pi5/);
});

test('dedicated connection anchors align with the existing board artwork on each board', () => {
  const at = (board, id) => cameraPorts(board).find(port => port.id === id);
  assert.deepEqual([at('pi4b','csi').x, at('pi4b','csi').y, at('pi4b','csi').boardPartId], [353,447,'csi']);
  assert.deepEqual([at('pi5','cam0').x, at('pi5','cam0').y, at('pi5','cam0').boardPartId], [411,456.5,'mipi0']);
  assert.deepEqual([at('pi5','cam1').x, at('pi5','cam1').y, at('pi5','cam1').boardPartId], [450,456.5,'mipi1']);
  assert.deepEqual([at('pi4b','usb2-1').x,at('pi4b','usb2-1').y,at('pi4b','usb2-2').y], [550,457.5,483.5]);
  assert.deepEqual([at('pi5','usb2-1').y,at('pi5','usb2-2').y], [317.5,343.5]);
  for (const board of ['pi4b','pi5']) assert.deepEqual([at(board,'usb3-1').y,at(board,'usb3-2').y], [387.5,413.5]);
});

test('legacy projects and missing props default to a Pi 4B automatic design connection', () => {
  const result = cameraConnections({components:[{id:'camera1',type:'csi_camera',x:720,y:120}],wires:[]});
  assert.equal(result.boardId, 'pi4b');
  assert.equal(result.valid, true);
  const connection = result.connections[0];
  assert.equal(connection.portId, 'csi');
  assert.equal(connection.requestedPort, 'auto');
  assert.deepEqual(connection.componentPoint, {x:720,y:179});
  assert.match(connection.cable, /相机端 15 针.*主板端 15 针/);
  assert.match(connection.note, /设计连接.*未检测设备、未采集图像/);
  assert.match(connection.note, /DSI 显示口不能/);
});

test('auto assignment is capacity bounded and Pi 5 4-lane does not upgrade the camera module', () => {
  const result = cameraConnections(project('pi5',camera('front'),camera('rear'),camera('third')));
  assert.deepEqual(result.connections.map(item => item.portId), ['cam0','cam1',null]);
  assert.deepEqual(result.connections.map(item => item.status), ['assigned','assigned','unassigned']);
  assert.equal(result.valid, false);
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-port-capacity').length, 1);
  assert.match(result.connections[0].cable, /相机端 15 针.*主板端 22 针/);
  assert.match(result.connections[0].note, /4-lane 不代表.*4-lane/);
  assert.match(result.connections[0].note, /一个相机或显示器/);
});

test('explicit reservations win over auto even when the explicit camera occurs later', () => {
  const result = cameraConnections(project('pi5',camera('auto'),camera('fixed','csi_camera','cam0')));
  assert.equal(result.valid, true);
  assert.deepEqual(result.connections.map(item => item.portId), ['cam1','cam0']);
});

test('all explicit duplicate claims conflict and auto cannot steal the disputed port', () => {
  const result = cameraConnections(project('pi5',camera('a','csi_camera','cam0'),camera('b','csi_camera','cam0'),camera('c')));
  assert.deepEqual(result.connections.map(item => item.status), ['conflict','conflict','assigned']);
  assert.deepEqual(result.connections.map(item => item.compatible), [false,false,true]);
  assert.deepEqual(result.connections.map(item => item.portId), ['cam0','cam0','cam1']);
  assert.ok(result.connections.slice(0,2).every(item => item.boardPoint?.x === 411));
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-port-conflict').length, 2);
  assert.equal(result.valid, false);
});

test('CSI and USB selections cannot cross buses, and GPIO or DSI labels are not camera sockets', () => {
  const result = cameraConnections(project('pi4b',
    camera('csi','csi_camera','usb2-1'),camera('usb','usb_camera','csi'),
    camera('gpio','csi_camera','pi:3'),camera('display','csi_camera','dsi')));
  assert.ok(result.connections.every(item => item.status === 'incompatible' && !item.compatible && item.boardPoint === null));
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-port-kind').length, 2);
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-port-invalid').length, 2);
});

test('a board switch preserves an invalid saved selection until the user changes it', () => {
  const input = project('pi4b',camera('front','csi_camera','cam0'));
  const result = cameraConnections(input);
  assert.equal(input.components[0].props.port, 'cam0');
  assert.equal(result.connections[0].status, 'incompatible');
  assert.match(result.diagnostics[0].message, /切换主板后请重新选择/);
  input.components[0].props.port = 'auto';
  assert.equal(cameraConnections(input).connections[0].portId, 'csi');
  input.board = 'pi5';
  assert.equal(cameraConnections(input).connections[0].portId, 'cam0');
});

test('four direct USB designs fit; a fifth needs a different design and no /dev/video mapping is invented', () => {
  const result = cameraConnections(project('pi5', ...Array.from({length:5}, (_,i) => camera(`usb${i}`,'usb_camera'))));
  assert.deepEqual(result.connections.map(item => item.portId), ['usb2-1','usb2-2','usb3-1','usb3-2',null]);
  assert.ok(result.connections.every(item => /编号不等于 \/dev\/videoN/.test(item.note)));
  assert.ok(result.connections.every(item => /USB 数据线/.test(item.cable)));
  assert.equal(result.connections[4].status, 'unassigned');
});

test('none leaves a deliberately unassigned camera and does not consume a socket', () => {
  const result = cameraConnections(project('pi4b',camera('parked','csi_camera','none'),camera('active')));
  assert.deepEqual(result.connections.map(item => item.portId), [null,'csi']);
  assert.equal(result.connections[0].status, 'unassigned');
  assert.equal(result.diagnostics[0].code, 'camera-port-unassigned');
  assert.equal(result.valid, false);
});

test('planner is deterministic, does not mutate documents, and returns isolated records', () => {
  const input = freeze(project('pi5',camera('front'),camera('side','usb_camera','usb3-2')));
  const before = clone(input), first = cameraConnections(input), second = cameraConnections(input);
  assert.deepEqual(first, second);
  assert.deepEqual(input, before);
  first.ports[0].x = -100;
  first.connections[0].sourceIds.push('bad');
  first.connections[0].boardPoint.x = -100;
  assert.equal(cameraPorts('pi5')[0].x, 411);
  assert.deepEqual(cameraConnections(input), second);
});

test('invalid board and malformed project data do not silently choose another board', () => {
  assert.equal(cameraConnections(null).valid, false);
  assert.equal(cameraConnections([]).valid, false);
  const invalid = cameraConnections(project('pi6',camera('front')));
  assert.equal(invalid.boardId, null);
  assert.deepEqual(invalid.ports, []);
  assert.equal(invalid.connections[0].status, 'incompatible');
  assert.ok(invalid.diagnostics.some(item => item.code === 'camera-board-invalid'));
  assert.equal(cameraConnections({board:'pi4b',components:{}}).valid, false);
});

test('duplicate or empty ids and non-string explicit ports fail predictably', () => {
  const result = cameraConnections(project('pi5',
    camera('duplicate'), {id:'duplicate',type:'led'}, camera(''),
    camera('null-port','csi_camera',null), camera('array-port','csi_camera',['cam0'])));
  assert.ok(result.connections.every(item => item.status === 'incompatible'));
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-component-id-invalid').length, 2);
  assert.equal(result.diagnostics.filter(item => item.code === 'camera-port-invalid').length, 2);
});

test('ordinary components and malformed coordinates cannot create fictitious capture state or NaN paths', () => {
  const result = cameraConnections(project('pi5',
    {id:'led1',type:'led',props:{port:'cam0'}},
    {id:'front',type:'csi_camera',x:NaN,y:120,props:{port:'auto'}}));
  assert.equal(result.connections.length, 1);
  assert.equal(result.connections[0].componentPoint, null);
  assert.equal(result.connections[0].portId, 'cam0');
  for (const key of ['video','stream','detected','frames','image']) assert.equal(Object.hasOwn(result.connections[0],key), false);
});

test('fabricated GPIO wires are rejected without becoming camera connections', () => {
  const input = project('pi4b',camera('front'));
  input.wires = [{id:'fake',from:'pi:3',to:'front:CSI'}];
  const result = cameraConnections(input);
  assert.equal(result.valid, false);
  assert.ok(result.diagnostics.some(item => item.code === 'camera-gpio-wire'));
  assert.equal(result.connections[0].portId, 'csi');
  assert.deepEqual(input.wires, [{id:'fake',from:'pi:3',to:'front:CSI'}]);
});

test('all factual camera notes point to primary Raspberry Pi sources', () => {
  const sourceIds = new Set(CAMERA_SOURCES.map(source => source.id));
  assert.ok(CAMERA_SOURCES.every(source => new URL(source.url).hostname === 'www.raspberrypi.com'));
  for (const board of ['pi4b','pi5']) {
    const result = cameraConnections(project(board,camera('csi'),camera('usb','usb_camera')));
    for (const connection of result.connections) assert.ok(connection.sourceIds.every(id => sourceIds.has(id)));
  }
});
