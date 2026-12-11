import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { History } from '../three.js/editor/js/History.js';
import { WebMcpBatchCommand as MultiCmdsCommand } from '../plugin-dist/commands/WebMcpBatchCommand.js';
import { AddComponentCommand } from '../plugin-dist/commands/AddComponentCommand.js';
import { RemoveComponentCommand } from '../plugin-dist/commands/RemoveComponentCommand.js';
import { executeAtomicCommand } from '../plugin-dist/webmcp/AtomicCommands.js';
import { createWebMcpNodeCloneRequestHandlers } from '../plugin-dist/utils/WebMcpNodeCloneHandlers.js';
import { createWebMcpNodeDeletionRequestHandlers } from '../plugin-dist/utils/WebMcpNodeDeletionHandlers.js';
import { createWebMcpComponentRequestHandlers } from '../plugin-dist/utils/WebMcpComponentHandlers.js';
import { createWebMcpResourcePlacementRequestHandlers } from '../plugin-dist/utils/WebMcpResourcePlacementHandlers.js';
import { completeVerseSceneEntityPlacement } from '../plugin-dist/webmcp/VerseScenePlacementHandlers.js';
import { createVerseSceneVersion, getVerseSceneWebMcpState } from '../plugin-dist/webmcp/VerseSceneReadHandlers.js';
import { getEntityWebMcpState, markEntitySaved } from '../plugin-dist/webmcp/EntityReadHandlers.js';
import { MessageBridge } from '../plugin-dist/utils/MessageBridge.js';
import { setupBridgeHandlers } from '../plugin-dist/utils/BridgeHandlers.js';
import { resetEditorContext, captureEditorState, awaitEditorLoad, withPlacement } from '../plugin-dist/webmcp/EditorContext.js';
import { MetaLoader } from '../plugin-dist/mrpp/MetaLoader.js';
import { MetaFactory } from '../plugin-dist/mrpp/MetaFactory.js';
import { WebMcpMetaFactory } from '../plugin-dist/webmcp/WebMcpMetaFactory.js';
import { ensureMetaSignalRegistry } from '../plugin-dist/mrpp/MetaSignalRegistry.js';
import { injectMrppAddMenu } from '../plugin-dist/ui/menubar/Menubar.MrppAdd.js';
import { injectMrppEditMenu } from '../plugin-dist/ui/menubar/Menubar.MrppEdit.js';
import { SidebarMultipleObjects } from '../plugin-dist/ui/sidebar/Sidebar.MultipleObjects.js';
import { getResourceLayout } from '../plugin-dist/utils/WebpUtils.js';

function signal() { return { active: true, dispatch() {}, add() {} }; }
function editorFixture() {
  const signals = new Proxy({}, { get(target, key) { return target[key] ??= signal(); } });
  const editor = {
    scene: new THREE.Scene(), signals, data: { id: 42, saveable: true, resources: [], user: { role: 'root' } },
    strings: { getKey: key => key }, config: { getKey: () => false }, selected: null,
    objectByUuid(id) { return this.scene.getObjectByProperty('uuid', id); },
    select(object) { this.selected = object; }, deselect() { this.selected = null; },
    addObject(object, parent = this.scene, index) { parent.add(object); if (index !== undefined) { parent.children.pop(); parent.children.splice(index, 0, object); } },
    removeObject(object) { object.removeFromParent(); },
    execute(command) { this.history.execute(command); }
  };
  editor.scene.events = { inputs: [], outputs: [] };
  editor.history = new History(editor);
  editor.metaLoader = { json: null, getLoadingStatus: () => false, getMeta: async () => MetaLoader.prototype.write.call({ writeEntity: MetaLoader.prototype.writeEntity }, editor.scene) };
  return editor;
}
function node(name) { const result = new THREE.Group(); result.name = name; result.userData.type = 'polygen'; result.components = []; result.commands = []; return result; }
const rotate = id => ({ type: 'Rotate', parameters: { uuid: id, speed: { x: 0, y: 0, z: 0 } } });
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
const modelInfo = { size: { x: 2, y: 1, z: 1 }, center: { x: 0, y: 0, z: 0 }, faces: 12, anim: [] };
const picture = { id: 48096, name: '導遊立繪', type: 'picture', file: { url: 'https://example.test/picture.png' } };

test('batch removals use current identities and preserve exact undo/redo order', () => {
  const editor = editorFixture(), object = node('model');
  const [a, b, c] = ['A', 'B', 'C'].map(rotate); object.components = [a, b, c]; editor.scene.add(object);
  const command = new MultiCmdsCommand(editor, [new RemoveComponentCommand(editor, object, a), new RemoveComponentCommand(editor, object, b)]);
  executeAtomicCommand(editor, command); assert.deepEqual(object.components, [c]);
  editor.history.undo(); assert.deepEqual(object.components, [a, b, c]);
  editor.history.redo(); assert.deepEqual(object.components, [c]);
});

