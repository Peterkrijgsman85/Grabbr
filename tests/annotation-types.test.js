const test=require('node:test');
const assert=require('node:assert/strict');
const Types=require('../src/annotation-types.js');
const Model=require('../src/model.js');

test('annotatietypen centraliseren toolgedrag, geometrie en property-capabilities',()=>{
  assert.equal(Types.toolBehavior('select'),'selection');
  assert.equal(Types.toolBehavior('arrow'),'drag');
  assert.equal(Types.toolBehavior('text'),'atomic');
  assert.equal(Types.coordinateKind('pen'),'points');
  assert.equal(Types.resizeMode('rect'),'box');
  assert.equal(Types.supportsProperty('arrow','arrowStyle'),true);
  assert.equal(Types.supportsProperty('line','arrowStyle'),false);
  assert.deepEqual(Model.propertyProfile('blur'),{color:false,strokeWidth:false,fontSize:false,stepSize:false,blurRadius:true,pixelBlockSize:false,arrowStyle:false,connectionStyle:false,annotationShadow:false});
});

test('lijnachtige annotaties bieden stabiele endpointbeschrijvingen voor latere verbindingen',()=>{
  const arrow={type:'arrow',x1:10,y1:20,x2:30,y2:40};
  assert.deepEqual(Types.endpointDescriptors(arrow),[
    {id:'start',xKey:'x1',yKey:'y1',x:10,y:20},
    {id:'end',xKey:'x2',yKey:'y2',x:30,y:40}
  ]);
  assert.deepEqual(Types.endpointDescriptors({type:'rect',x1:0,y1:0,x2:10,y2:10}),[]);
  assert.deepEqual(Types.endpointDescriptors({type:'text',x:5,y:6}),[]);
});

test('registratie verandert de bestaande toolset niet en activeert nog geen connectorfunctionaliteit',()=>{
  assert.deepEqual(Object.keys(Types.TOOL_BEHAVIORS).sort(),['arrow','blur','crop','ellipse','line','pen','pixelate','rect','redact','select','step','text'].sort());
  assert.equal(Types.supportsTool('connector'),false);
  assert.equal(Types.supportsTool('bezier'),false);
});
