import { getBoardProfile } from './board-profiles.js?v=1.16.0';

/**
 * Connector planning only: no image capture, camera detection, GPIO terminals,
 * CSI signalling or USB protocol emulation. Do not add these paths to wires.
 * Coordinates use the same SVG space as board-drawing.js, not millimetres.
 */
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const CAMERA_SOURCES = freeze([
  {id:'camera-install', title:'Raspberry Pi 摄像头安装、排线与 USB 摄像头', url:'https://www.raspberrypi.com/documentation/accessories/camera-software.html'},
  {id:'camera-hardware', title:'Raspberry Pi 摄像头硬件与 CSI 接口', url:'https://www.raspberrypi.com/documentation/accessories/camera.html'},
  {id:'camera-cable', title:'Raspberry Pi Standard–Mini 摄像头排线', url:'https://www.raspberrypi.com/products/camera-cable/'},
  {id:'pi4-product', title:'Raspberry Pi 4 Model B 官方规格', url:'https://www.raspberrypi.com/products/raspberry-pi-4-model-b/'},
  {id:'pi5-product', title:'Raspberry Pi 5 官方规格', url:'https://www.raspberrypi.com/products/raspberry-pi-5/'},
]);

export const CAMERA_COMPONENTS = freeze({
  csi_camera: {
    label:'CSI 摄像头', color:'#8795c9', width:176, height:118,
    description:'15 针相机端模块的接口设计。Pi 4B 接独立 CSI；Pi 5 接 CAM/DISP0 或 1，须匹配 15→22 针相机排线。专用接口没有 GPIO 接线端子；这里不采集图像。',
    terminals:[], defaults:{port:'auto'}, interfaceKind:'csi', cameraSidePins:15,
  },
  usb_camera: {
    label:'USB 摄像头', color:'#759fb8', width:176, height:118,
    description:'通过主板 USB-A 主机口规划摄像头连接。实际可用的格式、带宽、供电和系统驱动须在实机核对；这里不枚举设备或采集图像。',
    terminals:[], defaults:{port:'auto'}, interfaceKind:'usb',
  },
});

const usbPorts = (version, y) => [18.5, 44.5].map((offset, i) => ({
  id:`usb${version}-${i + 1}`, label:`USB ${version}.0 · ${i + 1}`,
  kind:'usb', x:550, y:y + offset, usbVersion:`${version}.0`,
  boardPartId:`usb${version}`, connector:'USB-A',
}));

const PORTS = freeze({
  pi4b:[
    {id:'csi', label:'CSI / CAMERA', kind:'csi', x:353, y:447, boardPartId:'csi', connectorPins:15, lanes:2, connector:'Standard CSI'},
    ...usbPorts(2,439), ...usbPorts(3,369),
  ],
  pi5:[
    {id:'cam0', label:'CAM/DISP0', kind:'csi', x:411, y:456.5, boardPartId:'mipi0', connectorPins:22, lanes:4, connector:'Mini CAM/DISP'},
    {id:'cam1', label:'CAM/DISP1', kind:'csi', x:450, y:456.5, boardPartId:'mipi1', connectorPins:22, lanes:4, connector:'Mini CAM/DISP'},
    ...usbPorts(2,299), ...usbPorts(3,369),
  ],
});

/** Fresh records; id labels are design identifiers, not Linux device names. */
export function cameraPorts(boardId) {
  const board = getBoardProfile(boardId);
  return (PORTS[board.id] ?? []).map(port => ({...port}));
}

const isCamera = part => part && Object.hasOwn(CAMERA_COMPONENTS, part.type);
const pointFor = part => Number.isFinite(part.x) && Number.isFinite(part.y)
  ? {x:part.x, y:part.y + CAMERA_COMPONENTS[part.type].height / 2} : null;
const sourcesFor = (kind, boardId) => [boardId === 'pi5' ? 'pi5-product' : 'pi4-product',
  'camera-install', ...(kind === 'csi' ? ['camera-hardware', 'camera-cable'] : [])];
const cableFor = (kind, boardId) => kind === 'usb'
  ? 'USB 数据线；主板端为 USB-A，相机端接头按设备规格匹配。'
  : boardId === 'pi5'
    ? 'Standard–Mini 相机排线：相机端 15 针，Pi 5 主板端 22 针。'
    : 'Standard–Standard 相机排线：相机端 15 针，Pi 4B 主板端 15 针。';
const noteFor = (kind, boardId) => kind === 'usb'
  ? '设计连接；未检测设备、未采集图像。USB 口编号不等于 /dev/videoN；实机须核对驱动、格式、带宽与供电。'
  : boardId === 'pi5'
    ? '设计连接；未检测设备、未采集图像。CAM/DISP 同一口只能由一个相机或显示器使用；相机排线须匹配两端接口。主板 4-lane 不代表 15 针相机支持 4-lane。'
    : '设计连接；未检测设备、未采集图像。使用独立 CSI / CAMERA 口；DSI 显示口不能作为第二个摄像头口。';

/**
 * Resolve project.components[].props.port without changing the project.
 * port: 'auto' (default), 'none', or a cameraPorts() id.
 * Explicit claims reserve ports before autos. Duplicate claims are all conflicts;
 * auto never silently takes a conflicted port or rewrites a saved selection.
 *
 * Return {boardId,ports,connections,diagnostics,valid}. Connections use absolute
 * boardPoint / componentPoint (left midpoint); null points cannot be drawn.
 * Status: assigned | unassigned | conflict | incompatible.
 * compatible means a usable design assignment, NOT validated real hardware.
 * Each diagnostic is {severity,code,componentId,message}; board errors use null.
 * USB hubs, DSI display allocations, other USB peripherals and bandwidth/power
 * accounting are outside this camera-only planner.
 */