test('mixed add/remove failure rolls state and real history back', () => {
  const editor = editorFixture(), object = node('model'); editor.scene.add(object);
  const a = rotate('A'), b = rotate('B'); object.components = [a];
  const oldRedo = {}; editor.history.redos = [oldRedo];
  const fail = { execute() { throw new Error('injected failure'); }, undo() {} };
  assert.throws(() => executeAtomicCommand(editor, new MultiCmdsCommand(editor, [new RemoveComponentCommand(editor, object, a), new AddComponentCommand(editor, object, b), fail])), /injected/);
  assert.deepEqual(object.components, [a]); assert.deepEqual(editor.history.undos, []); assert.deepEqual(editor.history.redos, [oldRedo]);
  assert.equal(editor.signals.sceneGraphChanged.active, true);
});

test('partial child failure is undone, and failed rollback is reported explicitly', () => {
  const editor = editorFixture(); let value = 0;
  const partial = { execute() { value = 5; throw new Error('partial write'); }, undo() { value = 0; } };
  assert.throws(() => executeAtomicCommand(editor, new MultiCmdsCommand(editor, [partial])), /partial write/);
  assert.equal(value, 0); assert.equal(editor.history.undos.length, 0);
  partial.undo = () => { throw new Error('cannot undo'); };
  assert.throws(() => executeAtomicCommand(editor, new MultiCmdsCommand(editor, [partial])), /部分更改未能回滚/);
  assert.equal(value, 5); assert.equal(editor.history.undos.length, 0);
});

test('component RPC multi-remove remains one undo step', async () => {
  const editor = editorFixture(), object = node('model'); editor.scene.add(object);
  const [a, b, c] = ['A', 'B', 'C'].map(rotate); object.components = [a, b, c];
  const handlers = createWebMcpComponentRequestHandlers(editor);
  const staged = handlers['webmcp-stage-component-batch']({ changes: ['A', 'B'].map(componentId => ({ operation: 'remove', nodeId: object.uuid, componentId })) });
  assert.equal(staged.ok, true, JSON.stringify(staged));
  const result = await handlers['webmcp-complete-component-batch']({ changes: staged.changes });
  assert.equal(result.ok, true, JSON.stringify(result)); assert.deepEqual(object.components, [c]);
  assert.equal(editor.history.undos.length, 1); editor.history.undo(); assert.deepEqual(object.components, [a, b, c]);
});

test('clone remaps sibling targets, component/options IDs and nested command references', async () => {
  const editor = editorFixture(), group = node('group'), target = node('target'), owner = node('owner'), external = node('external');
  group.add(target, owner); editor.scene.add(group, external);
  owner.components = [{ type: 'Trigger', parameters: { uuid: 'trigger-id', target: target.uuid } }, { type: 'Tooltip', parameters: { uuid: 'tooltip-id', target: { uuid: target.uuid } } }];
  owner.commands = [{ type: 'test', parameters: { uuid: 'command-id', target: external.uuid, options: { 'option-id': { node: target.uuid, component: 'trigger-id' } } } }];
  const handlers = createWebMcpNodeCloneRequestHandlers(editor);
  const staged = handlers['webmcp-stage-node-clone']({ nodeId: group.uuid });
  const result = await handlers['webmcp-complete-node-clone']({ nodeId: group.uuid, expected: staged, proposedName: staged.proposedName });
  assert.equal(result.ok, true, JSON.stringify(result));
  const copied = editor.objectByUuid(result.nodeId), [copiedTarget, copiedOwner] = copied.children;
  assert.notEqual(copiedTarget.uuid, target.uuid);
  assert.equal(copiedOwner.components[0].parameters.target, copiedTarget.uuid);
  assert.equal(copiedOwner.components[1].parameters.target.uuid, copiedTarget.uuid);
  const options = copiedOwner.commands[0].parameters.options;
  assert.equal(Object.hasOwn(options, 'option-id'), false);
  assert.equal(Object.values(options)[0].component, copiedOwner.components[0].parameters.uuid);
  assert.equal(copiedOwner.commands[0].parameters.target, external.uuid);
  editor.history.undo(); assert.equal(copied.parent, null); editor.history.redo(); assert.equal(copied.parent, editor.scene);
});

test('deletion rejects a staged subtree after descendant behavior edits', async () => {
  const editor = editorFixture(), parent = node('parent'), child = node('child'); parent.add(child); editor.scene.add(parent); child.components = [rotate('A')];
  const handlers = createWebMcpNodeDeletionRequestHandlers(editor);
  const staged = handlers['webmcp-stage-node-deletion']({ nodeId: parent.uuid }); child.components[0].parameters.speed.y = 60;
  const result = await handlers['webmcp-complete-node-deletion']({ nodeId: parent.uuid, expected: staged });
  assert.equal(result.ok, false); assert.equal(parent.parent, editor.scene);
  child.components[0].parameters.speed.y = 0; child.commands.push({ parameters: { target: 'new' } });
  assert.notEqual(handlers['webmcp-stage-node-deletion']({ nodeId: parent.uuid }).subtreeVersion, staged.subtreeVersion);
});

