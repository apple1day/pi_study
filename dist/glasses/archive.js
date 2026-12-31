// Uncompressed ZIP keeps the Arduino and Wokwi files directly portable without dependencies.
export function projectZip(files) {
  const entries=[], directory=[], utf8=new TextEncoder();
  let size=0, centralSize=0;
  for (const [name,text] of Object.entries(files)) {
    const path=utf8.encode(name), data=utf8.encode(text);
    let crc=-1;
    for (const byte of data) {
      crc^=byte;
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const header=new DataView(new ArrayBuffer(30));
    header.setUint32(0,0x04034b50,true);
    header.setUint16(4,20,true);
    header.setUint16(6,0x800,true);
    header.setUint16(12,33,true);
    header.setUint32(14,~crc,true);
    header.setUint32(18,data.length,true);
    header.setUint32(22,data.length,true);
    header.setUint16(26,path.length,true);
    const item=new DataView(new ArrayBuffer(46));
    item.setUint32(0,0x02014b50,true);
    item.setUint16(4,20,true);
    new Uint8Array(item.buffer).set(new Uint8Array(header.buffer,4),6);
    item.setUint32(42,size,true);
    entries.push(header,path,data);
    directory.push(item,path);
    centralSize+=46+path.length;
    size+=30+path.length+data.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,directory.length/2,true);
  end.setUint16(10,directory.length/2,true);
  end.setUint32(12,centralSize,true);
  end.setUint32(16,size,true);
  return new Blob([...entries,...directory,end],{type:'application/zip'});
}