export function cameraConnections(project = {}) {
  const diagnostics = [];
  const report = (severity, code, componentId, message) => diagnostics.push({severity, code, componentId, message});
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    report('error', 'camera-project-invalid', null, '摄像头设计需要有效的项目对象。');
    return {boardId:null, ports:[], connections:[], diagnostics, valid:false};
  }
  let boardId = null, ports = [];
  try {boardId = getBoardProfile(project.board).id; ports = cameraPorts(boardId);}
  catch {report('error', 'camera-board-invalid', null, '摄像头设计仅支持 Raspberry Pi 4B 或 Pi 5；请检查主板选择。');}
  const components = Array.isArray(project.components) ? project.components : [];
  if (project.components !== undefined && !Array.isArray(project.components)) {
    report('error', 'camera-components-invalid', null, '项目的元件列表必须是数组。');
  }
  if (boardId && !ports.length && components.some(isCamera)) {
    report('error', 'camera-board-invalid', null, 'CSI 与 USB 摄像头接口设计需要选择树莓派 4B 或 Pi 5。');
    boardId = null;
  }
  const idCounts = new Map();
  for (const part of components) if (part && typeof part.id === 'string') idCounts.set(part.id, (idCounts.get(part.id) || 0) + 1);
  const byPort = new Map(ports.map(port => [port.id, port]));
  const connections = components.filter(isCamera).map(part => {
    const kind = CAMERA_COMPONENTS[part.type].interfaceKind;
    const requestedPort = part.props?.port === undefined ? 'auto' : part.props.port;
    return {
      componentId:typeof part.id === 'string' ? part.id : null,
      type:part.type, kind, requestedPort, portId:null, portLabel:null,
      boardPoint:null, componentPoint:pointFor(part),
      status:'unassigned', compatible:false, cable:boardId ? cableFor(kind, boardId) : '',
      note:boardId ? noteFor(kind, boardId) : '主板无效；无法分配设计连接。',
      sourceIds:boardId ? sourcesFor(kind, boardId) : [],
    };
  });
  const explicit = new Map(), autos = [];
  const assign = (connection, port) => {
    Object.assign(connection, {portId:port.id, portLabel:port.label, boardPoint:{x:port.x, y:port.y}, status:'assigned', compatible:true});
  };
  for (const connection of connections) {
    const {componentId, requestedPort, kind} = connection;
    if (!componentId || idCounts.get(componentId) !== 1) {
      connection.status = 'incompatible';
      report('error', 'camera-component-id-invalid', componentId, '摄像头需要非空且唯一的元件 ID。');
      continue;
    }
    if (!boardId) {connection.status = 'incompatible'; continue;}
    if (requestedPort === 'none') {
      report('info', 'camera-port-unassigned', componentId, `${componentId} 尚未分配主板接口。`);
    } else if (requestedPort === 'auto') {
      autos.push(connection);
    } else if (typeof requestedPort !== 'string' || !byPort.has(requestedPort)) {
      connection.status = 'incompatible';
      report('error', 'camera-port-invalid', componentId, `${componentId} 选择的接口不在当前主板上；切换主板后请重新选择接口或使用自动分配。`);
    } else if (byPort.get(requestedPort).kind !== kind) {
      connection.status = 'incompatible';
      report('error', 'camera-port-kind', componentId, `${componentId} 的 ${kind.toUpperCase()} 接口与所选主板口不兼容。CSI 相机与 USB 摄像头不能互换接口。`);
    } else {
      if (!explicit.has(requestedPort)) explicit.set(requestedPort, []);
      explicit.get(requestedPort).push(connection);
    }
  }
  const reserved = new Set(explicit.keys());
  for (const [portId, claims] of explicit) {
    const port = byPort.get(portId);
    for (const connection of claims) {
      if (claims.length === 1) assign(connection, port);
      else {
        Object.assign(connection, {portId, portLabel:port.label, boardPoint:{x:port.x, y:port.y}, status:'conflict'});
        report('error', 'camera-port-conflict', connection.componentId, `${port.label} 被 ${claims.length} 个摄像头重复占用；每个主板口只能分配给一个摄像头。`);
      }
    }
  }
  for (const connection of autos) {
    const port = ports.find(candidate => candidate.kind === connection.kind && !reserved.has(candidate.id));
    if (port) {reserved.add(port.id); assign(connection, port);}
    else report('warning', 'camera-port-capacity', connection.componentId, `当前主板没有可用的 ${connection.kind.toUpperCase()} 口；请减少摄像头数量或调整接口分配。`);
  }
  // Reject fabricated GPIO endpoints even if an imported file bypassed the UI.
  const cameraIds = new Set(connections.map(connection => connection.componentId).filter(Boolean));
  for (const wire of Array.isArray(project.wires) ? project.wires : []) {
    for (const endpoint of [wire?.from, wire?.to]) {
      if (typeof endpoint !== 'string') continue;
      const componentId = endpoint.slice(0, endpoint.lastIndexOf(':'));
      if (cameraIds.has(componentId)) report('error', 'camera-gpio-wire', componentId, `${componentId} 没有 GPIO 接线端子；请删除普通导线，使用专用接口设计连接。`);
    }
  }
  return {boardId, ports, connections, diagnostics,
    valid:!!boardId && connections.every(connection => connection.status === 'assigned') && !diagnostics.some(item => item.severity === 'error')};
}