test('live entity snapshot reflects unsaved transform and behavior with a new version', async () => {
  const editor = editorFixture(), object = node('model'); editor.scene.add(object);
  editor.metaLoader.json = JSON.stringify({ meta: await editor.metaLoader.getMeta(), events: editor.scene.events });
  const before = await getEntityWebMcpState(editor); assert.equal(before.changed, false);
  object.position.x = 7; object.components.push(rotate('A'));
  const after = await getEntityWebMcpState(editor); assert.equal(after.entityId, 42); assert.equal(after.source, 'live-editor');
  assert.equal(after.changed, true); assert.notEqual(after.entityVersion, before.entityVersion);
  assert.equal(after.meta.children.entities[0].parameters.transform.position.x, 7);
});

test('placement reserves operation before awaiting and rejects replay', async () => {
  const editor = editorFixture(), loading = deferred();
  const pending = withPlacement(editor, { operationId: 'one' }, () => loading.promise);
  await assert.rejects(withPlacement(editor, { operationId: 'one' }, async () => 2), /正在进行/);
  loading.resolve(1); assert.equal(await pending, 1);
  await assert.rejects(withPlacement(editor, { operationId: 'one' }, async () => 3), /已执行/);
});

test('INIT and DESTROY cancel pending loads without touching vendor loader', async () => {
  for (const active of [true, false]) {
    const editor = editorFixture(), check = captureEditorState(editor), loading = deferred();
    const pending = awaitEditorLoad(editor, loading.promise); resetEditorContext(editor, active);
    await assert.rejects(pending, /取消/); assert.throws(check, /会话/); loading.resolve(node('late'));
  }
});

test('resource load detects edits and never publishes resources on failure', async () => {
  globalThis.window = { resources: new Map([['old', { id: 'old' }]]) };
  const editor = editorFixture(), object = node('existing'); editor.scene.add(object);
  const loading = deferred(), oldBuild = WebMcpMetaFactory.prototype.building;
  WebMcpMetaFactory.prototype.building = () => loading.promise;
  try {
    const handlers = createWebMcpResourcePlacementRequestHandlers(editor);
    const pending = handlers['webmcp-complete-resource-placement']({ operationId: 'resource', resource: { id: 2, name: 'model', type: 'polygen', info: modelInfo, file: { url: 'https://example.test/a.glb' } } });
    object.position.x = 2; loading.resolve(node('loaded'));
    const result = await pending; assert.equal(result.ok, false); assert.equal(editor.scene.children.length, 1);
    assert.deepEqual([...window.resources.keys()], ['old']); assert.deepEqual(editor.data.resources, []); assert.equal(editor.history.undos.length, 0);
  } finally { WebMcpMetaFactory.prototype.building = oldBuild; }
});

test('successful resource insertion stays acknowledged when serialization later fails', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), oldBuild = WebMcpMetaFactory.prototype.building;
  WebMcpMetaFactory.prototype.building = async () => node('loaded');
  editor.metaLoader.getMeta = async () => { throw new Error('refresh failed'); };
  try {
    const result = await createWebMcpResourcePlacementRequestHandlers(editor)['webmcp-complete-resource-placement']({ operationId: 'readback', resource: { id: 2, name: 'model', type: 'polygen', info: JSON.stringify(modelInfo), file: { url: 'https://example.test/a.glb' } } });
    assert.equal(result.ok, true); assert.equal(result.readBackVerified, false); assert.equal(editor.scene.children.length, 1); assert.equal(window.resources.has('2'), true);
  } finally { WebMcpMetaFactory.prototype.building = oldBuild; }
});

test('an uninitialized resource is rejected before the WebMCP loader or resource registries are touched', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), original = WebMcpMetaFactory.prototype.building;
  let builds = 0;
  WebMcpMetaFactory.prototype.building = async () => { builds++; return node('loaded'); };
  const place = createWebMcpResourcePlacementRequestHandlers(editor)['webmcp-complete-resource-placement'];
  try {
    const invalid = [
      picture,
      { ...picture, info: JSON.stringify({ size: { x: 0, y: 480 } }) },

      { ...picture, info: { size: { x: 2_147_483_648, y: 480 } } },
      { ...picture, type: 'video', info: { size: { x: 640, y: 480 } } },
      { ...picture, type: 'audio', info: '{bad json' },
      { ...picture, type: 'voxel', info: { size: { x: 2, y: 1, z: 1 } } },
      { ...picture, type: 'polygen', info: { ...modelInfo, size: { x: 1, y: 1, z: 1 }, faces: 0 } }
    ];
    for (const [index, resource] of invalid.entries()) {
      const result = await place({ operationId: `invalid-${index}`, resource });
      assert.equal(result.ok, false, JSON.stringify(result));
      assert.match(result.error, /導遊立繪.*初始化/);
    }
    assert.equal(builds, 0);
    assert.equal(editor.scene.children.length, 0);
    assert.deepEqual(editor.data.resources, []);
    assert.equal(window.resources.size, 0);
  } finally { WebMcpMetaFactory.prototype.building = original; }
});

