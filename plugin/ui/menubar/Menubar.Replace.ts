import * as THREE from 'three';

import { UIPanel, UIRow, UIHorizontalRule } from '../../../three.js/editor/js/libs/ui.js';

import { AddObjectCommand } from '../../../three.js/editor/js/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from '../../../three.js/editor/js/commands/RemoveObjectCommand.js';
import { MetaFactory } from '../../mrpp/MetaFactory.js';
import { Builder } from '../../mrpp/Builder.js';
import { preparePickedResource } from '../../mrpp/ResourceInitialization.js';


function MenubarReplace( editor: any ): InstanceType<typeof UIPanel> {

	const factory = new MetaFactory(editor);
	const builder = new Builder();
	const strings = editor.strings;

	// 将resources暴露到window全局对象，与Add.js中的共享
	const resources = window.resources || new Map();
	if (!window.resources) {
		window.resources = resources;
	}

	const container = new UIPanel();

	container.setClass( 'menu' );

	const title = new UIPanel();
	title.setClass( 'title' );
	title.setTextContent( strings.getKey( 'menubar/replace' ) );
	container.add( title );

	// 初始隐藏替换菜单
	container.dom.style.display = 'none';

	if ( editor.type.toLowerCase() == 'meta' ) {

		// 记录当前选中对象的类型
		let selectedObjectType = '';

		// 监听选择事件，检查当前选中的对象类型
		editor.signals.objectSelected.add( function ( object: any ) {
			selectedObjectType = '';

			if (!object) {
				container.dom.style.display = 'none';
				return;
			}

			// 检查是否为Polygen类型
			const isPolygen = object && (
				( object.userData && object.userData.type && object.userData.type.toLowerCase && object.userData.type.toLowerCase() === 'polygen' ) ||
				( object.name && object.name.toLowerCase().includes( '[polygen]' ) )
			);

			// 检查是否为Voxel类型
			const isVoxel = object && (
				( object.userData && object.userData.type && object.userData.type.toLowerCase && object.userData.type.toLowerCase() === 'voxel' ) ||
				( object.name && object.name.toLowerCase().includes( '[voxel]' ) )
			);

			// 检查是否为Picture类型
			const isPicture = object && (
				( object.userData && object.userData.type && object.userData.type.toLowerCase && object.userData.type.toLowerCase() === 'picture' ) ||
				( object.name && object.name.toLowerCase().includes( '[picture]' ) )
			);

			// 检查是否为Sound类型
			const isSound = object && (
				( object.userData && object.userData.type && object.userData.type.toLowerCase && object.userData.type.toLowerCase() === 'sound' ) ||
				( object.name && object.name.toLowerCase().includes( '[sound]' ) )
			);

			// 检查是否为Video类型
			const isVideo = object && (
				( object.userData && object.userData.type && object.userData.type.toLowerCase && object.userData.type.toLowerCase() === 'video' ) ||
				( object.name && object.name.toLowerCase().includes( '[video]' ) )
			);

			// 设置当前选中对象类型
			if (isPolygen) {
				selectedObjectType = 'polygen';
				container.dom.style.display = '';
			} else if (isVoxel) {
				selectedObjectType = 'voxel';
				container.dom.style.display = '';
			} else if (isPicture) {
				selectedObjectType = 'picture';
				container.dom.style.display = '';
			}  else if (isSound) {
				selectedObjectType = 'audio';
				container.dom.style.display = '';
			} else if (isVideo) {
				selectedObjectType = 'video';
				container.dom.style.display = '';
			} else {
				container.dom.style.display = 'none';
			}
		} );

		// 当取消选择时隐藏菜单
		editor.signals.objectFocused.add( function ( object: any ) {
			if ( !object ) {
				container.dom.style.display = 'none';
				selectedObjectType = '';
			}
		} );

		editor.signals.messageReceive.add( async function ( params: any ) {

			if ( params.action === 'replace-resource' ) {

				const data = preparePickedResource( editor, params.data );
				if ( ! data ) return;

				// 将资源同时保存到本地和全局资源集合
				resources.set( data.id.toString(), data );

				// 添加到editor.resources
				if (!editor.data.resources) editor.data.resources = [];

				// 更新或添加资源
				const existingIndex = editor.data.resources.findIndex((resource: any) =>
					resource && resource.id == data.id
				);

				if (existingIndex >= 0) {
					editor.data.resources[existingIndex] = data;
				} else {
					editor.data.resources.push(data);
				}

				// 创建对象
				const raw = builder.resource( data );
				if ( raw ) {
					const node = await factory.building( raw, resources );
					if ( node ) {
						const selected = editor.selected;
						if (selected) {
							//console.log('替换前的旧对象:', selected);
							//console.log('替换用的新对象:', node);

							// 保存旧对象的所有属性
							const position = selected.position.clone();
							const rotation = selected.rotation.clone();
							const scale = selected.scale.clone();
							const parent = selected.parent;
							const index = parent ? parent.children.indexOf( selected ) : undefined;
							const uuid = selected.uuid;
							const name = selected.name;
							const visible = selected.visible;

							// 根据 selectedObjectType 有条件地保存专用属性，避免误用
                            let sortingOrder = undefined;
							let loop = undefined;

							 // selectedObjectType 在外层作用域已维护（'picture','audio','video' 等）
                            const selType = selectedObjectType || (selected.userData && selected.userData.type ? selected.userData.type.toLowerCase() : '');

                            if ( selType === 'picture' ) {
                                sortingOrder = selected.userData && typeof selected.userData.sortingOrder !== 'undefined' ? selected.userData.sortingOrder : undefined;
                            }

                            if ( selType === 'audio' || selType === 'video' ) {
                                loop = selected.userData && typeof selected.userData.loop !== 'undefined' ? selected.userData.loop : undefined;
							}

							const components = selected.components ? [...selected.components] : [];
							const commands = selected.commands ? [...selected.commands] : [];

							// 保存需要保留的子节点（跳过userData.hidden=true的子节点）
							const childrenToKeep: any[] = [];
							selected.children.forEach((child: any) => {
								if (!child.userData || child.userData.hidden !== true) {
									childrenToKeep.push(child);
								}
							});

							// 删除旧对象
							editor.execute( new RemoveObjectCommand( editor, selected ) );

							// 应用旧对象的基本属性到新对象
							(node as any).position.copy( position );
							(node as any).rotation.copy( rotation );
							(node as any).scale.copy( scale );
							(node as any).uuid = uuid;
							node.name = name;
							node.visible = visible;

							 // 恢复 picture/sound/video 专用属性到新对象的 userData（如果有）
                            if ( ! node.userData ) node.userData = {};
                            if ( typeof sortingOrder !== 'undefined' ) (node.userData as any).sortingOrder = sortingOrder;
							if (typeof loop !== 'undefined') (node.userData as any).loop = loop;

							(node as any).components = components;
							(node as any).commands = commands;

							// 将需要保留的子节点添加到新对象
							childrenToKeep.forEach(child => {
								node.add(child);
							});

							const cmd = new AddObjectCommand( editor, node );

							cmd.execute = function() {
								editor.addObject(node, parent, index);
								editor.select(node);
							};
							// 执行修改后的命令
							editor.execute( cmd );

							editor.showNotification(strings.getKey( 'menubar/replace/success' ), false);
						}
					}
				}
			}
		} );

		// 点击替换菜单标题直接触发替换操作
		title.onClick( function () {
			const selected = editor.selected;
			if ( selected && selectedObjectType ) {
				editor.signals.messageSend.dispatch( {
					action: 'replace-resource',
					data: {
						type: selectedObjectType,
						target: selected.uuid
					}
				} );
			}
		} );
	}

	return container;
}

export { MenubarReplace };
