'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Connector=require('../src/connector-style.js');
const Geometry=require('../src/connector-geometry.js');
const Connections=require('../src/connection-model.js');
const {migrateDocument,encodeProject,decodeProject,SCHEMA_VERSION}=require('../src/project-format.js');
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lb6PmwAAAABJRU5ErkJggg==';

function base(type,extra={}){return{id:`${type}-1`,type,x1:10,y1:20,x2:180,y2:90,color:'#765cff',width:7,...extra};}

test('pijl en lijn gebruiken hetzelfde genormaliseerde connectorcontract met twee toolbarpresets',()=>{
  const line=Connector.create('line',base('line'));
  const arrow=Connector.create('arrow',base('arrow'));
  for(const item of [line,arrow]){
    assert.equal(item.connectorModel,1);
    assert.equal(item.linePattern,'solid');
    assert.equal(item.arrowStyle,'modern');
    assert.equal(item.connectionStyle,'auto');
    assert.equal(Connector.isConnector(item),true);
  }
  assert.equal(line.arrowheads,'none');
  assert.equal(arrow.arrowheads,'end');
});

test('lijnpatronen en pijlpunten worden strikt genormaliseerd en ondersteunen beide uiteinden',()=>{
  assert.deepEqual(Connector.LINE_PATTERNS,['solid','dashed','dotted']);
  assert.deepEqual(Connector.ARROWHEADS,['none','start','end','both']);
  assert.deepEqual(Connector.canvasDash('solid',6),[]);
  assert.equal(Connector.canvasDash('dashed',6).length,2);
  assert.equal(Connector.canvasDash('dotted',6).length,2);
  assert.equal(Connector.hasStartArrow('both'),true);
  assert.equal(Connector.hasEndArrow('both'),true);
  assert.equal(Connector.hasStartArrow('end'),false);
  assert.equal(Connector.normalizeLinePattern('unknown'),'solid');
  assert.equal(Connector.normalizeArrowheads('unknown','arrow'),'end');
});

test('klassiek/modern en recht/gebogen/automatisch blijven één geometry- en snappingmodel delen',()=>{
  const target={id:'box',type:'rect',x1:200,y1:40,x2:300,y2:140};
  for(const type of ['line','arrow']){
    for(const connectionStyle of Connector.ROUTING_STYLES){
      let item=Connector.create(type,base(type,{connections:{start:null,end:null},connectionStyle,arrowheads:'both',arrowStyle:'classic'}));
      item=Connections.applyEndpointCandidate(item,'end',{targetId:'box',anchor:'w',x:200,y:90});
      const normalized=Connections.normalizeAnnotations([target,item],{strict:true}).annotations[1];
      assert.equal(normalized.connections.end.targetId,'box');
      assert.equal(normalized.arrowheads,'both');
      assert.equal(normalized.arrowStyle,'classic');
      assert.ok(Geometry.pathForConnector(normalized));
    }
  }
});

test('bestaande schema-3 pijl en lijn migreren verliesvrij naar connectorModel 1',()=>{
  const document={schemaVersion:SCHEMA_VERSION,scene:{annotations:[base('line'),base('arrow',{arrowStyle:'classic'})]},editor:{selectedId:null},extensions:{}};
  const migrated=migrateDocument(document,'legacy-090').document.scene.annotations;
  assert.deepEqual(migrated.map(item=>item.type),['line','arrow']);
  assert.equal(migrated[0].arrowheads,'none');
  assert.equal(migrated[1].arrowheads,'end');
  for(const item of migrated){assert.equal(item.connectorModel,1);assert.equal(item.linePattern,'solid');assert.deepEqual(item.connections,{start:null,end:null});}
});

test('.grabbr roundtrip bewaart nieuwe connectorstijlen en bestaande verbindingen',()=>{
  const scene={annotations:[base('rect',{id:'box',x1:200,y1:40,x2:300,y2:140}),Connector.create('arrow',base('arrow',{linePattern:'dotted',arrowheads:'both',arrowStyle:'modern',connectionStyle:'curved',connections:{start:null,end:{targetId:'box',anchor:'w'}}}))],shadow:{enabled:false}};
  scene.annotations=Connections.normalizeAnnotations(scene.annotations).annotations;
  const reopened=decodeProject(encodeProject({scene,sourceDataUrl:PNG,name:'Connector 0.9.0'})).scene.annotations.find(item=>item.id==='arrow-1');
  assert.equal(reopened.linePattern,'dotted');
  assert.equal(reopened.arrowheads,'both');
  assert.equal(reopened.connectionStyle,'curved');
  assert.equal(reopened.connections.end.targetId,'box');
});