test('the picker skips uninitialized resources and adds ready resources from the same selection', async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ style: {}, addEventListener() {} }) };
  globalThis.window = { setTimeout() {} };
  const notifications = [], callbacks = [], editor = editorFixture();
  editor.type = 'meta';
  editor.showNotification = (...args) => notifications.push(args);
  editor.signals.messageReceive.add = callback => callbacks.push(callback);
  const original = MetaFactory.prototype.building;
  MetaFactory.prototype.building = async () => node('ready');
  try {
    const ready = { ...picture, id: 48097, info: { size: { x: 640, y: 480 } } };
    injectMrppAddMenu(editor, { add() {} });
    await callbacks[0]({ action: 'load-resources', data: { resources: [picture, ready] } });
    assert.equal(editor.scene.children.length, 1);
    assert.deepEqual(editor.data.resources.map(item => item.id), [ready.id]);
    assert.deepEqual([...window.resources.keys()], [String(ready.id)]);
    assert.deepEqual(notifications, [['導遊立繪 · menubar/add/resourceNotInitialized', true]]);
  } finally { MetaFactory.prototype.building = original; globalThis.document = previousDocument; }
});

test('the replacement picker keeps the selected node when the new picture is uninitialized', async () => {
  const previousDocument = globalThis.document;
  const element = () => ({ style: {}, addEventListener() {}, appendChild() {} });
  globalThis.document = { createElement: element, body: element(), addEventListener() {} };
  globalThis.window = { resources: new Map() };
  const notifications = [], callbacks = [], editor = editorFixture();
  editor.type = 'meta';
  editor.showNotification = (...args) => notifications.push(args);
  editor.signals.messageReceive.add = callback => callbacks.push(callback);
  const selected = node('original');
  editor.scene.add(selected);
  editor.select(selected);
  try {
    injectMrppEditMenu(editor, { add() {} });
    await callbacks[0]({ action: 'replace-resource', data: picture });
    assert.equal(editor.selected, selected);
    assert.equal(editor.scene.children.length, 1);
    assert.equal(editor.scene.children[0], selected);
    assert.deepEqual(editor.data.resources, []);
    assert.equal(window.resources.size, 0);
    assert.equal(editor.history.undos.length, 0);
    assert.deepEqual(notifications, [['導遊立繪 · menubar/add/resourceNotInitialized', true]]);
  } finally { globalThis.document = previousDocument; }
});

test('editor cloning and clipboard paste reject an existing uninitialized resource reference', () => {
  const previousDocument = globalThis.document;
  const element = () => ({ style: {}, addEventListener() {}, appendChild() {} });
  const keyboard = [];
  globalThis.document = { createElement: element, body: element(), addEventListener: (event, fn) => { if (event === 'keydown') keyboard.push(fn); } };
  globalThis.window = { resources: new Map() };
  const notifications = [], editor = editorFixture();
  editor.type = 'meta';
  editor.showNotification = (...args) => notifications.push(args);
  editor.getSelectedObjects = () => [editor.selected];
  editor.clearSelection = () => editor.deselect();
  editor.data.resources = [picture];
  const selected = node('existing');
  selected.userData = { type: 'Picture', resource: picture.id };
  editor.scene.add(selected);
  editor.select(selected);
  try {
    injectMrppEditMenu(editor, { add() {} });
    for (const key of ['d', 'c', 'v']) {
      for (const listener of keyboard) listener({ key, ctrlKey: true, preventDefault() {}, stopPropagation() {} });
    }
    assert.deepEqual(editor.scene.children, [selected]);
    assert.equal(editor.history.undos.length, 0);
    assert.deepEqual(notifications, Array(2).fill(['導遊立繪 · menubar/add/resourceNotInitialized', true]));
  } finally { globalThis.document = previousDocument; }
});

test('cloning a scene module checks its addon references that have no preview object', () => {
  const previousDocument = globalThis.document;
  const element = () => ({ style: {}, addEventListener() {}, appendChild() {} });
  const keyboard = [];
  globalThis.document = { createElement: element, body: element(), addEventListener: (event, fn) => { if (event === 'keydown') keyboard.push(fn); } };
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), notifications = [];
  editor.type = 'verse';
  editor.showNotification = (...args) => notifications.push(args);
  editor.getSelectedObjects = () => [editor.selected];
  const addon = { type: 'ImageTarget', parameters: { picture: picture.id } };
  editor.data.resources = [picture];
  editor.data.metas = [{ id: 11, data: { children: { addons: [addon] } } }];
  const selected = node('existing module');
  selected.type = 'Module';
  selected.userData = { meta_id: 11 };
  editor.scene.add(selected);
  editor.select(selected);
  try {
    injectMrppEditMenu(editor, { add() {} });
    for (const listener of keyboard) listener({ key: 'd', ctrlKey: true, preventDefault() {}, stopPropagation() {} });
    assert.equal(editor.scene.children.length, 1);
    assert.equal(editor.scene.children[0], selected);
    assert.deepEqual(notifications, [['導遊立繪 · menubar/add/resourceNotInitialized', true]]);
  } finally { globalThis.document = previousDocument; }
});

