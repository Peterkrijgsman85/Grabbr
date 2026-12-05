(function (root, factory) {
  const geometry = typeof module === 'object' && module.exports
    ? require('./connector-geometry.js')
    : root.GrabbrConnectorGeometry;
  const styles = typeof module === 'object' && module.exports
    ? require('./connector-style.js')
    : root.GrabbrConnectorStyle;
  const api = factory(geometry, styles);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrConnectionModel = api;
})(typeof self !== 'undefined' ? self : this, function (Geometry, Styles) {
  'use strict';

  const ANCHOR_IDS = Object.freeze(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);
  const ENDPOINT_IDS = Object.freeze(['start', 'end']);
  const CONNECTOR_TYPES = new Set(['connector', 'arrow', 'line']);
  const STEP_TYPE = 'step';
  const ANCHOR_TARGET_TYPES = new Set(['rect', 'ellipse']);
  const ANCHOR_TARGET_GEOMETRY = Object.freeze({ rect:'box', ellipse:'ellipse' });
  // Interaction radii are expressed in visible CSS pixels. Callers that work
  // in document coordinates provide screenScale so zoom and display DPR never
  // change the perceived magnetic distance.
  const SNAP_DISTANCE = 30;
  const ANCHOR_FEEDBACK_DISTANCE = 60;
  const STEP_SNAP_DISTANCE = SNAP_DISTANCE;
  const STEP_ANCHOR_FEEDBACK_DISTANCE = ANCHOR_FEEDBACK_DISTANCE;
  const ENDPOINT_KEYS = Object.freeze({
    start: Object.freeze({ x: 'x1', y: 'y1' }),
    end: Object.freeze({ x: 'x2', y: 'y2' })
  });
  const OPPOSITE_ENDPOINT = Object.freeze({ start: 'end', end: 'start' });
  const CURVE_CONTROL_KEYS = Object.freeze({ start: 'control1', end: 'control2' });

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function isConnector(value) { return Styles.isConnector(value); }
  function isStep(value) { return (typeof value === 'string' ? value : value?.type) === STEP_TYPE; }
  function supportsAnchors(value) { return ANCHOR_TARGET_TYPES.has(typeof value === 'string' ? value : value?.type); }
  function validEndpoint(endpoint) { return ENDPOINT_IDS.includes(endpoint); }
  function validAnchor(anchor) { return ANCHOR_IDS.includes(anchor); }
  function targetType(value) { const type=typeof value==='string'?value:value?.type;return ANCHOR_TARGET_TYPES.has(type)?type:null; }

  function bounds(value) {
    if (!value) return null;
    const x1 = Number(value.x1), y1 = Number(value.y1), x2 = Number(value.x2), y2 = Number(value.y2);
    if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1)
    };
  }

  function normalizeVector(value) {
    if(!value||!Number.isFinite(Number(value.x))||!Number.isFinite(Number(value.y)))return null;
    const x=Number(value.x),y=Number(value.y),length=Math.hypot(x,y);
    if(length<=1e-9)return null;const nx=Math.abs(length-1)<1e-12?x:x/length,ny=Math.abs(length-1)<1e-12?y:y/length;return{x:Math.abs(nx)<1e-12?0:nx,y:Math.abs(ny)<1e-12?0:ny};
  }

  function rectAnchorPoints(_target, box) {
    const left = box.x, right = box.x + box.width, top = box.y, bottom = box.y + box.height;
    const middleX = left + box.width / 2, middleY = top + box.height / 2;
    return [
      { id: 'nw', x: left, y: top },
      { id: 'n', x: middleX, y: top },
      { id: 'ne', x: right, y: top },
      { id: 'e', x: right, y: middleY },
      { id: 'se', x: right, y: bottom },
      { id: 's', x: middleX, y: bottom },
      { id: 'sw', x: left, y: bottom },
      { id: 'w', x: left, y: middleY }
    ];
  }

  function ellipseAnchorPoints(target, box) {
    const cx=box.x+box.width/2,cy=box.y+box.height/2,rx=box.width/2,ry=box.height/2;
    if(rx<=0||ry<=0)return [];
    const definitions=[['nw',-3*Math.PI/4],['n',-Math.PI/2],['ne',-Math.PI/4],['e',0],['se',Math.PI/4],['s',Math.PI/2],['sw',3*Math.PI/4],['w',Math.PI]];
    return definitions.map(([id,angle])=>{
      const rawCosine=Math.cos(angle),rawSine=Math.sin(angle),cosine=Math.abs(rawCosine)<1e-12?0:rawCosine,sine=Math.abs(rawSine)<1e-12?0:rawSine;
      return{id,x:cx+rx*cosine,y:cy+ry*sine,targetType:'ellipse',normal:normalizeVector({x:cosine/rx,y:sine/ry})};
    });
  }

  function anchorPoints(target) {
    const type=targetType(target),box=bounds(target);
    if(!type||!box)return [];
    return type==='ellipse'?ellipseAnchorPoints(target,box):rectAnchorPoints(target,box);
  }

  function anchorPoint(target, anchor) {
    return anchorPoints(target).find(point => point.id === anchor) || null;
  }

  function isVisibleAnchorTarget(target) {
    return supportsAnchors(target) && typeof target?.id === 'string' && target.id.length > 0 && target.hidden !== true && target.visible !== false;
  }

  function candidateScreenScale(options = {}) {
    const scale=options.screenScale||{};
    const x=Number(scale.x??scale.scaleX),y=Number(scale.y??scale.scaleY);
    return{x:Number.isFinite(x)&&x>0?x:1,y:Number.isFinite(y)&&y>0?y:1};
  }

  function snapCandidate(annotations, point, options = {}) {
    if (!point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return null;
    const maxDistance = Number.isFinite(Number(options.distance)) ? Math.max(0, Number(options.distance)) : SNAP_DISTANCE;
    const screenScale=candidateScreenScale(options);
    const excluded = new Set(Array.isArray(options.excludeIds) ? options.excludeIds : [options.excludeId].filter(Boolean));
    const list = Array.isArray(annotations) ? annotations : [];
    let best = null;
    list.forEach((target, targetIndex) => {
      if (!target || excluded.has(target.id) || !isVisibleAnchorTarget(target)) return;
      anchorPoints(target).forEach((anchor, anchorIndex) => {
        const documentDx=Number(point.x)-anchor.x,documentDy=Number(point.y)-anchor.y;
        const distance = Math.hypot(documentDx*screenScale.x,documentDy*screenScale.y);
        if (distance - maxDistance > 1e-9) return;
        const candidate = { targetId: target.id, anchor: anchor.id, x: anchor.x, y: anchor.y, distance, targetIndex, anchorIndex, ...(anchor.targetType?{targetType:anchor.targetType}:{}), ...(anchor.normal?{normal:anchor.normal}:{}) };
        if (!best || distance < best.distance - 1e-9 || (Math.abs(distance - best.distance) <= 1e-9 && (targetIndex > best.targetIndex || (targetIndex === best.targetIndex && anchorIndex < best.anchorIndex)))) best = candidate;
      });
    });
    return best ? { targetId: best.targetId, anchor: best.anchor, x: best.x, y: best.y, distance: best.distance, ...(best.targetType?{targetType:best.targetType}:{}), ...(best.normal?{normal:best.normal}:{}) } : null;
  }

  function snapProbe(annotations, point, options = {}) {
    const excludeId=options.excludeId||null;
    const distance=Number.isFinite(Number(options.distance))?Math.max(0,Number(options.distance)):SNAP_DISTANCE;
    const feedbackDistance=Number.isFinite(Number(options.feedbackDistance))?Math.max(distance,Number(options.feedbackDistance)):ANCHOR_FEEDBACK_DISTANCE;
    const shared={excludeId,screenScale:options.screenScale};
    const candidate=snapCandidate(annotations,point,{...shared,distance});
    const nearby=candidate||snapCandidate(annotations,point,{...shared,distance:feedbackDistance});
    return {candidate,nearby};
  }

  function stepSnapProbe(annotations, point, options = {}) { return snapProbe(annotations,point,options); }

  function endpointSnapshot(item, endpoint) {
    if (!isConnector(item) || !validEndpoint(endpoint)) return null;
    const keys = ENDPOINT_KEYS[endpoint], controlKey = CURVE_CONTROL_KEYS[endpoint];
    return {
      endpoint,
      connection: normalizeConnection(item.connections?.[endpoint]),
      point: { x: Number(item[keys.x]), y: Number(item[keys.y]) },
      curveControl: item.curve?.[controlKey] ? clone(item.curve[controlKey]) : null
    };
  }

  function assertEndpointPreserved(before, after, endpoint) {
    const previous = endpointSnapshot(before, endpoint), current = endpointSnapshot(after, endpoint);
    if (!previous || !current || JSON.stringify(previous) !== JSON.stringify(current)) throw new Error(`De ${endpoint}verbinding werd buiten de bedoelde endpointmutatie gewijzigd.`);
    return true;
  }

  function mutateEndpoint(item, endpoint, mutation = {}) {
    const source = isConnector(item) ? Geometry.normalizeConnector(clone(item), { legacyDefault: 'straight' }) : clone(item);
    if (!isConnector(source) || !validEndpoint(endpoint)) return source;
    const opposite = OPPOSITE_ENDPOINT[endpoint], next = clone(source);
    next.connections = normalizedConnections(source);
    if (Object.prototype.hasOwnProperty.call(mutation, 'connection')) next.connections[endpoint] = normalizeConnection(mutation.connection);
    if (mutation.point && Number.isFinite(Number(mutation.point.x)) && Number.isFinite(Number(mutation.point.y))) {
      setEndpointPoint(next, endpoint, { x: Number(mutation.point.x), y: Number(mutation.point.y) });
    }
    assertEndpointPreserved(source, next, opposite);
    return next;
  }

  function applyEndpointCandidate(item, endpoint, candidate) {
    if (!isConnector(item) || !validEndpoint(endpoint)) return clone(item);
    if (!candidate) return mutateEndpoint(item, endpoint, { connection: null });
    const connection = normalizeConnection(candidate);
    if (!connection || !Number.isFinite(Number(candidate.x)) || !Number.isFinite(Number(candidate.y))) return clone(item);
    return mutateEndpoint(item, endpoint, { connection, point: { x: candidate.x, y: candidate.y } });
  }

  function stepConnection(item) {
    return isStep(item) ? normalizeConnection(item.anchorConnection) : null;
  }

  function applyStepCandidate(item, point, candidate = null) {
    const next = clone(item);
    if (!isStep(next) || !point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return next;
    const connection = normalizeConnection(candidate);
    next.anchorConnection = connection;
    next.x = connection && Number.isFinite(Number(candidate?.x)) ? Number(candidate.x) : Number(point.x);
    next.y = connection && Number.isFinite(Number(candidate?.y)) ? Number(candidate.y) : Number(point.y);
    return next;
  }

  function detachStepFromAnnotation(item) {
    const next = clone(item);
    if (isStep(next)) next.anchorConnection = null;
    return next;
  }

  function normalizeConnection(value) {
    if (!value || typeof value !== 'object') return null;
    if (typeof value.targetId !== 'string' || !value.targetId || !validAnchor(value.anchor)) return null;
    const connection={targetId:value.targetId,anchor:value.anchor};
    if(value.targetType==='ellipse'){
      connection.targetType='ellipse';const normal=normalizeVector(value.normal);if(normal)connection.normal=normal;
    }
    return connection;
  }

  function connectionForTarget(target, anchor) {
    const point=anchorPoint(target,anchor);if(!point||typeof target?.id!=='string')return null;
    return{targetId:target.id,anchor,...(target.type==='ellipse'?{targetType:'ellipse',normal:point.normal}:{})};
  }

  function normalizedConnections(item) {
    if (!isConnector(item)) return null;
    return {
      start: normalizeConnection(item.connections?.start),
      end: normalizeConnection(item.connections?.end)
    };
  }

  function connectionAt(item, endpoint) {
    if (!isConnector(item) || !validEndpoint(endpoint)) return null;
    return normalizeConnection(item.connections?.[endpoint]);
  }

  function setEndpointPoint(item, endpoint, point) {
    if (!validEndpoint(endpoint) || !point) return item;
    const keys = ENDPOINT_KEYS[endpoint];
    item[keys.x] = point.x;
    item[keys.y] = point.y;
    return item;
  }

  function detachEndpointFromAnnotation(item, endpoint) {
    return mutateEndpoint(item, endpoint, { connection: null });
  }

  function detachAllFromAnnotation(item) {
    const detached = clone(item);
    if (isConnector(detached)) detached.connections = { start: null, end: null };
    else delete detached.connections;
    return detached;
  }

  function normalizeAnnotations(annotations, options = {}) {
    const list = (Array.isArray(annotations) ? annotations : []).map(clone);
    const byId = new Map(list.filter(item => typeof item?.id === 'string').map(item => [item.id, item]));
    const report = { legacyConnectors: [], detached: [], resolved: [], realigned: [], curveMigrated: [], stepDetached: [], stepResolved: [], stepRealigned: [] };

    for (const item of list) {
      if (!isConnector(item)) {
        delete item.connections;
        delete item.connectionStyle;
        delete item.curve;
        if (isStep(item)) {
          const connection=stepConnection(item);
          if (!connection) item.anchorConnection=null;
          else {
            const target=byId.get(connection.targetId);
            const point=target&&target.id!==item.id?anchorPoint(target,connection.anchor):null;
            if(!point){report.stepDetached.push({stepId:item.id||null,targetId:connection.targetId,anchor:connection.anchor,reason:target?'unsupported-target':'missing-target'});item.anchorConnection=null;}
            else {
              item.anchorConnection=connectionForTarget(target,connection.anchor);
              if(Number(item.x)!==point.x||Number(item.y)!==point.y)report.stepRealigned.push({stepId:item.id||null,targetId:connection.targetId,anchor:connection.anchor,from:{x:item.x,y:item.y},to:{x:point.x,y:point.y}});
              item.x=point.x;item.y=point.y;
              report.stepResolved.push({stepId:item.id||null,targetId:connection.targetId,anchor:connection.anchor});
            }
          }
        } else delete item.anchorConnection;
        continue;
      }
      if (!item.connections || typeof item.connections !== 'object') report.legacyConnectors.push(item.id || null);
      item.connections = normalizedConnections(item);
      for (const endpoint of ENDPOINT_IDS) {
        const connection = item.connections[endpoint];
        if (!connection) continue;
        const target = byId.get(connection.targetId);
        const point = target && target.id !== item.id ? anchorPoint(target, connection.anchor) : null;
        if (!point) {
          report.detached.push({ connectorId: item.id || null, endpoint, targetId: connection.targetId, anchor: connection.anchor, reason: target ? 'unsupported-target' : 'missing-target' });
          item.connections[endpoint] = null;
          continue;
        }
        item.connections[endpoint]=connectionForTarget(target,connection.anchor);
        const keys = ENDPOINT_KEYS[endpoint];
        if (Number(item[keys.x]) !== point.x || Number(item[keys.y]) !== point.y) report.realigned.push({ connectorId: item.id || null, endpoint, targetId: connection.targetId, anchor: connection.anchor, from: { x: item[keys.x], y: item[keys.y] }, to: { x: point.x, y: point.y } });
        setEndpointPoint(item, endpoint, point);
        report.resolved.push({ connectorId: item.id || null, endpoint, targetId: connection.targetId, anchor: connection.anchor });
      }
      const normalizedGeometry = Geometry.normalizeConnector(item, { legacyDefault: 'straight' });
      if (Geometry.geometryChanged(item, normalizedGeometry)) report.curveMigrated.push({ connectorId: item.id || null, from: item.connectionStyle || null, to: normalizedGeometry.connectionStyle });
      Object.keys(item).forEach(key => delete item[key]);
      Object.assign(item, normalizedGeometry);
    }

    report.changed = report.legacyConnectors.length > 0 || report.detached.length > 0 || report.realigned.length > 0 || report.curveMigrated.length > 0 || report.stepDetached.length > 0 || report.stepRealigned.length > 0;
    if (options.strict) assertConnections(list);
    return { annotations: list, report };
  }

  function connectEndpoint(annotations, connectorId, endpoint, targetId, anchor) {
    if (!validEndpoint(endpoint)) throw new Error(`Onbekend verbindingseindpunt: ${endpoint}`);
    if (!validAnchor(anchor)) throw new Error(`Onbekend ankerpunt: ${anchor}`);
    const list = (Array.isArray(annotations) ? annotations : []).map(clone);
    const connectorIndex = list.findIndex(item => item?.id === connectorId);
    const connector = list[connectorIndex];
    const target = list.find(item => item?.id === targetId);
    if (!isConnector(connector)) throw new Error('De gekozen annotatie is geen pijl of lijn.');
    if (!supportsAnchors(target)) throw new Error('Het gekozen doel ondersteunt geen verbindingsankers.');
    if (connectorId === targetId) throw new Error('Een verbinding kan niet naar zichzelf verwijzen.');
    const previous = connectionAt(connector, endpoint);
    const point = anchorPoint(target, anchor);
    const nextConnection=connectionForTarget(target,anchor);
    list[connectorIndex] = mutateEndpoint(connector, endpoint, { connection: nextConnection, point });
    assertEndpointPreserved(connector, list[connectorIndex], OPPOSITE_ENDPOINT[endpoint]);
    Geometry.assertConnector(list[connectorIndex]);
    return {
      annotations: list,
      changed: JSON.stringify(previous) !== JSON.stringify(nextConnection) || Number(connector[ENDPOINT_KEYS[endpoint].x]) !== point.x || Number(connector[ENDPOINT_KEYS[endpoint].y]) !== point.y,
      connection: nextConnection,
      report: { endpoint, isolated: true }
    };
  }

  function disconnectEndpoint(annotations, connectorId, endpoint) {
    if (!validEndpoint(endpoint)) throw new Error(`Onbekend verbindingseindpunt: ${endpoint}`);
    const list = (Array.isArray(annotations) ? annotations : []).map(clone);
    const connectorIndex = list.findIndex(item => item?.id === connectorId);
    const connector = list[connectorIndex];
    if (!isConnector(connector)) throw new Error('De gekozen annotatie is geen pijl of lijn.');
    const previous = connector.connections[endpoint];
    list[connectorIndex] = mutateEndpoint(connector, endpoint, { connection: null });
    assertEndpointPreserved(connector, list[connectorIndex], OPPOSITE_ENDPOINT[endpoint]);
    return { annotations: list, changed: Boolean(previous), previous };
  }

  function disconnectTargetReferences(annotations, targetId) {
    const normalized = normalizeAnnotations(annotations);
    const detached = [];
    for (const item of normalized.annotations) {
      if (isConnector(item)) {
        for (const endpoint of ENDPOINT_IDS) {
          if (item.connections[endpoint]?.targetId === targetId) {
            detached.push({ connectorId: item.id, endpoint, connection: clone(item.connections[endpoint]) });
            item.connections[endpoint] = null;
          }
        }
      } else if(isStep(item)&&item.anchorConnection?.targetId===targetId){
        detached.push({stepId:item.id,connection:clone(item.anchorConnection)});
        item.anchorConnection=null;
      }
    }
    return { annotations: normalized.annotations, detached, changed: detached.length > 0 };
  }

  function removeAnnotation(annotations, annotationId) {
    const normalized = normalizeAnnotations(annotations);
    const exists = normalized.annotations.some(item => item?.id === annotationId);
    if (!exists) return { annotations: normalized.annotations, removed: null, detached: [], changed: false };
    const removed = normalized.annotations.find(item => item.id === annotationId);
    const disconnected = disconnectTargetReferences(normalized.annotations, annotationId);
    const remaining = disconnected.annotations.filter(item => item.id !== annotationId);
    return { annotations: remaining, removed, detached: disconnected.detached, changed: true };
  }

  function translateAnnotation(item, dx, dy) {
    const moved = clone(item);
    if (Array.isArray(moved.points)) moved.points = moved.points.map(point => ({ x: point.x + dx, y: point.y + dy }));
    else if (Number.isFinite(moved.x) && Number.isFinite(moved.y) && !Number.isFinite(moved.x1)) { moved.x += dx; moved.y += dy; }
    else {
      moved.x1 += dx; moved.y1 += dy; moved.x2 += dx; moved.y2 += dy;
    }
    return moved;
  }

  function duplicateAnnotations(items, options = {}) {
    const source = Array.isArray(items) ? items : [];
    const dx = Number.isFinite(options.dx) ? options.dx : 16;
    const dy = Number.isFinite(options.dy) ? options.dy : 16;
    const idFactory = typeof options.idFactory === 'function' ? options.idFactory : (item => `${item.id || 'annotation'}-copy`);
    const idMap = new Map();
    source.forEach((item, index) => idMap.set(item.id, idFactory(item, index)));
    const duplicates = source.map(item => {
      const duplicate = translateAnnotation(item, dx, dy);
      duplicate.id = idMap.get(item.id);
       if (!isConnector(duplicate)) { delete duplicate.connections;if(isStep(duplicate))duplicate.anchorConnection=null;return duplicate; }
      duplicate.connections = normalizedConnections(duplicate);
      for (const endpoint of ENDPOINT_IDS) {
        const connection = duplicate.connections[endpoint];
        if (!connection || !idMap.has(connection.targetId)) duplicate.connections[endpoint] = null;
        else duplicate.connections[endpoint] = { ...connection, targetId: idMap.get(connection.targetId) };
      }
      return duplicate;
    });
    const normalized = normalizeAnnotations(duplicates, { strict: true });
    return { annotations: normalized.annotations, idMap, report: normalized.report };
  }

  function assertConnections(annotations) {
    const list = Array.isArray(annotations) ? annotations : [];
    const byId = new Map(list.map(item => [item?.id, item]));
    for (const item of list) {
      if (!isConnector(item)) {
        if (Object.prototype.hasOwnProperty.call(item || {}, 'connections')) throw new Error('Alleen pijlen en lijnen mogen verbindingen bevatten.');
        if(isStep(item)){
          const connection=stepConnection(item);
          if(item.anchorConnection!==null&&!connection)throw new Error('Ongeldige stapverbinding.');
          if(connection){const target=byId.get(connection.targetId),point=target&&target.id!==item.id?anchorPoint(target,connection.anchor):null;if(!point)throw new Error(`Stapdoel ontbreekt of ondersteunt anker ${connection.anchor} niet.`);if(Math.abs(Number(item.x)-point.x)>1e-9||Math.abs(Number(item.y)-point.y)>1e-9)throw new Error('Het middelpunt van de stap wijkt af van het anker.');}
        }else if(Object.prototype.hasOwnProperty.call(item||{},'anchorConnection'))throw new Error('Alleen stappen mogen een stapverbinding bevatten.');
        Geometry.assertConnector(item);
        continue;
      }
      if (!item.connections || typeof item.connections !== 'object') throw new Error('Pijlen en lijnen moeten expliciete begin- en eindverbindingen bevatten.');
      for (const endpoint of ENDPOINT_IDS) {
        if (!Object.prototype.hasOwnProperty.call(item.connections, endpoint)) throw new Error(`Verbindingseindpunt ontbreekt: ${endpoint}`);
        const connection = item.connections[endpoint];
        if (connection === null) continue;
        const normalized = normalizeConnection(connection);
        if (!normalized || JSON.stringify(normalized) !== JSON.stringify(connection)) throw new Error(`Ongeldige ${endpoint}verbinding.`);
        const target = byId.get(connection.targetId);
        const point = target && target.id !== item.id ? anchorPoint(target, connection.anchor) : null;
        if (!point) throw new Error(`Verbindingsdoel ontbreekt of ondersteunt anker ${connection.anchor} niet.`);
        const keys = ENDPOINT_KEYS[endpoint];
        if (Math.abs(Number(item[keys.x]) - point.x) > 1e-9 || Math.abs(Number(item[keys.y]) - point.y) > 1e-9) throw new Error(`Verbindingscoördinaat voor ${endpoint} wijkt af van het anker.`);
      }
      Geometry.assertConnector(item);
    }
    return true;
  }

  return {
    ANCHOR_IDS,
    ENDPOINT_IDS,
    CONNECTOR_TYPES: Object.freeze([...CONNECTOR_TYPES]),
    ANCHOR_TARGET_TYPES: Object.freeze([...ANCHOR_TARGET_TYPES]),
    ANCHOR_TARGET_GEOMETRY,
    SNAP_DISTANCE,
    ANCHOR_FEEDBACK_DISTANCE,
    STEP_SNAP_DISTANCE,
    STEP_ANCHOR_FEEDBACK_DISTANCE,
    snapProbe,
    stepSnapProbe,
    ENDPOINT_KEYS,
    OPPOSITE_ENDPOINT,
    isConnector,
    isStep,
    supportsAnchors,
    targetType,
    validEndpoint,
    validAnchor,
    anchorPoints,
    anchorPoint,
    connectionForTarget,
    isVisibleAnchorTarget,
    snapCandidate,
    endpointSnapshot,
    assertEndpointPreserved,
    mutateEndpoint,
    applyEndpointCandidate,
    stepConnection,
    applyStepCandidate,
    detachStepFromAnnotation,
    normalizedConnections,
    connectionAt,
    normalizeAnnotations,
    connectEndpoint,
    disconnectEndpoint,
    disconnectTargetReferences,
    removeAnnotation,
    detachEndpointFromAnnotation,
    detachAllFromAnnotation,
    duplicateAnnotations,
    assertConnections
  };
});