test('sidebar batch duplication is blocked before inserting any selected objects', () => {
  const previousDocument = globalThis.document;
  const buttons = [];
  const createElement = tag => {
    const element = { style: {}, classList: { add() {} }, addEventListener(event, fn) { this[event] = fn; }, appendChild() {}, insertBefore() {}, setAttribute() {}, querySelector: () => null };
    if (tag === 'button') buttons.push(element);
    return element;
  };
  globalThis.document = { createElement, addEventListener() {} };
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), notifications = [];
  const ordinary = node('ordinary'), invalid = node('invalid');
  invalid.userData = { type: 'Picture', resource: picture.id };
  editor.showNotification = (...args) => notifications.push(args);
  editor.getSelectedObjects = () => [ordinary, invalid];
  editor.clearSelection = () => editor.deselect();
  editor.data.resources = [picture];
  editor.scene.add(ordinary, invalid);
  try {
    SidebarMultipleObjects(editor);
    const button = buttons.find(item => item.textContent === 'sidebar/multi_objects/clone_all');
    assert.ok(button);
    button.click();
    assert.equal(editor.scene.children.length, 2);
    assert.equal(editor.history.undos.length, 0);
    assert.deepEqual(notifications, [['導遊立繪 · menubar/add/resourceNotInitialized', true]]);
    editor.data.resources = [{ ...picture, info: { size: { x: 640, y: 480 } } }];
    button.click();
    assert.equal(editor.scene.children.length, 4);
    assert.equal(editor.history.undos.length, 2);
  } finally { globalThis.document = previousDocument; }
});

test('WebMCP clone rechecks the resource when completing an earlier preview', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), object = node('existing');
  object.userData = { type: 'Picture', resource: picture.id };
  editor.scene.add(object);
  editor.data.resources = [{ ...picture, info: { size: { x: 640, y: 480 } } }];
  const handlers = createWebMcpNodeCloneRequestHandlers(editor);
  const staged = handlers['webmcp-stage-node-clone']({ nodeId: object.uuid, name: 'copy' });
  assert.equal(staged.ok, true, JSON.stringify(staged));
  editor.data.resources = [picture];
  const result = await handlers['webmcp-complete-node-clone']({ nodeId: object.uuid, expected: staged, proposedName: staged.proposedName });
  assert.equal(result.code, 'RESOURCE_NOT_INITIALIZED', JSON.stringify(result));
  assert.deepEqual(editor.scene.children, [object]);
  assert.equal(editor.history.undos.length, 0);
});

test('missing resource loading fails explicitly instead of inserting placeholder', async () => {
  const factory = new WebMcpMetaFactory(editorFixture());
  await assert.rejects(factory.getEmpty({ type: 'polygen', parameters: { name: 'missing' } }, new Map()), /占位/);
});

test('historical picture and video layout tolerates JSON null so the node can be repaired', () => {
  const resource = { ...picture, info: 'null' };
  const layout = getResourceLayout({ parameters: { resource: picture.id, width: 0.75 } }, new Map([[String(picture.id), resource]]));
  assert.deepEqual(layout, { resource, width: 0.75, height: 0.75 });
});

const transform = { position: { x: 0, y: 0, z: 0 }, rotate: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
test('scene placement rejects an entity that refers to a hidden uninitialized picture', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), verse = { children: { modules: [] } };
  editor.verseLoader = { getVerse: async () => verse, getLoadingStatus: () => false };
  const originalBuild = WebMcpMetaFactory.prototype.building, originalGizmo = WebMcpMetaFactory.prototype.addGizmo;
  WebMcpMetaFactory.prototype.building = async () => node('loaded');
  WebMcpMetaFactory.prototype.addGizmo = async () => {};
  try {
    const child = { type: 'Picture', parameters: { resource: picture.id, active: false } };
    const entity = { id: 11, events: { inputs: [], outputs: [] }, data: { children: { entities: [child] } }, resources: [picture] };
    await assert.rejects(completeVerseSceneEntityPlacement(editor, { expectedSceneVersion: createVerseSceneVersion(verse), entity, title: 'placed', transform }), /導遊立繪.*初始化/);
    assert.equal(editor.scene.children.length, 0);
    assert.equal(window.resources.size, 0);
  } finally { WebMcpMetaFactory.prototype.building = originalBuild; WebMcpMetaFactory.prototype.addGizmo = originalGizmo; }
});

test('scene placement rejects missing and uninitialized references in legacy entity fields and addons', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), verse = { children: { modules: [] } };
  editor.verseLoader = { getVerse: async () => verse, getLoadingStatus: () => false };
  const originalBuild = WebMcpMetaFactory.prototype.building, originalGizmo = WebMcpMetaFactory.prototype.addGizmo;
  WebMcpMetaFactory.prototype.building = async () => node('loaded');
  WebMcpMetaFactory.prototype.addGizmo = async () => {};
  try {
    const cases = [
      { group: 'addons', child: { type: 'ImageTarget', parameters: { picture: picture.id, active: false } }, expected: /導遊立繪.*初始化/ },
      { group: 'entities', child: { type: 'Picture', parameters: { picture: picture.id, active: false } }, expected: /導遊立繪.*初始化/ },
      { group: 'entities', child: { type: 'Sound', parameters: { sound: 48097, active: false } }, expected: /48097.*初始化/ }
    ];
    for (const [index, { group, child, expected }] of cases.entries()) {
      const entity = { id: 11, events: { inputs: [], outputs: [] }, data: { children: { entities: [], [group]: [child] } }, resources: [picture] };
      await assert.rejects(completeVerseSceneEntityPlacement(editor, { operationId: `missing-${index}`, expectedSceneVersion: createVerseSceneVersion(verse), entity, title: 'placed', transform }), expected);
    }
    assert.equal(editor.scene.children.length, 0);
    assert.equal(window.resources.size, 0);
  } finally { WebMcpMetaFactory.prototype.building = originalBuild; WebMcpMetaFactory.prototype.addGizmo = originalGizmo; }
});
test('scene placement commits normalized signals only after successful insertion', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), verse = { children: { modules: [] } };
  editor.verseLoader = { getVerse: async () => verse, getLoadingStatus: () => false };
  const oldGizmo = WebMcpMetaFactory.prototype.addGizmo; WebMcpMetaFactory.prototype.addGizmo = async () => {};
  try {
    const entity = { id: 11, events: '{"inputs":[{"uuid":"event-new"}],"outputs":[]}', data: { children: { entities: [] } }, resources: [{ id: 20 }] };
    const registry = ensureMetaSignalRegistry(editor); registry.upsert(11, { inputs: [], outputs: [] });
    const result = await completeVerseSceneEntityPlacement(editor, { operationId: 'scene', expectedSceneVersion: createVerseSceneVersion(verse), entity, title: 'placed', transform });
    assert.equal(result.ok, true); assert.equal(editor.scene.children.length, 1); assert.equal(registry.get(11).inputs[0].uuid, 'event-new'); assert.equal(window.resources.has('20'), true);
  } finally { WebMcpMetaFactory.prototype.addGizmo = oldGizmo; }
});

test('failed insertion restores history, selection and leaves signal/resource registries unchanged', async () => {
  globalThis.window = { resources: new Map() };
  const editor = editorFixture(), verse = { children: { modules: [] } };
  editor.verseLoader = { getVerse: async () => verse, getLoadingStatus: () => false };
  const registry = ensureMetaSignalRegistry(editor); registry.upsert(11, { inputs: [], outputs: [] });
  const oldGizmo = WebMcpMetaFactory.prototype.addGizmo; WebMcpMetaFactory.prototype.addGizmo = async () => {};
  editor.addObject = object => { editor.scene.add(object); throw new Error('insert failed'); };
  try {
    const entity = { id: 11, events: { inputs: [{ uuid: 'new' }], outputs: [] }, data: { children: { entities: [] } }, resources: [{ id: 20 }] };
    await assert.rejects(completeVerseSceneEntityPlacement(editor, { expectedSceneVersion: createVerseSceneVersion(verse), entity, title: 'placed', transform }), /insert failed/);
    assert.equal(editor.scene.children.length, 0); assert.equal(editor.history.undos.length, 0); assert.deepEqual(registry.get(11), { inputs: [], outputs: [] }); assert.equal(window.resources.size, 0);
  } finally { WebMcpMetaFactory.prototype.addGizmo = oldGizmo; }
});

test('scene placement rejects user edits or context replacement during awaited gizmo load', async () => {
  for (const change of ['edit', 'init']) {
    globalThis.window = { resources: new Map() };
    const editor = editorFixture(), verse = { children: { modules: [] } }, loading = deferred(), started = deferred();
    editor.verseLoader = { getVerse: async () => verse, getLoadingStatus: () => false };
    const oldGizmo = WebMcpMetaFactory.prototype.addGizmo;
    WebMcpMetaFactory.prototype.addGizmo = () => { started.resolve(); return loading.promise; };
    try {
      const entity = { id: 11, events: { inputs: [], outputs: [] }, data: { children: { entities: [] } }, resources: [{ id: 20 }] };
      const pending = completeVerseSceneEntityPlacement(editor, { expectedSceneVersion: createVerseSceneVersion(verse), entity, title: 'placed', transform });
      await started.promise;
      if (change === 'edit') editor.scene.add(node('user node')); else resetEditorContext(editor);
      loading.resolve(); await assert.rejects(pending, /改变|取消/);
      assert.equal(editor.scene.children.length, change === 'edit' ? 1 : 0); assert.equal(window.resources.size, 0); assert.equal(editor.history.undos.length, 0);
    } finally { WebMcpMetaFactory.prototype.addGizmo = oldGizmo; }
  }
});

test('entity save acknowledgement clears dirty only for the saved version', async () => {
  const editor = editorFixture(), object = node('model'); editor.scene.add(object);
  const saved = await getEntityWebMcpState(editor);
  object.position.x = 8;
  await assert.rejects(markEntitySaved(editor, { expectedEntityVersion: saved.entityVersion }), /又发生了变化/);
  assert.equal(editor.metaLoader.json, null);
  const current = await getEntityWebMcpState(editor);
  const ack = await markEntitySaved(editor, { expectedEntityVersion: current.entityVersion });
  assert.equal(ack.ok, true); assert.equal((await getEntityWebMcpState(editor)).changed, false);
});

test('bridge correlates concurrent request IDs and suppresses previous session responses', async () => {
  const editor = editorFixture(), first = deferred(), handlers = new Map(), responses = [];
  const bridge = { onMessage: (name, handler) => handlers.set(name, handler), postResponse: (payload, requestId) => responses.push({ payload, requestId }), postMessage() {}, destroy() {} };
  setupBridgeHandlers({ bridge, editor, responseActions: new Set(), mapToResponsePayload: () => ({}), getLoaderChanged: async () => false, getLoaderData: async () => ({}), loaderJsonSetter() {}, requestHandlers: {
    'webmcp-slow': () => first.promise, 'webmcp-fast': () => ({ ok: true })
  } });
  handlers.get('INIT')({ config: { hostSessionId: 'one', id: 42 } });
  handlers.get('REQUEST')({ action: 'webmcp-slow', hostSessionId: 'one' }, { id: 'slow-id' });
  handlers.get('REQUEST')({ action: 'webmcp-fast', hostSessionId: 'wrong' }, { id: 'wrong-id' });
  handlers.get('REQUEST')({ action: 'webmcp-fast', hostSessionId: 'one' }, { id: 'fast-id' });
  await Promise.resolve(); assert.deepEqual(responses.map(r => r.requestId), ['fast-id']); assert.equal(responses[0].payload.hostSessionId, 'one');
  handlers.get('INIT')({ config: { hostSessionId: 'two' } });
  first.resolve({ ok: true }); await Promise.resolve(); await Promise.resolve();
  assert.equal(responses.length, 1);
  handlers.get('REQUEST')({ action: 'webmcp-get-capabilities', hostSessionId: 'two' }, { id: 'cap-id' });
  assert.deepEqual(responses[1].payload.capabilities, ['webmcp-slow', 'webmcp-fast']);
  handlers.get('REQUEST')({ action: 'check-unsaved-changes', hostSessionId: 'two' }, { id: 'unsaved-id' });
  handlers.get('REQUEST')({ action: 'save-before-leave', hostSessionId: 'two' }, { id: 'leave-id' });
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(responses.slice(2).map(r => [r.requestId, r.payload.hostSessionId]), [['unsaved-id', 'two'], ['leave-id', 'two']]);
});

test('native message bridge pins parent origin and stops sending after destroy', () => {
  const outgoing = [], listeners = new Map(), parent = { postMessage: (data, origin) => outgoing.push({ data, origin }) };
  globalThis.window = { parent, addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
  const bridge = new MessageBridge(); let requests = 0;
  bridge.onMessage('REQUEST', () => requests++); bridge.init(); const receive = listeners.get('message');
  const documentId = outgoing[0].data.payload.documentId;
  assert.equal(typeof documentId, 'string'); assert.ok(documentId.length > 0);
  bridge.init(); assert.equal(outgoing.length, 1);
  receive({ source: parent, origin: 'https://host.test', data: { type: 'INIT', id: 'init', payload: {} } });
  receive({ source: parent, origin: 'https://other.test', data: { type: 'REQUEST', id: 'bad' } });
  receive({ source: {}, origin: 'https://host.test', data: { type: 'REQUEST', id: 'bad2' } });
  receive({ source: parent, origin: 'https://host.test', data: { type: 'REQUEST', id: 'good' } });
  assert.equal(requests, 1); bridge.postResponse({ ok: true }, 'good'); assert.equal(outgoing.at(-1).origin, 'https://host.test');
  const before = outgoing.length; bridge.destroy(); bridge.postResponse({ ok: true }, 'late'); assert.equal(outgoing.length, before); assert.equal(listeners.has('message'), false);
  const reloadedBridge = new MessageBridge(); reloadedBridge.init();
  assert.notEqual(outgoing.at(-1).data.payload.documentId, documentId); reloadedBridge.destroy();
});

test('native bridge rejects early WebMCP requests and reads live scene after INIT', async () => {
  const outgoing = [], listeners = new Map(), errors = [];
  const parent = { postMessage: (data, origin) => outgoing.push({ data, origin }) };
  globalThis.window = { parent, addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
  const editor = editorFixture(); editor.data = undefined;
  const verse = { children: { modules: [{ type: 'Module', parameters: { title: 'scene 2321' } }] } };
  let reads = 0, writes = 0, loadSession;
  editor.verseLoader = { json: null, getVerse: async () => { reads++; return verse; }, getLoadingStatus: () => false };
  editor.signals.messageReceive.dispatch = event => { if (event.action === 'load') loadSession = editor.data.webMcpHostSessionId; };
  const bridge = new MessageBridge();
  setupBridgeHandlers({ bridge, editor, responseActions: new Set(), mapToResponsePayload: () => ({}), getLoaderChanged: async () => false, getLoaderData: async () => ({}), loaderJsonSetter() {}, requestHandlers: {
    'webmcp-get-scene-state': () => getVerseSceneWebMcpState(editor),
    'webmcp-write': () => { writes++; return { ok: true }; }
  } });
  bridge.init();
  const send = (type, id, payload) => {
    const oldError = console.error; console.error = error => errors.push(error);
    try { listeners.get('message')?.({ source: parent, origin: 'https://host.test', data: { type, id, payload } }); }
    finally { console.error = oldError; }
  };
  try {
    for (const action of ['webmcp-get-capabilities', 'webmcp-get-scene-state', 'webmcp-write']) {
      send('REQUEST', action, { action, hostSessionId: 'early' });
      const response = outgoing.at(-1).data;
      assert.equal(response.type, 'RESPONSE');
      assert.equal(response.requestId, action);
      assert.equal(response.payload.hostSessionId, 'early');
      assert.equal(response.payload.code, 'NOT_INITIALIZED');
      assert.equal(response.payload.ok, false);
    }
    assert.equal(editor.data, undefined); assert.equal(reads, 0); assert.equal(writes, 0);
    // A legacy INIT still loads the editor but cannot authorize WebMCP.
    send('INIT', 'legacy', { config: { id: 2321 } });
    send('REQUEST', 'legacy-read', { action: 'webmcp-get-scene-state' });
    assert.equal(outgoing.at(-1).data.payload.code, 'NOT_INITIALIZED'); assert.equal(reads, 0);
    send('INIT', 'init', { config: { id: 2321, hostSessionId: 'current' } });
    assert.equal(loadSession, 'current');
    send('REQUEST', 'stale-write', { action: 'webmcp-write', hostSessionId: 'early' });
    send('REQUEST', 'no-session-write', { action: 'webmcp-write' });
    send('REQUEST', 'read', { action: 'webmcp-get-scene-state', hostSessionId: 'current' });
    await new Promise(resolve => setImmediate(resolve));
    const response = outgoing.at(-1);
    assert.equal(response.origin, 'https://host.test');
    assert.equal(response.data.requestId, 'read');
    assert.equal(response.data.payload.hostSessionId, 'current');
    assert.equal(response.data.payload.ok, true);
    assert.deepEqual(response.data.payload.verse, verse);
    assert.equal(reads, 1); assert.equal(writes, 0);
    send('DESTROY', 'destroy', {});
    send('REQUEST', 'late-write', { action: 'webmcp-write', hostSessionId: 'current' });
    assert.equal(writes, 0); assert.deepEqual(errors, []);
  } finally { bridge.destroy(); }
});

test('invalid INIT and lost editor data never authorize WebMCP from a previous session', async () => {
  const editor = editorFixture(), handlers = new Map(), responses = []; let calls = 0;
  const bridge = { onMessage: (name, handler) => handlers.set(name, handler), postResponse: payload => responses.push(payload), postMessage() {}, destroy() {} };
  setupBridgeHandlers({ bridge, editor, responseActions: new Set(), mapToResponsePayload: () => ({}), getLoaderChanged: async () => false, getLoaderData: async () => ({}), loaderJsonSetter() {}, requestHandlers: {
    'webmcp-write': () => { calls++; return { ok: true }; }
  } });
  for (const invalid of [undefined, {}, { config: [] }, { config: {} }, { config: { hostSessionId: '' } }, { config: { hostSessionId: ' ' } }, { config: { hostSessionId: 42 } }]) {
    handlers.get('INIT')({ config: { hostSessionId: 'valid' } });
    handlers.get('INIT')(invalid);
    handlers.get('REQUEST')({ action: 'webmcp-write', hostSessionId: 'valid' }, { id: 'blocked' });
    assert.equal(responses.at(-1).code, 'NOT_INITIALIZED');
  }
  handlers.get('INIT')({ config: { hostSessionId: 'valid' } });
  editor.data = undefined;
  handlers.get('REQUEST')({ action: 'webmcp-write', hostSessionId: 'valid' }, { id: 'lost-data' });
  assert.equal(responses.at(-1).code, 'NOT_INITIALIZED'); assert.equal(calls, 0);
  handlers.get('INIT')({ config: { hostSessionId: 'new' } });
  handlers.get('REQUEST')({ action: 'webmcp-write', hostSessionId: 'new' }, { id: 'recovered' });
  await Promise.resolve(); assert.equal(responses.at(-1).ok, true); assert.equal(calls, 1);
});
