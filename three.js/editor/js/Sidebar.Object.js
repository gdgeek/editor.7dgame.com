import { buildMediaUvPanel } from '../../../plugin-dist/mrpp/MediaUv.js';
import * as THREE from 'three';
import { resolveSceneAssetUrl } from '../../../plugin-dist/utils/SceneAssetUrl.js';

import { UIPanel, UIDiv, UIRow, UIInput, UIButton, UIColor, UICheckbox, UIText, UINumber, UISelect } from './libs/ui.js';
import { UIBoolean } from './libs/ui.three.js';

import { SetValueCommand } from './commands/SetValueCommand.js';
import { SetPositionCommand } from './commands/SetPositionCommand.js';
import { SetRotationCommand } from './commands/SetRotationCommand.js';
import { SetScaleCommand } from './commands/SetScaleCommand.js';
import { SetColorCommand } from './commands/SetColorCommand.js';
import { SetShadowValueCommand } from './commands/SetShadowValueCommand.js';
import { SidebarSubtitle } from './Sidebar.Subtitle.js';

function getLocalizedObjectType( object, editor ) {

	const strings = editor.strings;
	const rawType = ( object.userData && object.userData.type ) || object.type || '';
	const normalizedType = String( rawType ).toLowerCase();
	const normalizedName = String( object && object.name ? object.name : '' ).trim();
	const isPointLikeName = /^Point(?:\s*\(\d+\))?$/i.test( normalizedName );
	const isSceneEntity = !! ( editor.type && editor.type.toLowerCase() === 'verse' && object && object.userData && object.userData.meta_id != null );

	if ( isPointLikeName && ! isSceneEntity ) {

		const localizedPointType = strings.getKey( 'sidebar/object/type_value/point' );
		if ( localizedPointType !== '???' ) return localizedPointType;

	}

	if ( editor.type && editor.type.toLowerCase() === 'verse' && normalizedType === 'module' ) {

		return strings.getKey( 'sidebar/object/type_value/entity' );

	}

	const typeKeyMap = {
		scene: 'sidebar/object/type_value/scene',
		group: 'sidebar/object/type_value/group',
		object3d: 'sidebar/object/type_value/object3d',
		mesh: 'sidebar/object/type_value/mesh',
		line: 'sidebar/object/type_value/line',
		linesegments: 'sidebar/object/type_value/linesegments',
		points: 'sidebar/object/type_value/points',
		sprite: 'sidebar/object/type_value/sprite',
		camera: 'sidebar/object/type_value/camera',
		perspectivecamera: 'sidebar/object/type_value/perspectivecamera',
		orthographiccamera: 'sidebar/object/type_value/orthographiccamera',
		light: 'sidebar/object/type_value/light',
		ambientlight: 'sidebar/object/type_value/ambientlight',
		directionallight: 'sidebar/object/type_value/directionallight',
		hemispherelight: 'sidebar/object/type_value/hemispherelight',
		pointlight: 'sidebar/object/type_value/pointlight',
		spotlight: 'sidebar/object/type_value/spotlight',
		module: 'sidebar/object/type_value/module',
		entity: 'sidebar/object/type_value/entity',
		point: 'sidebar/object/type_value/point',
		text: 'sidebar/object/type_value/text',
		polygen: 'sidebar/object/type_value/polygen',
		picture: 'sidebar/object/type_value/picture',
		video: 'sidebar/object/type_value/video',
		audio: 'sidebar/object/type_value/audio',
		sound: 'sidebar/object/type_value/audio',
		prototype: 'sidebar/object/type_value/prototype',
		voxel: 'sidebar/object/type_value/voxel',
		phototype: 'sidebar/object/type_value/prototype',
		prefab: 'sidebar/object/type_value/prefab'
	};

	const translationKey = typeKeyMap[ normalizedType ];
	if ( translationKey ) {

		const localizedType = strings.getKey( translationKey );
		if ( localizedType !== '???' ) return localizedType;

	}

	return rawType;

}

function sanitizeObjectName( name ) {

	return String( name || '' ).replace( /\s*\[(polygen|picture|video|sound|audio|text|point|prototype|entity|module)\]\s*$/i, '' );

}

function isSoundType( object ) {

	const type = String( object.userData?.type || '' ).toLowerCase();
	return type === 'sound' || type === 'audio';

}

function isMediaType( object ) {

	if ( object.userData && object.userData.type ) {

		const type = String( object.userData.type ).toLowerCase();
		if ( type === 'video' || type === 'sound' || type === 'audio' ) return true;

	}

	if ( object.name ) {

		const name = String( object.name ).toLowerCase();
		if (
			name.includes( '[video]' ) ||
			name.includes( '[sound]' ) ||
			name.endsWith( '.mp4' ) ||
			name.endsWith( '.mp3' ) ||
			name.endsWith( '.wav' ) ||
			name.endsWith( '.ogg' )
		) return true;

	}

	return false;

}

function getMediaObjectType( object ) {

	if ( ! object ) return null;

	if ( object.userData && object.userData.type ) {

		const type = String( object.userData.type ).toLowerCase();
		if ( type === 'video' ) return 'video';
		if ( type === 'sound' || type === 'audio' ) return 'audio';
		if ( type === 'particle' ) {

			if ( object.userData.isVideo ) return 'video';
			if ( object.userData.isAudio ) return 'audio';

		}

	}

	if ( object.name ) {

		const name = String( object.name ).toLowerCase();
		if ( name.includes( '[video]' ) || name.endsWith( '.mp4' ) || name.endsWith( '.mov' ) || name.endsWith( '.webm' ) ) return 'video';
		if ( name.includes( '[sound]' ) || name.includes( '[audio]' ) || name.endsWith( '.mp3' ) || name.endsWith( '.wav' ) || name.endsWith( '.ogg' ) ) return 'audio';

	}

	return null;

}

function getMediaObjectResource( object, editor ) {

	const resourceId = object?.userData?.resource ?? object?.userData?.resourceId;
	const resources = editor?.data?.resources;
	if ( resourceId == null || ! Array.isArray( resources ) ) return undefined;

	return resources.find( item => item && String( item.id ) === String( resourceId ) );

}

function getMediaObjectUrl( object, editor = null ) {

	if ( ! object || ! object.userData ) return '';

	const { src, audioUrl, videoUrl } = object.userData;
	if ( src || audioUrl || videoUrl ) return src || audioUrl || videoUrl;

	const resource = getMediaObjectResource( object, editor );
	const mediaType = getMediaObjectType( object );
	if ( mediaType === 'video' || mediaType === 'audio' ) {

		return resource?.file?.url || resource?.image?.url || '';

	}

	return '';

}

function isPictureType( object ) {

	if ( ! object ) return false;

	if ( object.userData && object.userData.type ) {

		const type = String( object.userData.type ).toLowerCase();
		if ( type === 'picture' ) return true;

	}

	if ( object.name ) {

		const name = String( object.name ).toLowerCase();
		if (
			name.includes( '[picture]' ) ||
			name.includes( '[photo]' ) ||
			name.endsWith( '.png' ) ||
			name.endsWith( '.jpg' ) ||
			name.endsWith( '.jpeg' ) ||
			name.endsWith( '.webp' )
		) return true;

	}

	return false;

}

function isPrototypeType( object ) {

	if ( ! object ) return false;

	const rawType = ( object.userData && object.userData.type ) || object.type || '';
	const type = String( rawType ).toLowerCase();
	return type === 'prototype' || type === 'phototype';

}

function getPrototypeDataValue( object ) {

	if ( ! object || ! object.userData ) return '';

	const data = object.userData.data;
	if ( data == null ) return '';

	if ( typeof data === 'object' ) {

		if ( data.type != null ) return String( data.type );

		try {

			return JSON.stringify( data );

		} catch ( error ) {

			return '';

		}

	}

	if ( typeof data === 'string' ) {

		try {

			const parsed = JSON.parse( data );
			if ( parsed && typeof parsed === 'object' && parsed.type != null ) return String( parsed.type );

		} catch ( error ) {

			// Plain string data is still editable as-is.

		}

	}

	return String( data );

}

function setPrototypeDataValue( editor, object, value ) {

	if ( ! object ) return;

	const userData = JSON.parse( JSON.stringify( object.userData || {} ) );
	const currentData = userData.data;

	if ( currentData && typeof currentData === 'object' && ! Array.isArray( currentData ) ) {

		currentData.type = value;

	} else if ( typeof currentData === 'string' ) {

		try {

			const parsed = JSON.parse( currentData );
			if ( parsed && typeof parsed === 'object' && ! Array.isArray( parsed ) ) {

				parsed.type = value;
				userData.data = parsed;

			} else {

				userData.data = { type: value };

			}

		} catch ( error ) {

			userData.data = { type: value };

		}

	} else {

		userData.data = { type: value };

	}

	editor.execute( new SetValueCommand( editor, object, 'userData', userData ) );

}

function getSceneEntitySignalGroups( object, editor ) {

	const emptySignals = { inputs: [], outputs: [] };
	if ( ! object || ! object.userData || object.userData.meta_id == null ) return emptySignals;

	const metaId = String( object.userData.meta_id );
	const metaSignalRegistry = editor.data && editor.data.metaSignalRegistry;
	if ( metaSignalRegistry && typeof metaSignalRegistry.get === 'function' ) {

		const registeredSignals = metaSignalRegistry.get( metaId );
		if ( registeredSignals ) return registeredSignals;

	}

	// Compatibility fallback for scenes loaded by older editor builds.
	const directMetaEvents = object.metaEvents || object.userData.meta_events;
	if ( directMetaEvents ) return directMetaEvents;

	const metaEventsById = editor.data && editor.data.metaEventsById;

	if ( metaEventsById ) {

		if ( typeof metaEventsById.get === 'function' ) {

			return metaEventsById.get( metaId ) || emptySignals;

		}

		return metaEventsById[ metaId ] || emptySignals;

	}

	return emptySignals;

}

function getSignalLabelList( list ) {

	if ( ! Array.isArray( list ) || list.length === 0 ) return [];

	return list.map( function ( item, index ) {

		if ( typeof item === 'string' ) return item;
		return String( item.title ?? item.name ?? item.label ?? item.uuid ?? ( index + 1 ) );

	} );

}

function getSignalPlaceholderLabel( strings, mode ) {

	const baseKey = mode === 'input' ? 'sidebar/entities/signals_input' : 'sidebar/entities/signals_output';
	const baseLabel = strings.getKey( baseKey );

	if ( baseLabel === '输入信号' ) return '查看输入信号';
	if ( baseLabel === '输出信号' ) return '查看输出信号';
	if ( baseLabel === '輸入信號' ) return '查看輸入信號';
	if ( baseLabel === '輸出信號' ) return '查看輸出信號';
	if ( baseLabel === 'Input Signals' ) return 'View Input Signals';
	if ( baseLabel === 'Output Signals' ) return 'View Output Signals';

	return mode === 'input' ? '查看输入信号' : '查看输出信号';

}

function styleIconButton( button ) {

	button.dom.style.display = 'inline-flex';
	button.dom.style.alignItems = 'center';
	button.dom.style.justifyContent = 'center';
	button.dom.style.padding = '0';

}

function styleActionIcon( icon ) {

	icon.style.width = '15px';
	icon.style.height = '15px';
	icon.style.display = 'block';
	icon.style.margin = '0 auto';

}

function styleTextActionButton( button, width ) {

	button.dom.style.display = 'inline-flex';
	button.dom.style.alignItems = 'center';
	button.dom.style.justifyContent = 'flex-start';
	button.dom.style.boxSizing = 'border-box';
	button.dom.style.height = '24px';
	button.dom.style.padding = '0 8px';
	button.dom.style.borderRadius = '4px';
	button.dom.style.backgroundColor = '#ddd';
	button.dom.style.color = '#666';
	button.dom.style.fontSize = '12px';
	button.dom.style.textTransform = 'none';
	button.dom.style.whiteSpace = 'nowrap';

	if ( width ) {

		button.dom.style.width = width;

	}

}

function createTextActionButtonControl( label, width, onClick ) {

	const wrapper = new UIDiv();
	wrapper.dom.style.display = 'inline-flex';
	wrapper.dom.style.alignItems = 'center';

	const button = document.createElement( 'div' );
	button.className = 'Button';
	button.textContent = label;
	button.style.display = 'inline-flex';
	button.style.alignItems = 'center';
	button.style.justifyContent = 'flex-start';
	button.style.boxSizing = 'border-box';
	button.style.height = '24px';
	button.style.padding = '0 8px';
	button.style.borderRadius = '4px';
	button.style.backgroundColor = '#ddd';
	button.style.color = '#666';
	button.style.fontSize = '12px';
	button.style.textTransform = 'none';
	button.style.whiteSpace = 'nowrap';
	button.style.cursor = 'pointer';
	button.style.userSelect = 'none';
	button.style.lineHeight = '24px';
	button.style.flex = '0 0 auto';
	button.style.minWidth = width || '60px';
	button.style.border = '1px solid #d8d8d8';
	if ( width ) {

		button.style.width = width;

	}

	button.addEventListener( 'click', onClick );
	wrapper.dom.appendChild( button );

	return {
		wrapper,
		button,
		setLabel( value ) {

			button.textContent = value;

		}
	};

}

function resetObjectPanelScroll( container ) {

	const scrollTargets = [
		container.dom,
		container.dom.parentElement,
		container.dom.closest( '#objectTab' ),
		container.dom.closest( '.Panels' )
	].filter( Boolean );

	requestAnimationFrame( function () {

		for ( let i = 0; i < scrollTargets.length; i ++ ) {

			scrollTargets[ i ].scrollTop = 0;

		}

	} );

}

function cleanupLegacyTransformArtifacts( container ) {

	const artifactSelectors = [ '.transform-area-overlay' ];

	for ( let i = 0; i < artifactSelectors.length; i ++ ) {

		const nodes = container.dom.querySelectorAll( artifactSelectors[ i ] );
		nodes.forEach( function ( node ) {

			node.remove();

		} );

	}

	Array.from( container.dom.children ).forEach( function ( child ) {

		const element = /** @type {HTMLElement} */ ( child );
		if (
			element.classList.contains( 'Panel' ) &&
			element.childElementCount === 0 &&
			element.textContent.trim() === '' &&
			element.style.height === '14px'
		) {

			element.remove();

		}

	} );

}

function SidebarObject( editor ) {

	const strings = editor.strings;
	const signals = editor.signals;
	const TRANSFORM_EPSILON = 1e-9;

	const container = new UIPanel();
	container.setBorderTop( '0' );
	container.setPaddingTop( '20px' );
	container.setDisplay( 'none' );
	container.dom.style.position = 'relative';

	const clipboard = { position: null, rotation: null, scale: null };
	const singlePropertyClipboard = { position: null, rotation: null, scale: null };
	const eventListeners = [];
	let signalPopup = null;
	let signalPopupMode = '';
	let signalPopupOutsideHandler = null;
	let signalPopupResizeHandler = null;
	let currentInputSignalLabels = [];
	let currentOutputSignalLabels = [];
	const mediaPreviewPlayers = new Map();
	let activeMediaPreviewObject = null;
	let mediaPreviewRenderFrame = null;
	const animationPreviewStates = new Map();
	const animationPreviewClipCache = new Map();
	let activeAnimationPreviewObject = null;
	let animationPreviewFrame = null;
	let animationPreviewSelectSignature = '';

	function removeAllEventListeners() {

		for ( let i = 0; i < eventListeners.length; i ++ ) {

			const listener = eventListeners[ i ];
			listener.element.removeEventListener( listener.type, listener.callback );

		}

		eventListeners.length = 0;

	}

	function addEventListenerWithRef( element, type, callback ) {

		element.addEventListener( type, callback );
		eventListeners.push( { element, type, callback } );

	}

	function hideSignalPopup() {

		if ( signalPopup && signalPopup.parentNode ) {

			signalPopup.parentNode.removeChild( signalPopup );

		}

		signalPopup = null;
		signalPopupMode = '';

		if ( signalPopupOutsideHandler ) {

			document.removeEventListener( 'mousedown', signalPopupOutsideHandler, true );
			signalPopupOutsideHandler = null;

		}

		if ( signalPopupResizeHandler ) {

			window.removeEventListener( 'resize', signalPopupResizeHandler );
			window.removeEventListener( 'scroll', signalPopupResizeHandler, true );
			signalPopupResizeHandler = null;

		}

	}

	function showSignalPopup( anchor, title, labels, mode ) {

		if ( signalPopup && signalPopupMode === mode ) {

			hideSignalPopup();
			return;

		}

		hideSignalPopup();

		const popup = document.createElement( 'div' );
		popup.style.position = 'fixed';
		popup.style.zIndex = '1000';
		popup.style.minWidth = Math.max( anchor.getBoundingClientRect().width, 160 ) + 'px';
		popup.style.maxWidth = '220px';
		popup.style.background = '#ffffff';
		popup.style.borderRadius = '10px';
		popup.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.16)';
		popup.style.padding = '8px 0';
		popup.style.boxSizing = 'border-box';

		const header = document.createElement( 'div' );
		header.textContent = title;
		header.style.padding = '2px 12px 8px';
		header.style.fontSize = '12px';
		header.style.color = '#777';
		header.style.fontWeight = 'bold';
		popup.appendChild( header );

		const values = Array.isArray( labels ) ? labels : [];
		if ( values.length === 0 ) {

			const empty = document.createElement( 'div' );
			empty.textContent = '-';
			empty.style.padding = '6px 12px';
			empty.style.fontSize = '12px';
			empty.style.color = '#999';
			popup.appendChild( empty );

		} else {

			for ( let i = 0; i < values.length; i ++ ) {

				const item = document.createElement( 'div' );
				item.textContent = values[ i ];
				item.style.padding = '6px 12px';
				item.style.fontSize = '12px';
				item.style.color = '#333';
				item.style.whiteSpace = 'nowrap';
				popup.appendChild( item );

			}

		}

		document.body.appendChild( popup );

		const positionPopup = function () {

			const rect = anchor.getBoundingClientRect();
			const popupRect = popup.getBoundingClientRect();
			let left = rect.left;
			let top = rect.bottom + 6;

			if ( left + popupRect.width > window.innerWidth - 8 ) {

				left = window.innerWidth - popupRect.width - 8;

			}

			if ( top + popupRect.height > window.innerHeight - 8 ) {

				top = rect.top - popupRect.height - 6;

			}

			popup.style.left = Math.max( 8, left ) + 'px';
			popup.style.top = Math.max( 8, top ) + 'px';

		};

		positionPopup();

		signalPopup = popup;
		signalPopupMode = mode;

		signalPopupOutsideHandler = function ( event ) {

			if ( ! popup.contains( event.target ) && ! anchor.contains( event.target ) ) {

				hideSignalPopup();

			}

		};

		signalPopupResizeHandler = function () {

			hideSignalPopup();

		};

		document.addEventListener( 'mousedown', signalPopupOutsideHandler, true );
		window.addEventListener( 'resize', signalPopupResizeHandler );
		window.addEventListener( 'scroll', signalPopupResizeHandler, true );

	}

	function formatMediaTime( seconds ) {

		if ( ! Number.isFinite( seconds ) || seconds < 0 ) return '00:00';

		const totalSeconds = Math.floor( seconds );
		const minutes = Math.floor( totalSeconds / 60 );
		const remainder = totalSeconds % 60;

		return String( minutes ).padStart( 2, '0' ) + ':' + String( remainder ).padStart( 2, '0' );

	}

	function getMediaPreviewPlayer( object ) {

		if ( ! object ) return null;

		const mediaType = getMediaObjectType( object );
		const mediaUrl = resolveSceneAssetUrl( getMediaObjectUrl( object, editor ) );
		if ( ! mediaType || ! mediaUrl ) return null;

		let player = mediaPreviewPlayers.get( object.uuid );

		if ( player && player.url === mediaUrl && player.type === mediaType ) {

			return player;

		}

		if ( player ) {

			try {

				player.element.pause();

			} catch ( _error ) {}

			player.element.remove();
			mediaPreviewPlayers.delete( object.uuid );

		}

		const mediaElement = document.createElement( mediaType === 'video' ? 'video' : 'audio' );
		mediaElement.crossOrigin = 'anonymous';
		mediaElement.preload = 'auto';
		mediaElement.loop = !! ( object.userData && object.userData.loop );
		mediaElement.style.display = 'none';
		mediaElement.src = mediaUrl;
		document.body.appendChild( mediaElement );

		player = {
			type: mediaType,
			url: mediaUrl,
			element: mediaElement,
			texture: mediaType === 'video' ? new THREE.VideoTexture( mediaElement ) : null,
			originalMaps: [],
			textureApplied: false
		};

		if ( player.texture ) {

			player.texture.minFilter = THREE.LinearFilter;
			player.texture.magFilter = THREE.LinearFilter;
			player.texture.generateMipmaps = false;
			player.texture.needsUpdate = true;

		}

		const syncPreviewUI = function () {

			if ( activeMediaPreviewObject === object && editor.selected === object ) {

				updateMediaPreviewUI( object );

			}

		};

		mediaElement.addEventListener( 'timeupdate', syncPreviewUI );
		mediaElement.addEventListener( 'loadedmetadata', syncPreviewUI );
		mediaElement.addEventListener( 'play', syncPreviewUI );
		mediaElement.addEventListener( 'pause', syncPreviewUI );
		mediaElement.addEventListener( 'ended', function () {

			if ( mediaType === 'video' ) {

				stopMediaPreviewRenderLoop();
				restoreVideoPreviewTexture( object, player );

			}

			if ( activeMediaPreviewObject === object ) activeMediaPreviewObject = null;
			syncPreviewUI();

		} );

		mediaPreviewPlayers.set( object.uuid, player );
		return player;

	}

	function stopMediaPreviewRenderLoop() {

		if ( mediaPreviewRenderFrame !== null ) {

			cancelAnimationFrame( mediaPreviewRenderFrame );
			mediaPreviewRenderFrame = null;

		}

	}

	function startMediaPreviewRenderLoop() {

		stopMediaPreviewRenderLoop();

		const tick = function () {

			const object = activeMediaPreviewObject;
			if ( ! object ) {

				mediaPreviewRenderFrame = null;
				return;

			}

			const player = mediaPreviewPlayers.get( object.uuid );
			if ( ! player || player.type !== 'video' || player.element.paused || player.element.ended ) {

				mediaPreviewRenderFrame = null;
				return;

			}

			if ( player.texture ) player.texture.needsUpdate = true;
			editor.signals.viewportRedrawRequested.dispatch();
			mediaPreviewRenderFrame = requestAnimationFrame( tick );

		};

		mediaPreviewRenderFrame = requestAnimationFrame( tick );

	}

	function applyVideoPreviewTexture( object, player ) {

		if ( ! player || player.type !== 'video' || player.textureApplied ) return;

		player.originalMaps = [];
		object.traverse( function ( child ) {

			if ( ! child.material ) return;

			const materials = Array.isArray( child.material ) ? child.material : [ child.material ];
			for ( let i = 0; i < materials.length; i ++ ) {

				const material = materials[ i ];
				if ( ! material || ! ( 'map' in material ) ) continue;

				player.originalMaps.push( { material, map: material.map || null } );
				material.map = player.texture;
				material.needsUpdate = true;

			}

		} );

		player.textureApplied = true;

	}

	function restoreVideoPreviewTexture( object, player ) {

		if ( ! player || player.type !== 'video' || ! player.textureApplied ) return;

		for ( let i = 0; i < player.originalMaps.length; i ++ ) {

			const entry = player.originalMaps[ i ];
			entry.material.map = entry.map;
			entry.material.needsUpdate = true;

		}

		player.originalMaps = [];
		player.textureApplied = false;
		editor.signals.sceneGraphChanged.dispatch();

	}

	function stopMediaPreview( object ) {

		if ( ! object ) return;

		const player = mediaPreviewPlayers.get( object.uuid );
		if ( ! player ) return;

		try {

			player.element.pause();
			player.element.currentTime = 0;

		} catch ( _error ) {}

		if ( player.type === 'video' ) {

			restoreVideoPreviewTexture( object, player );

		}

		if ( activeMediaPreviewObject === object ) activeMediaPreviewObject = null;
		stopMediaPreviewRenderLoop();
		editor.signals.sceneGraphChanged.dispatch();
		updateMediaPreviewUI( object );

	}

	function pauseMediaPreview( object ) {

		if ( ! object ) return;

		const player = getMediaPreviewPlayer( object );
		if ( ! player ) return;

		try {

			player.element.pause();

		} catch ( _error ) {}

		stopMediaPreviewRenderLoop();
		editor.signals.sceneGraphChanged.dispatch();
		updateMediaPreviewUI( object );

	}

	function playMediaPreview( object ) {

		if ( ! object ) return;

		if ( activeMediaPreviewObject && activeMediaPreviewObject !== object ) {

			stopMediaPreview( activeMediaPreviewObject );

		}

		const player = getMediaPreviewPlayer( object );
		if ( ! player ) return;

		player.element.loop = !! ( object.userData && object.userData.loop );

		if ( player.type === 'video' ) {

			applyVideoPreviewTexture( object, player );

		}

		activeMediaPreviewObject = object;

		player.element.play().then( function () {

			if ( player.type === 'video' ) startMediaPreviewRenderLoop();
			updateMediaPreviewUI( object );
			editor.signals.sceneGraphChanged.dispatch();

		} ).catch( function () {} );

	}

	function updateMediaPreviewUI( object ) {

		const selectedObject = editor.selected;
		const isCurrentMedia = !! ( object && selectedObject === object && isMediaType( object ) );

		objectMediaPreviewRow.setDisplay( isCurrentMedia ? '' : 'none' );
		objectMediaPreviewProgressRow.setDisplay( isCurrentMedia ? '' : 'none' );

		if ( ! isCurrentMedia ) {

			objectMediaPreviewProgress.max = '0';
			objectMediaPreviewProgress.value = '0';
			objectMediaPreviewTime.textContent = '00:00 / 00:00';
			return;

		}

		const player = getMediaPreviewPlayer( object );
		if ( ! player ) {

			objectMediaPreviewProgress.max = '0';
			objectMediaPreviewProgress.value = '0';
			objectMediaPreviewTime.textContent = '00:00 / 00:00';
			return;

		}

		const duration = Number.isFinite( player.element.duration ) ? player.element.duration : 0;
		const currentTime = Number.isFinite( player.element.currentTime ) ? player.element.currentTime : 0;

		objectMediaPreviewProgress.max = String( duration || 0 );
		objectMediaPreviewProgress.value = String( Math.min( currentTime, duration || currentTime || 0 ) );
		objectMediaPreviewTime.textContent = formatMediaTime( currentTime ) + ' / ' + formatMediaTime( duration );

		objectMediaPreviewPlay.button.style.opacity = player.element.paused ? '1' : '0.65';
		objectMediaPreviewPause.button.style.opacity = player.element.paused ? '0.65' : '1';
		objectMediaPreviewStop.button.style.opacity = currentTime > 0 || ! player.element.paused ? '1' : '0.65';

	}

	function formatAnimationTime( seconds ) {

		if ( ! Number.isFinite( seconds ) || seconds < 0 ) return '0.00';

		return seconds.toFixed( 2 );

	}

	function getAnimationPreviewClips( object ) {

		const sourceAnimations = object && Array.isArray( object.animations ) && object.animations.length > 0
			? object.animations
			: object && object.userData && Array.isArray( object.userData.animations )
				? object.userData.animations
				: [];
		const cached = object ? animationPreviewClipCache.get( object.uuid ) : null;
		if ( cached && cached.source === sourceAnimations && cached.length === sourceAnimations.length ) {

			return cached.clips;

		}

		const clips = [];

		for ( let i = 0; i < sourceAnimations.length; i ++ ) {

			const animation = sourceAnimations[ i ];

			if ( animation instanceof THREE.AnimationClip ) {

				clips.push( animation );

			} else {

				try {

					clips.push( THREE.AnimationClip.parse( animation ) );

				} catch ( _error ) {}

			}

		}

		if ( object ) {

			animationPreviewClipCache.set( object.uuid, {
				source: sourceAnimations,
				length: sourceAnimations.length,
				clips
			} );

		}

		return clips;

	}

	function hasAnimationPreview( object ) {

		return getAnimationPreviewClips( object ).length > 0;

	}

	function getAnimationPreviewState( object ) {

		if ( ! animationPreviewStates.has( object.uuid ) ) {

			animationPreviewStates.set( object.uuid, {
				currentAction: null,
				currentClip: null,
				clipIndex: 0,
				isPlaying: false
			} );

		}

		return animationPreviewStates.get( object.uuid );

	}

	function stopAnimationPreviewFrame() {

		if ( animationPreviewFrame !== null ) {

			cancelAnimationFrame( animationPreviewFrame );
			animationPreviewFrame = null;

		}

	}

	function setAnimationButtonActiveState( action ) {

		const state = editor.selected ? getAnimationPreviewState( editor.selected ) : null;
		const isPlaying = !! ( state && state.isPlaying );
		const currentTime = action ? action.time : 0;

		objectAnimationPreviewPlay.button.style.opacity = isPlaying ? '0.65' : '1';
		objectAnimationPreviewPause.button.style.opacity = isPlaying ? '1' : '0.65';
		objectAnimationPreviewStop.button.style.opacity = currentTime > 0 || isPlaying ? '1' : '0.65';

	}

	function getSelectedAnimationPreviewClip( object ) {

		const clips = getAnimationPreviewClips( object );
		if ( clips.length === 0 ) return { clips, clip: null, index: - 1 };

		const selectedIndex = Number( objectAnimationPreviewSelect.getValue() );
		const index = Number.isFinite( selectedIndex )
			? Math.max( 0, Math.min( clips.length - 1, selectedIndex ) )
			: 0;

		return { clips, clip: clips[ index ], index };

	}

	function refreshAnimationPreviewSelect( object ) {

		const clips = getAnimationPreviewClips( object );
		if ( clips.length === 0 ) {

			if ( animationPreviewSelectSignature !== 'none' ) {

				objectAnimationPreviewSelect.setOptions( { none: '无动画' } );
				animationPreviewSelectSignature = 'none';

			}
			objectAnimationPreviewSelect.setValue( 'none' );
			return clips;

		}

		const options = {};
		const signatureParts = [ object.uuid ];
		for ( let i = 0; i < clips.length; i ++ ) {

			options[ i ] = clips[ i ].name || ( 'Animation ' + ( i + 1 ) );
			signatureParts.push( options[ i ], String( clips[ i ].duration ) );

		}
		const signature = signatureParts.join( '|' );

		const state = getAnimationPreviewState( object );
		const index = Math.max( 0, Math.min( clips.length - 1, state.clipIndex || 0 ) );

		if ( signature !== animationPreviewSelectSignature ) {

			objectAnimationPreviewSelect.setOptions( options );
			animationPreviewSelectSignature = signature;

		}
		objectAnimationPreviewSelect.setValue( String( index ) );

		return clips;

	}

	function getAnimationPreviewAction( object ) {

		const selectedClip = getSelectedAnimationPreviewClip( object );
		const clip = selectedClip.clip;
		if ( ! clip ) return null;

		const state = getAnimationPreviewState( object );
		if ( state.currentAction && state.currentClip === clip ) return state.currentAction;

		if ( state.currentAction ) state.currentAction.stop();

		state.currentClip = clip;
		state.clipIndex = selectedClip.index;
		state.currentAction = editor.mixer.clipAction( clip, object );

		return state.currentAction;

	}

	function updateAnimationPreviewUI( object ) {

		const selectedObject = editor.selected;
		const isCurrentAnimation = !! ( object && selectedObject === object && hasAnimationPreview( object ) );

		objectAnimationPreviewSelectRow.setDisplay( isCurrentAnimation ? '' : 'none' );
		objectAnimationPreviewControlsRow.setDisplay( isCurrentAnimation ? '' : 'none' );
		objectAnimationPreviewProgressRow.setDisplay( isCurrentAnimation ? '' : 'none' );

		if ( ! isCurrentAnimation ) {

			objectAnimationPreviewProgress.max = '0';
			objectAnimationPreviewProgress.value = '0';
			objectAnimationPreviewTime.textContent = '0.00 / 0.00';
			setAnimationButtonActiveState( null );
			return;

		}

		refreshAnimationPreviewSelect( object );

		const action = getAnimationPreviewAction( object );
		if ( ! action ) return;

		const duration = action.getClip().duration || 0;
		const currentTime = Math.max( 0, Math.min( Number.isFinite( action.time ) ? action.time : 0, duration || 0 ) );

		objectAnimationPreviewProgress.max = String( duration || 0 );
		objectAnimationPreviewProgress.value = String( duration > 0 ? currentTime : 0 );
		objectAnimationPreviewProgress.disabled = duration <= 0;
		objectAnimationPreviewTime.textContent = formatAnimationTime( currentTime ) + ' / ' + formatAnimationTime( duration );
		setAnimationButtonActiveState( action );

	}

	function startAnimationPreviewFrame( object ) {

		stopAnimationPreviewFrame();

		const tick = function () {

			if ( activeAnimationPreviewObject !== object || editor.selected !== object ) {

				animationPreviewFrame = null;
				return;

			}

			const state = getAnimationPreviewState( object );
			const action = state.currentAction;

			if ( ! state.isPlaying || ! action || action.paused || ! action.isRunning() ) {

				state.isPlaying = false;
				updateAnimationPreviewUI( object );
				animationPreviewFrame = null;
				return;

			}

			updateAnimationPreviewUI( object );
			animationPreviewFrame = requestAnimationFrame( tick );

		};

		animationPreviewFrame = requestAnimationFrame( tick );

	}

	function stopAnimationPreview( object ) {

		if ( ! object ) return;

		const state = getAnimationPreviewState( object );
		if ( state.currentAction ) state.currentAction.stop();
		state.isPlaying = false;

		if ( activeAnimationPreviewObject === object ) activeAnimationPreviewObject = null;
		stopAnimationPreviewFrame();
		editor.mixer.update( 0 );
		editor.signals.viewportRedrawRequested.dispatch();
		updateAnimationPreviewUI( object );

	}

	function pauseAnimationPreview( object ) {

		if ( ! object ) return;

		const action = getAnimationPreviewAction( object );
		const state = getAnimationPreviewState( object );
		if ( action ) action.paused = true;
		state.isPlaying = false;
		stopAnimationPreviewFrame();
		updateAnimationPreviewUI( object );

	}

	function playAnimationPreview( object ) {

		if ( ! object ) return;

		if ( activeAnimationPreviewObject && activeAnimationPreviewObject !== object ) {

			stopAnimationPreview( activeAnimationPreviewObject );

		}

		const action = getAnimationPreviewAction( object );
		if ( ! action || action.getClip().duration <= 0 ) return;

		if ( action.paused ) {

			action.paused = false;

		} else if ( ! action.isRunning() ) {

			action.reset();
			action.play();

		}

		const state = getAnimationPreviewState( object );
		state.isPlaying = true;
		activeAnimationPreviewObject = object;
		updateAnimationPreviewUI( object );
		startAnimationPreviewFrame( object );

	}

	function seekAnimationPreview( object, time ) {

		if ( ! object || ! Number.isFinite( time ) ) return;

		const action = getAnimationPreviewAction( object );
		if ( ! action || action.getClip().duration <= 0 ) return;

		const state = getAnimationPreviewState( object );
		const wasPlaying = state.isPlaying && action.isRunning() && action.paused === false;

		action.play();
		action.time = Math.max( 0, Math.min( time, action.getClip().duration ) );
		action.paused = ! wasPlaying;
		state.isPlaying = wasPlaying;
		editor.mixer.update( 0 );
		editor.signals.viewportRedrawRequested.dispatch();
		updateAnimationPreviewUI( object );

		if ( wasPlaying ) startAnimationPreviewFrame( object );
		else stopAnimationPreviewFrame();

	}

	const objectTypeRow = new UIRow();
	const objectType = new UIText();
	const objectEditEntityControl = createTextActionButtonControl( strings.getKey( 'sidebar/object/edit_entity' ), '', function () {

		const object = editor.selected;
		if ( ! object || ! object.userData || object.userData.meta_id == null ) return;

		editor.signals.messageSend.dispatch( {
			action: 'edit-meta',
			data: { meta_id: object.userData.meta_id, uuid: object.uuid }
		} );

	} );
	const objectEditEntityButton = objectEditEntityControl.wrapper
		.setMarginLeft( '8px' )
		.setDisplay( 'none' );
	objectTypeRow.add( new UIText( strings.getKey( 'sidebar/object/type' ) ).setWidth( '90px' ) );
	objectTypeRow.add( objectType );
	objectTypeRow.add( objectEditEntityButton );
	container.add( objectTypeRow );

	const objectNameRow = new UIRow();
	const objectName = new UIInput().setWidth( '150px' ).setFontSize( '12px' ).onChange( function () {

		editor.execute( new SetValueCommand( editor, editor.selected, 'name', sanitizeObjectName( objectName.getValue() ) ) );

	} );
	objectNameRow.add( new UIText( strings.getKey( 'sidebar/object/name' ) ).setWidth( '90px' ) );
	objectNameRow.add( objectName );
	container.add( objectNameRow );

	const objectPrototypeDataRow = new UIRow();
	const prototypeDataLabel = strings.getKey( 'sidebar/object/prototype_data' );
	const objectPrototypeData = new UIInput().setWidth( '150px' ).setFontSize( '12px' ).onChange( function () {

		setPrototypeDataValue( editor, editor.selected, objectPrototypeData.getValue() );

	} );
	objectPrototypeDataRow.add( new UIText( prototypeDataLabel === '???' ? '数据' : prototypeDataLabel ).setWidth( '90px' ) );
	objectPrototypeDataRow.add( objectPrototypeData );
	objectPrototypeDataRow.setDisplay( 'none' );
	container.add( objectPrototypeDataRow );

	function createPropertyClipboardButtons( propertyName, getValues, applyCommand, copyMessage, pasteMessage, resetAction ) {

		const copyButton = new UIButton( '' ).setWidth( '26px' ).onClick( function () {

			if ( editor.selected === null ) return;
			const data = getValues();
			singlePropertyClipboard[ propertyName ] = data;
			clipboard[ propertyName ] = data;
			editor.showNotification( copyMessage );

		} );
		copyButton.dom.title = strings.getKey( 'sidebar/material/copy' );
		styleIconButton( copyButton );
		const copyIcon = document.createElement( 'img' );
		copyIcon.src = 'images/copy.png';
		styleActionIcon( copyIcon );
		copyButton.dom.appendChild( copyIcon );

		const pasteButton = new UIButton( '' ).setMarginLeft( '2px' ).setWidth( '26px' ).onClick( function () {

			if ( editor.selected === null ) return;
			const data = singlePropertyClipboard[ propertyName ] || clipboard[ propertyName ];
			if ( data === null ) return;
			applyCommand( data );
			editor.showNotification( pasteMessage );

		} );
		pasteButton.dom.title = strings.getKey( 'sidebar/material/paste' );
		styleIconButton( pasteButton );
		const pasteIcon = document.createElement( 'img' );
		pasteIcon.src = 'images/paste.png';
		styleActionIcon( pasteIcon );
		pasteButton.dom.appendChild( pasteIcon );

		const resetButton = new UIButton( '' ).setMarginLeft( '2px' ).setWidth( '26px' ).onClick( function () {

			if ( editor.selected === null ) return;
			resetAction();

		} );
		resetButton.dom.title = 'Reset';
		styleIconButton( resetButton );
		const resetIcon = document.createElement( 'span' );
		resetIcon.textContent = '↺';
		resetIcon.style.display = 'block';
		resetIcon.style.margin = '0 auto';
		resetIcon.style.fontSize = '15px';
		resetIcon.style.lineHeight = '1';
		resetIcon.style.color = '#888';
		resetButton.dom.appendChild( resetIcon );

		copyButton.dom.style.display = 'none';
		pasteButton.dom.style.display = 'none';
		resetButton.dom.style.display = 'none';

		return { copyButton, pasteButton, resetButton };

	}

	const objectTransformAxisHeaderRow = new UIRow();
	objectTransformAxisHeaderRow.setMarginTop( '4px' );
	objectTransformAxisHeaderRow.setMarginBottom( '4px' );
	const objectTransformLabelText = strings.getKey( 'sidebar/object/transform' ) !== '???'
		? strings.getKey( 'sidebar/object/transform' )
		: '变换';
	const objectTransformAxisLabel = new UIText( objectTransformLabelText ).setWidth( '90px' );
	const objectTransformAxisX = new UIText( 'X' ).setWidth( '40px' ).setTextAlign( 'center' );
	const objectTransformAxisY = new UIText( 'Y' ).setWidth( '40px' ).setTextAlign( 'center' );
	const objectTransformAxisZ = new UIText( 'Z' ).setWidth( '40px' ).setTextAlign( 'center' );
	objectTransformAxisX.dom.style.color = '#ff4466';
	objectTransformAxisY.dom.style.color = '#4caf50';
	objectTransformAxisZ.dom.style.color = '#4488ff';
	objectTransformAxisX.dom.style.fontSize = '11px';
	objectTransformAxisY.dom.style.fontSize = '11px';
	objectTransformAxisZ.dom.style.fontSize = '11px';
	objectTransformAxisHeaderRow.add( objectTransformAxisLabel, objectTransformAxisX, objectTransformAxisY, objectTransformAxisZ );
	container.add( objectTransformAxisHeaderRow );

	const objectPositionRow = new UIRow();
	const objectPositionX = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	const objectPositionY = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	const objectPositionZ = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	const positionButtons = createPropertyClipboardButtons(
		'position',
		() => new THREE.Vector3( objectPositionX.getValue(), objectPositionY.getValue(), objectPositionZ.getValue() ),
		( data ) => editor.execute( new SetPositionCommand( editor, editor.selected, data.clone() ) ),
		strings.getKey( 'sidebar/multi_objects/copy_position_success' ),
		strings.getKey( 'sidebar/multi_objects/paste_position_success' ),
		() => {

			editor.execute( new SetPositionCommand( editor, editor.selected, new THREE.Vector3( 0, 0, 0 ) ) );
			editor.showNotification( strings.getKey( 'sidebar/object/position' ) + strings.getKey( 'sidebar/object/haveReset' ) );

		}
	);
	objectPositionRow.dom.addEventListener( 'mouseenter', function () {

		positionButtons.copyButton.dom.style.display = 'inline-flex';
		positionButtons.pasteButton.dom.style.display = 'inline-flex';
		positionButtons.resetButton.dom.style.display = 'inline-flex';

	} );
	objectPositionRow.dom.addEventListener( 'mouseleave', function () {

		positionButtons.copyButton.dom.style.display = 'none';
		positionButtons.pasteButton.dom.style.display = 'none';
		positionButtons.resetButton.dom.style.display = 'none';

	} );
	objectPositionRow.add( new UIText( strings.getKey( 'sidebar/object/position' ) ).setWidth( '90px' ) );
	objectPositionRow.add( objectPositionX, objectPositionY, objectPositionZ );
	objectPositionRow.add( positionButtons.copyButton, positionButtons.pasteButton, positionButtons.resetButton );
	container.add( objectPositionRow );

	const objectRotationRow = new UIRow();
	const objectRotationX = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '40px' ).onChange( update );
	const objectRotationY = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '40px' ).onChange( update );
	const objectRotationZ = new UINumber().setPrecision( 6 ).setDisplayPrecision( 3 ).setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '40px' ).onChange( update );
	const rotationButtons = createPropertyClipboardButtons(
		'rotation',
		() => new THREE.Euler(
			objectRotationX.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationY.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationZ.getValue() * THREE.MathUtils.DEG2RAD
		),
		( data ) => editor.execute( new SetRotationCommand( editor, editor.selected, data.clone() ) ),
		strings.getKey( 'sidebar/multi_objects/copy_rotation_success' ),
		strings.getKey( 'sidebar/multi_objects/paste_rotation_success' ),
		() => {

			editor.execute( new SetRotationCommand( editor, editor.selected, new THREE.Euler( 0, 0, 0 ) ) );
			editor.showNotification( strings.getKey( 'sidebar/object/rotation' ) + strings.getKey( 'sidebar/object/haveReset' ) );

		}
	);
	objectRotationRow.dom.addEventListener( 'mouseenter', function () {

		rotationButtons.copyButton.dom.style.display = 'inline-flex';
		rotationButtons.pasteButton.dom.style.display = 'inline-flex';
		rotationButtons.resetButton.dom.style.display = 'inline-flex';

	} );
	objectRotationRow.dom.addEventListener( 'mouseleave', function () {

		rotationButtons.copyButton.dom.style.display = 'none';
		rotationButtons.pasteButton.dom.style.display = 'none';
		rotationButtons.resetButton.dom.style.display = 'none';

	} );
	objectRotationRow.add( new UIText( strings.getKey( 'sidebar/object/rotation' ) ).setWidth( '90px' ) );
	objectRotationRow.add( objectRotationX, objectRotationY, objectRotationZ );
	objectRotationRow.add( rotationButtons.copyButton, rotationButtons.pasteButton, rotationButtons.resetButton );
	container.add( objectRotationRow );

	const objectScaleRow = new UIRow();
	const objectScaleX = new UINumber( 1 ).setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	const objectScaleY = new UINumber( 1 ).setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	const objectScaleZ = new UINumber( 1 ).setPrecision( 6 ).setDisplayPrecision( 3 ).setWidth( '40px' ).onChange( update );
	function getConstrainedScaleVector( object, x = objectScaleX.getValue(), y = objectScaleY.getValue(), z = objectScaleZ.getValue() ) {

		return new THREE.Vector3( x, y, isPictureType( object ) ? 1 : z );

	}

	function updatePictureScaleConstraint( object ) {

		const locked = !! object && isPictureType( object );
		objectScaleZ.setDisabled( locked );
		objectScaleZ.dom.style.opacity = locked ? '0.7' : '1';
		objectScaleZ.dom.style.cursor = locked ? 'not-allowed' : '';
		objectScaleZ.dom.title = locked ? 'Z scale is fixed to 1 for pictures' : '';

		if ( locked ) objectScaleZ.setValue( 1 );

	}

	const scaleButtons = createPropertyClipboardButtons(
		'scale',
		() => getConstrainedScaleVector( editor.selected ),
		( data ) => editor.execute( new SetScaleCommand( editor, editor.selected, getConstrainedScaleVector( editor.selected, data.x, data.y, data.z ) ) ),
		strings.getKey( 'sidebar/multi_objects/copy_scale_success' ),
		strings.getKey( 'sidebar/multi_objects/paste_scale_success' ),
		() => {

			editor.execute( new SetScaleCommand( editor, editor.selected, new THREE.Vector3( 1, 1, 1 ) ) );
			editor.showNotification( strings.getKey( 'sidebar/object/scale' ) + strings.getKey( 'sidebar/object/haveReset' ) );

		}
	);
	objectScaleRow.dom.addEventListener( 'mouseenter', function () {

		scaleButtons.copyButton.dom.style.display = 'inline-flex';
		scaleButtons.pasteButton.dom.style.display = 'inline-flex';
		scaleButtons.resetButton.dom.style.display = 'inline-flex';

	} );
	objectScaleRow.dom.addEventListener( 'mouseleave', function () {

		scaleButtons.copyButton.dom.style.display = 'none';
		scaleButtons.pasteButton.dom.style.display = 'none';
		scaleButtons.resetButton.dom.style.display = 'none';

	} );
	objectScaleRow.add( new UIText( strings.getKey( 'sidebar/object/scale' ) ).setWidth( '90px' ) );
	objectScaleRow.add( objectScaleX, objectScaleY, objectScaleZ );
	objectScaleRow.add( scaleButtons.copyButton, scaleButtons.pasteButton, scaleButtons.resetButton );
	objectScaleRow.setMarginBottom( '8px' );
	container.add( objectScaleRow );

	const objectResetRow = new UIRow();
	objectResetRow.setMarginTop( '4px' );
	objectResetRow.setDisplay( '' );
	objectResetRow.dom.style.position = 'relative';
	objectResetRow.dom.style.zIndex = '2';
	objectResetRow.dom.style.display = 'grid';
	objectResetRow.dom.style.gridTemplateColumns = '90px minmax(0, 1fr)';
	objectResetRow.dom.style.columnGap = '0';
	objectResetRow.dom.style.rowGap = '4px';
	objectResetRow.dom.style.alignItems = 'start';
	objectResetRow.dom.style.clear = 'both';
	const resetPositionButton = new UIButton( strings.getKey( 'sidebar/object/resetPosition' ) ).setWidth( '56px' ).onClick( function () {

		if ( editor.selected === null ) return;
		editor.execute( new SetPositionCommand( editor, editor.selected, new THREE.Vector3( 0, 0, 0 ) ) );
		editor.showNotification( strings.getKey( 'sidebar/object/position' ) + strings.getKey( 'sidebar/object/haveReset' ) );

	} );
	const resetRotationButton = new UIButton( strings.getKey( 'sidebar/object/resetRotation' ) ).setWidth( '56px' ).onClick( function () {

		if ( editor.selected === null ) return;
		editor.execute( new SetRotationCommand( editor, editor.selected, new THREE.Euler( 0, 0, 0 ) ) );
		editor.showNotification( strings.getKey( 'sidebar/object/rotation' ) + strings.getKey( 'sidebar/object/haveReset' ) );

	} );
	const resetScaleButton = new UIButton( strings.getKey( 'sidebar/object/resetScale' ) ).setWidth( '56px' ).onClick( function () {

		if ( editor.selected === null ) return;
		editor.execute( new SetScaleCommand( editor, editor.selected, new THREE.Vector3( 1, 1, 1 ) ) );
		editor.showNotification( strings.getKey( 'sidebar/object/scale' ) + strings.getKey( 'sidebar/object/haveReset' ) );

	} );
	const resetLabelText = strings.getKey( 'sidebar/object/reset' );
	const objectResetLabel = new UIText( resetLabelText === '???' ? '重置' : resetLabelText ).setWidth( '90px' );
	const objectResetButtons = new UIDiv();
	objectResetButtons.dom.style.display = 'flex';
	objectResetButtons.dom.style.gap = '2px';
	objectResetButtons.dom.style.flexWrap = 'wrap';
	objectResetButtons.dom.style.width = '100%';
	objectResetButtons.dom.style.flex = '1 1 auto';
	objectResetButtons.dom.style.minWidth = '0';
	resetPositionButton.dom.style.fontSize = '11px';
	resetRotationButton.dom.style.fontSize = '11px';
	resetScaleButton.dom.style.fontSize = '11px';
	objectResetButtons.add( resetPositionButton, resetRotationButton, resetScaleButton );
	objectResetRow.add( objectResetLabel, objectResetButtons );

	const transformActionsRow = new UIRow();
	transformActionsRow.dom.style.zIndex = '3';
	transformActionsRow.dom.style.marginLeft = '90px';
	transformActionsRow.dom.style.marginTop = '4px';
	transformActionsRow.dom.style.marginBottom = '6px';
	transformActionsRow.dom.style.width = '120px';
	transformActionsRow.dom.style.position = 'static';
	transformActionsRow.dom.style.display = 'flex';
	transformActionsRow.dom.style.alignItems = 'center';
	transformActionsRow.dom.style.justifyContent = 'center';
	transformActionsRow.dom.style.clear = 'both';
	const transformCopyButton = new UIButton( '' ).setWidth( '30px' ).onClick( function () {

		if ( editor.selected === null ) return;
		clipboard.position = new THREE.Vector3( objectPositionX.getValue(), objectPositionY.getValue(), objectPositionZ.getValue() );
		clipboard.rotation = new THREE.Euler(
			objectRotationX.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationY.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationZ.getValue() * THREE.MathUtils.DEG2RAD
		);
		clipboard.scale = getConstrainedScaleVector( editor.selected );
		localStorage.setItem( 'multipleObjectsTransform', JSON.stringify( {
			position: {
				x: clipboard.position.x,
				y: clipboard.position.y,
				z: clipboard.position.z
			},
			rotation: {
				x: objectRotationX.getValue(),
				y: objectRotationY.getValue(),
				z: objectRotationZ.getValue()
			},
			scale: {
				x: clipboard.scale.x,
				y: clipboard.scale.y,
				z: clipboard.scale.z
			}
		} ) );
		editor.showNotification( strings.getKey( 'sidebar/multi_objects/copy_transform_success' ) );

	} );
	transformCopyButton.dom.title = strings.getKey( 'sidebar/multi_objects/copy_transform' );
	styleIconButton( transformCopyButton );
	const transformCopyIcon = document.createElement( 'img' );
	transformCopyIcon.src = 'images/copy.png';
	styleActionIcon( transformCopyIcon );
	transformCopyIcon.style.width = '15px';
	transformCopyIcon.style.height = '15px';
	transformCopyButton.dom.appendChild( transformCopyIcon );

	const transformPasteButton = new UIButton( '' ).setMarginLeft( '3px' ).setWidth( '30px' ).onClick( function () {

		if ( editor.selected === null ) return;
		if ( clipboard.position !== null ) editor.execute( new SetPositionCommand( editor, editor.selected, clipboard.position.clone() ) );
		if ( clipboard.rotation !== null ) editor.execute( new SetRotationCommand( editor, editor.selected, clipboard.rotation.clone() ) );
		if ( clipboard.scale !== null ) editor.execute( new SetScaleCommand( editor, editor.selected, getConstrainedScaleVector( editor.selected, clipboard.scale.x, clipboard.scale.y, clipboard.scale.z ) ) );
		editor.showNotification( strings.getKey( 'sidebar/multi_objects/paste_transform_success' ) );

	} );
	transformPasteButton.dom.title = strings.getKey( 'sidebar/multi_objects/paste_transform' );
	styleIconButton( transformPasteButton );
	const transformPasteIcon = document.createElement( 'img' );
	transformPasteIcon.src = 'images/paste.png';
	styleActionIcon( transformPasteIcon );
	transformPasteIcon.style.width = '15px';
	transformPasteIcon.style.height = '15px';
	transformPasteButton.dom.appendChild( transformPasteIcon );
	const transformResetButton = new UIButton( '' ).setMarginLeft( '3px' ).setWidth( '30px' ).onClick( function () {

		if ( editor.selected === null ) return;
		editor.execute( new SetPositionCommand( editor, editor.selected, new THREE.Vector3( 0, 0, 0 ) ) );
		editor.execute( new SetRotationCommand( editor, editor.selected, new THREE.Euler( 0, 0, 0 ) ) );
		editor.execute( new SetScaleCommand( editor, editor.selected, new THREE.Vector3( 1, 1, 1 ) ) );
		editor.showNotification( strings.getKey( 'sidebar/object/haveReset' ) );

	} );
	transformResetButton.dom.title = 'Reset Transform';
	styleIconButton( transformResetButton );
	const transformResetIcon = document.createElement( 'span' );
	transformResetIcon.textContent = '↺';
	transformResetIcon.style.display = 'block';
	transformResetIcon.style.margin = '0 auto';
	transformResetIcon.style.fontSize = '17px';
	transformResetIcon.style.lineHeight = '1';
	transformResetIcon.style.color = '#888';
	transformResetButton.dom.appendChild( transformResetIcon );
	transformCopyButton.dom.style.height = '20px';
	transformPasteButton.dom.style.height = '20px';
	transformResetButton.dom.style.height = '20px';
	transformActionsRow.add( transformCopyButton, transformPasteButton, transformResetButton );
	transformActionsRow.setDisplay( 'none' );
	container.add( transformActionsRow );
	container.add( objectResetRow );

	const createTransformBorder = function () {

		const oldBorder = container.dom.querySelector( '.transform-border' );
		if ( oldBorder ) oldBorder.remove();

		const transformBorder = document.createElement( 'div' );
		transformBorder.className = 'transform-border';
		transformBorder.style.position = 'absolute';
		transformBorder.style.border = '1px dashed #888';
		transformBorder.style.borderRadius = '4px';
		transformBorder.style.pointerEvents = 'none';
		transformBorder.style.display = 'none';
		transformBorder.style.zIndex = '0';
		container.dom.appendChild( transformBorder );

		return transformBorder;

	};

	let transformBorder = createTransformBorder();
	let spacerRow = null;

	const clearTransformHoverArtifacts = function () {

		removeAllEventListeners();
		const overlay = container.dom.querySelector( '.transform-area-overlay' );
		if ( overlay ) overlay.remove();
		const legacyHoverArea = container.dom.querySelector( '.transform-hover-area' );
		if ( legacyHoverArea ) legacyHoverArea.remove();

	};

	const updateBorderPosition = function () {

		if ( ! objectPositionRow.dom || ! objectScaleRow.dom ) return;

		const labelWidth = 90;
		const paddingLeft = 5;
		const dataAreaLeft = labelWidth + paddingLeft;
		const posInputX = objectPositionX.dom;
		const posInputZ = objectPositionZ.dom;
		const dataAreaWidth = posInputZ.offsetLeft + posInputZ.offsetWidth - posInputX.offsetLeft;
		const posRowTop = objectPositionRow.dom.offsetTop;
		const scaleRowBottom = objectScaleRow.dom.offsetTop + objectScaleRow.dom.offsetHeight;

		transformBorder.style.top = ( posRowTop - 5 ) + 'px';
		transformBorder.style.left = dataAreaLeft + 'px';
		transformBorder.style.width = dataAreaWidth + 'px';
		transformBorder.style.height = ( scaleRowBottom - posRowTop + 10 ) + 'px';

		transformActionsRow.dom.style.position = 'static';
		transformActionsRow.dom.style.left = '';
		transformActionsRow.dom.style.top = '';
		transformActionsRow.dom.style.zIndex = '3';

	};

	const getSpacerRow = function () {

		if ( ! spacerRow ) {

			spacerRow = new UIPanel();
			spacerRow.setDisplay( 'none' );
			spacerRow.dom.style.border = 'none';
			spacerRow.dom.style.marginTop = '0';
			spacerRow.dom.style.marginBottom = '0';
			spacerRow.dom.style.height = '10px';

		}

		if ( objectVisibleRow && objectVisibleRow.dom.parentElement === container.dom ) {

			if ( spacerRow.dom.parentElement !== container.dom || spacerRow.dom.nextSibling !== objectVisibleRow.dom ) {

				container.dom.insertBefore( spacerRow.dom, objectVisibleRow.dom );

			}

		} else if ( spacerRow.dom.parentElement !== container.dom ) {

			container.add( spacerRow );

		}

		return spacerRow;

	};

	function showTransformActions() {

		transformActionsRow.setDisplay( '' );
		transformActionsRow.dom.style.display = 'flex';
		transformCopyButton.dom.style.display = 'inline-flex';
		transformPasteButton.dom.style.display = 'inline-flex';
		transformResetButton.dom.style.display = 'inline-flex';
		transformBorder.style.display = 'none';
		updateBorderPosition();

	}

	function hideTransformActions() {

		clearTransformHoverArtifacts();
		transformActionsRow.setDisplay( 'none' );
		transformBorder.style.display = 'none';

	}

	const createHoverArea = function () {

		const oldHoverArea = container.dom.querySelector( '.transform-area-overlay' );
		if ( oldHoverArea ) oldHoverArea.remove();

		removeAllEventListeners();

		if ( ! objectPositionRow.dom || ! objectScaleRow.dom ) return;

		const labelWidth = 90;
		const paddingLeft = 5;
		const dataAreaLeft = labelWidth + paddingLeft;
		const posInputX = objectPositionX.dom;
		const posInputZ = objectPositionZ.dom;
		const dataAreaWidth = posInputZ.offsetLeft + posInputZ.offsetWidth - posInputX.offsetLeft;

		let isMouseInRelevantArea = false;
		let hideTimeout = null;

		const isInButtonArea = function ( event ) {

			const rect = transformActionsRow.dom.getBoundingClientRect();
			return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;

		};

		const safeShowTransformActions = function () {

			if ( hideTimeout ) {

				clearTimeout( hideTimeout );
				hideTimeout = null;

			}

			isMouseInRelevantArea = true;
			showTransformActions();

		};

		const safeHideTransformActions = function () {

			if ( hideTimeout ) clearTimeout( hideTimeout );

			hideTimeout = setTimeout( function () {

				if ( ! isMouseInRelevantArea ) hideTransformActions();
				hideTimeout = null;

			}, 200 );

		};

		const transformAreaOverlay = document.createElement( 'div' );
		transformAreaOverlay.className = 'transform-area-overlay';
		transformAreaOverlay.style.position = 'absolute';
		transformAreaOverlay.style.zIndex = '1';
		transformAreaOverlay.style.pointerEvents = 'none';

		const updateOverlayPosition = function () {

			transformAreaOverlay.style.top = ( objectPositionRow.dom.offsetTop - 5 ) + 'px';
			transformAreaOverlay.style.left = dataAreaLeft + 'px';
			transformAreaOverlay.style.width = dataAreaWidth + 'px';
			transformAreaOverlay.style.height = ( objectScaleRow.dom.offsetTop + objectScaleRow.dom.offsetHeight - objectPositionRow.dom.offsetTop + 10 ) + 'px';

		};

		updateOverlayPosition();
		container.dom.appendChild( transformAreaOverlay );

		addEventListenerWithRef( container.dom, 'scroll', function () {

			updateOverlayPosition();
			if ( transformActionsRow.dom.style.display !== 'none' ) updateBorderPosition();

		} );

		const handleGlobalMouseMove = function ( event ) {

			const overlayRect = transformAreaOverlay.getBoundingClientRect();
			const inOverlayArea = event.clientX >= overlayRect.left && event.clientX <= overlayRect.right && event.clientY >= overlayRect.top && event.clientY <= overlayRect.bottom;
			const inButtonArea = isInButtonArea( event );

			isMouseInRelevantArea =
				inOverlayArea ||
				inButtonArea ||
				transformActionsRow.dom.contains( event.target ) ||
				transformCopyButton.dom.contains( event.target ) ||
				transformPasteButton.dom.contains( event.target ) ||
				transformResetButton.dom.contains( event.target );

			if ( isMouseInRelevantArea ) {

				safeShowTransformActions();

			} else if ( transformActionsRow.dom.style.display !== 'none' ) {

				safeHideTransformActions();

			}

		};

		addEventListenerWithRef( document, 'mousemove', handleGlobalMouseMove );
		addEventListenerWithRef( transformCopyButton.dom, 'mouseenter', function () { isMouseInRelevantArea = true; safeShowTransformActions(); } );
		addEventListenerWithRef( transformPasteButton.dom, 'mouseenter', function () { isMouseInRelevantArea = true; safeShowTransformActions(); } );
		addEventListenerWithRef( transformResetButton.dom, 'mouseenter', function () { isMouseInRelevantArea = true; safeShowTransformActions(); } );
		addEventListenerWithRef( transformActionsRow.dom, 'mouseenter', function () { isMouseInRelevantArea = true; safeShowTransformActions(); } );
		addEventListenerWithRef( document, 'click', function ( event ) {

			if ( transformCopyButton.dom.contains( event.target ) || transformPasteButton.dom.contains( event.target ) || transformResetButton.dom.contains( event.target ) ) {

				setTimeout( function () {

					isMouseInRelevantArea = false;
					hideTransformActions();

				}, 800 );

			}

		} );

	};

	const objectFovRow = new UIRow();
	const objectFov = new UINumber().onChange( update );
	objectFovRow.add( new UIText( strings.getKey( 'sidebar/object/fov' ) ).setWidth( '90px' ) );
	objectFovRow.add( objectFov );
	container.add( objectFovRow );

	const objectLeftRow = new UIRow();
	const objectLeft = new UINumber().onChange( update );
	objectLeftRow.add( new UIText( strings.getKey( 'sidebar/object/left' ) ).setWidth( '90px' ) );
	objectLeftRow.add( objectLeft );
	container.add( objectLeftRow );

	const objectRightRow = new UIRow();
	const objectRight = new UINumber().onChange( update );
	objectRightRow.add( new UIText( strings.getKey( 'sidebar/object/right' ) ).setWidth( '90px' ) );
	objectRightRow.add( objectRight );
	container.add( objectRightRow );

	const objectTopRow = new UIRow();
	const objectTop = new UINumber().onChange( update );
	objectTopRow.add( new UIText( strings.getKey( 'sidebar/object/top' ) ).setWidth( '90px' ) );
	objectTopRow.add( objectTop );
	container.add( objectTopRow );

	const objectBottomRow = new UIRow();
	const objectBottom = new UINumber().onChange( update );
	objectBottomRow.add( new UIText( strings.getKey( 'sidebar/object/bottom' ) ).setWidth( '90px' ) );
	objectBottomRow.add( objectBottom );
	container.add( objectBottomRow );

	const objectNearRow = new UIRow();
	const objectNear = new UINumber().onChange( update );
	objectNearRow.add( new UIText( strings.getKey( 'sidebar/object/near' ) ).setWidth( '90px' ) );
	objectNearRow.add( objectNear );
	container.add( objectNearRow );

	const objectFarRow = new UIRow();
	const objectFar = new UINumber().onChange( update );
	objectFarRow.add( new UIText( strings.getKey( 'sidebar/object/far' ) ).setWidth( '90px' ) );
	objectFarRow.add( objectFar );
	container.add( objectFarRow );

	const objectIntensityRow = new UIRow();
	const objectIntensity = new UINumber().onChange( update );
	objectIntensityRow.add( new UIText( strings.getKey( 'sidebar/object/intensity' ) ).setWidth( '90px' ) );
	objectIntensityRow.add( objectIntensity );
	container.add( objectIntensityRow );

	const objectColorRow = new UIRow();
	const objectColor = new UIColor().onInput( update );
	objectColorRow.add( new UIText( strings.getKey( 'sidebar/object/color' ) ).setWidth( '90px' ) );
	objectColorRow.add( objectColor );
	container.add( objectColorRow );

	const objectGroundColorRow = new UIRow();
	const objectGroundColor = new UIColor().onInput( update );
	objectGroundColorRow.add( new UIText( strings.getKey( 'sidebar/object/groundcolor' ) ).setWidth( '90px' ) );
	objectGroundColorRow.add( objectGroundColor );
	container.add( objectGroundColorRow );

	const objectDistanceRow = new UIRow();
	const objectDistance = new UINumber().setRange( 0, Infinity ).onChange( update );
	objectDistanceRow.add( new UIText( strings.getKey( 'sidebar/object/distance' ) ).setWidth( '90px' ) );
	objectDistanceRow.add( objectDistance );
	container.add( objectDistanceRow );

	const objectAngleRow = new UIRow();
	const objectAngle = new UINumber().setPrecision( 3 ).setRange( 0, Math.PI / 2 ).onChange( update );
	objectAngleRow.add( new UIText( strings.getKey( 'sidebar/object/angle' ) ).setWidth( '90px' ) );
	objectAngleRow.add( objectAngle );
	container.add( objectAngleRow );

	const objectPenumbraRow = new UIRow();
	const objectPenumbra = new UINumber().setRange( 0, 1 ).onChange( update );
	objectPenumbraRow.add( new UIText( strings.getKey( 'sidebar/object/penumbra' ) ).setWidth( '90px' ) );
	objectPenumbraRow.add( objectPenumbra );

	const objectDecayRow = new UIRow();
	const objectDecay = new UINumber().setRange( 0, Infinity ).onChange( update );
	objectDecayRow.add( new UIText( strings.getKey( 'sidebar/object/decay' ) ).setWidth( '90px' ) );
	objectDecayRow.add( objectDecay );

	const objectShadowRow = new UIRow();
	objectShadowRow.add( new UIText( strings.getKey( 'sidebar/object/shadow' ) ).setWidth( '90px' ) );
	const objectCastShadow = new UIBoolean( false, strings.getKey( 'sidebar/object/cast' ) ).onChange( update );
	objectShadowRow.add( objectCastShadow );
	const objectReceiveShadow = new UIBoolean( false, strings.getKey( 'sidebar/object/receive' ) ).onChange( update );
	objectShadowRow.add( objectReceiveShadow );

	const objectShadowIntensityRow = new UIRow();
	objectShadowIntensityRow.add( new UIText( strings.getKey( 'sidebar/object/shadowIntensity' ) ).setWidth( '90px' ) );
	const objectShadowIntensity = new UINumber( 0 ).setRange( 0, 1 ).onChange( update );
	objectShadowIntensityRow.add( objectShadowIntensity );

	const objectShadowBiasRow = new UIRow();
	objectShadowBiasRow.add( new UIText( strings.getKey( 'sidebar/object/shadowBias' ) ).setWidth( '90px' ) );
	const objectShadowBias = new UINumber( 0 ).setPrecision( 5 ).setStep( 0.0001 ).setNudge( 0.00001 ).onChange( update );
	objectShadowBiasRow.add( objectShadowBias );

	const objectShadowNormalBiasRow = new UIRow();
	objectShadowNormalBiasRow.add( new UIText( strings.getKey( 'sidebar/object/shadowNormalBias' ) ).setWidth( '90px' ) );
	const objectShadowNormalBias = new UINumber( 0 ).onChange( update );
	objectShadowNormalBiasRow.add( objectShadowNormalBias );

	const objectShadowRadiusRow = new UIRow();
	objectShadowRadiusRow.add( new UIText( strings.getKey( 'sidebar/object/shadowRadius' ) ).setWidth( '90px' ) );
	const objectShadowRadius = new UINumber( 1 ).onChange( update );
	objectShadowRadiusRow.add( objectShadowRadius );

	const objectVisibleRow = new UIRow();
	const objectVisible = new UICheckbox().onChange( update );
	objectVisibleRow.add( new UIText( strings.getKey( 'sidebar/object/visible' ) ).setWidth( '90px' ) );
	objectVisibleRow.add( objectVisible );
	if ( objectResetRow.dom.parentElement ) {

		objectResetRow.dom.parentElement.removeChild( objectResetRow.dom );

	}
	objectResetRow.setDisplay( 'none' );
	container.add( objectVisibleRow );

	const objectDimensionsRow = new UIRow();
	const dimensionsLabel = strings.getKey( 'sidebar/object/dimensions' );
	const objectDimensions = new UICheckbox().onChange( update );
	objectDimensionsRow.add( new UIText( dimensionsLabel === '???' ? '尺寸标注' : dimensionsLabel ).setWidth( '90px' ) );
	objectDimensionsRow.add( objectDimensions );
	container.add( objectDimensionsRow );

	const stopLabel = strings.getKey( 'sidebar/animations/stop' ) !== '???' ? strings.getKey( 'sidebar/animations/stop' ) : '停止';
	const objectAnimationPreviewSelectRow = new UIRow();
	const objectAnimationPreviewSelect = new UISelect().setWidth( '190px' );
	objectAnimationPreviewSelectRow.add( new UIText( strings.getKey( 'sidebar/animations/preview' ) ).setWidth( '90px' ) );
	objectAnimationPreviewSelectRow.add( objectAnimationPreviewSelect );
	objectAnimationPreviewSelectRow.setDisplay( 'none' );
	container.add( objectAnimationPreviewSelectRow );

	const objectAnimationPreviewControlsRow = new UIRow();
	const objectAnimationPreviewActions = new UIDiv();
	objectAnimationPreviewActions.dom.style.display = 'inline-flex';
	objectAnimationPreviewActions.dom.style.alignItems = 'center';
	objectAnimationPreviewActions.dom.style.gap = '6px';
	const objectAnimationPreviewPlay = createTextActionButtonControl( strings.getKey( 'sidebar/animations/play' ), '44px', function () {

		if ( editor.selected ) playAnimationPreview( editor.selected );

	} );
	const objectAnimationPreviewPause = createTextActionButtonControl( strings.getKey( 'sidebar/animations/pause' ), '44px', function () {

		if ( editor.selected ) pauseAnimationPreview( editor.selected );

	} );
	const objectAnimationPreviewStop = createTextActionButtonControl( stopLabel, '44px', function () {

		if ( editor.selected ) stopAnimationPreview( editor.selected );

	} );
	objectAnimationPreviewActions.add(
		objectAnimationPreviewPlay.wrapper,
		objectAnimationPreviewPause.wrapper,
		objectAnimationPreviewStop.wrapper
	);
	objectAnimationPreviewControlsRow.add( new UIText( '' ).setWidth( '90px' ) );
	objectAnimationPreviewControlsRow.add( objectAnimationPreviewActions );
	objectAnimationPreviewControlsRow.setDisplay( 'none' );
	container.add( objectAnimationPreviewControlsRow );

	const objectAnimationPreviewProgressRow = new UIRow();
	const objectAnimationPreviewProgressWrap = new UIDiv();
	objectAnimationPreviewProgressWrap.dom.style.display = 'inline-flex';
	objectAnimationPreviewProgressWrap.dom.style.alignItems = 'center';
	objectAnimationPreviewProgressWrap.dom.style.gap = '8px';
	objectAnimationPreviewProgressWrap.dom.style.width = '190px';
	objectAnimationPreviewProgressWrap.dom.style.maxWidth = '190px';
	const objectAnimationPreviewProgress = document.createElement( 'input' );
	objectAnimationPreviewProgress.type = 'range';
	objectAnimationPreviewProgress.min = '0';
	objectAnimationPreviewProgress.max = '0';
	objectAnimationPreviewProgress.step = '0.01';
	objectAnimationPreviewProgress.value = '0';
	objectAnimationPreviewProgress.style.flex = '1 1 auto';
	objectAnimationPreviewProgress.style.width = '120px';
	objectAnimationPreviewProgress.style.margin = '0';
	objectAnimationPreviewProgress.style.accentColor = '#5f8dd3';
	const objectAnimationPreviewTime = document.createElement( 'span' );
	objectAnimationPreviewTime.textContent = '0.00 / 0.00';
	objectAnimationPreviewTime.style.fontSize = '11px';
	objectAnimationPreviewTime.style.color = '#777';
	objectAnimationPreviewTime.style.whiteSpace = 'nowrap';
	objectAnimationPreviewProgressWrap.dom.appendChild( objectAnimationPreviewProgress );
	objectAnimationPreviewProgressWrap.dom.appendChild( objectAnimationPreviewTime );
	objectAnimationPreviewProgressRow.add( new UIText( '' ).setWidth( '90px' ) );
	objectAnimationPreviewProgressRow.add( objectAnimationPreviewProgressWrap );
	objectAnimationPreviewProgressRow.setDisplay( 'none' );
	container.add( objectAnimationPreviewProgressRow );

	objectAnimationPreviewSelect.onChange( function () {

		const object = editor.selected;
		if ( ! object ) return;

		const state = getAnimationPreviewState( object );
		if ( state.currentAction ) state.currentAction.stop();
		state.currentAction = null;
		state.currentClip = null;
		state.clipIndex = Number( objectAnimationPreviewSelect.getValue() ) || 0;
		state.isPlaying = false;
		stopAnimationPreviewFrame();

		const action = getAnimationPreviewAction( object );
		if ( action ) {

			action.play();
			action.paused = true;
			action.time = 0;
			editor.mixer.update( 0 );
			editor.signals.viewportRedrawRequested.dispatch();

		}

		updateAnimationPreviewUI( object );

	} );

	objectAnimationPreviewProgress.addEventListener( 'input', function () {

		if ( editor.selected ) seekAnimationPreview( editor.selected, Number( objectAnimationPreviewProgress.value ) );

	} );

	const objectLoopRow = new UIRow();
	const objectLoop = new UICheckbox().onChange( update );
	objectLoopRow.add( new UIText( strings.getKey( 'sidebar/object/loop' ) ).setWidth( '90px' ) );
	objectLoopRow.add( objectLoop );
	container.add( objectLoopRow );

	const objectMediaPreviewRow = new UIRow();
	const objectMediaPreviewActions = new UIDiv();
	objectMediaPreviewActions.dom.style.display = 'inline-flex';
	objectMediaPreviewActions.dom.style.alignItems = 'center';
	objectMediaPreviewActions.dom.style.gap = '6px';

	const objectMediaPreviewPlay = createTextActionButtonControl( strings.getKey( 'sidebar/media/play' ), '44px', function () {

		if ( editor.selected ) playMediaPreview( editor.selected );

	} );
	const objectMediaPreviewPause = createTextActionButtonControl( strings.getKey( 'sidebar/media/pause' ), '44px', function () {

		if ( editor.selected ) pauseMediaPreview( editor.selected );

	} );
	const objectMediaPreviewStop = createTextActionButtonControl( stopLabel, '44px', function () {

		if ( editor.selected ) stopMediaPreview( editor.selected );

	} );
	objectMediaPreviewActions.add(
		objectMediaPreviewPlay.wrapper,
		objectMediaPreviewPause.wrapper,
		objectMediaPreviewStop.wrapper
	);
	objectMediaPreviewRow.add( new UIText( strings.getKey( 'sidebar/media/preview' ) ).setWidth( '90px' ) );
	objectMediaPreviewRow.add( objectMediaPreviewActions );
	objectMediaPreviewRow.setDisplay( 'none' );
	container.add( objectMediaPreviewRow );

	const objectMediaPreviewProgressRow = new UIRow();
	const objectMediaPreviewProgressLabel = new UIText( '' ).setWidth( '90px' );
	const objectMediaPreviewProgressWrap = new UIDiv();
	objectMediaPreviewProgressWrap.dom.style.display = 'inline-flex';
	objectMediaPreviewProgressWrap.dom.style.alignItems = 'center';
	objectMediaPreviewProgressWrap.dom.style.gap = '8px';
	objectMediaPreviewProgressWrap.dom.style.width = '190px';
	objectMediaPreviewProgressWrap.dom.style.maxWidth = '190px';
	const objectMediaPreviewProgress = document.createElement( 'input' );
	objectMediaPreviewProgress.type = 'range';
	objectMediaPreviewProgress.min = '0';
	objectMediaPreviewProgress.max = '0';
	objectMediaPreviewProgress.step = '0.01';
	objectMediaPreviewProgress.value = '0';
	objectMediaPreviewProgress.style.flex = '1 1 auto';
	objectMediaPreviewProgress.style.width = '120px';
	objectMediaPreviewProgress.style.margin = '0';
	objectMediaPreviewProgress.style.accentColor = '#5f8dd3';
	const objectMediaPreviewTime = document.createElement( 'span' );
	objectMediaPreviewTime.textContent = '00:00 / 00:00';
	objectMediaPreviewTime.style.fontSize = '11px';
	objectMediaPreviewTime.style.color = '#777';
	objectMediaPreviewTime.style.whiteSpace = 'nowrap';
	objectMediaPreviewProgressWrap.dom.appendChild( objectMediaPreviewProgress );
	objectMediaPreviewProgressWrap.dom.appendChild( objectMediaPreviewTime );
	objectMediaPreviewProgressRow.add( objectMediaPreviewProgressLabel );
	objectMediaPreviewProgressRow.add( objectMediaPreviewProgressWrap );
	objectMediaPreviewProgressRow.setDisplay( 'none' );
	container.add( objectMediaPreviewProgressRow );
	const subtitleSidebar = SidebarSubtitle( editor );
	container.add( subtitleSidebar.panel );

	objectMediaPreviewProgress.addEventListener( 'input', function () {

		if ( ! editor.selected ) return;

		const player = getMediaPreviewPlayer( editor.selected );
		if ( ! player ) return;

		const nextTime = Number( objectMediaPreviewProgress.value );
		if ( Number.isFinite( nextTime ) ) {

			player.element.currentTime = nextTime;
			updateMediaPreviewUI( editor.selected );

		}

	} );

	const objectSortingRow = new UIRow();
	const objectSorting = new UISelect().onChange( update );
	objectSorting.setOptions( Object.fromEntries( [ 0, 1, 2 ].map( i => [ i, String( i ) ] ) ) );
	objectSortingRow.add( new UIText( strings.getKey( 'sidebar/object/sortingOrder' ) ).setWidth( '90px' ) );
	objectSortingRow.add( objectSorting );
	container.add( objectSortingRow );

	const objectInputSignalsRow = new UIRow();
	const objectInputSignalsControl = createTextActionButtonControl(
		getSignalPlaceholderLabel( strings, 'input' ),
		'150px',
		function () {

			showSignalPopup(
				objectInputSignalsControl.button,
				strings.getKey( 'sidebar/events/inputs' ),
				currentInputSignalLabels,
				'input'
			);

		}
	);
	objectInputSignalsRow.add( new UIText( strings.getKey( 'sidebar/events/inputs' ) ).setWidth( '90px' ) );
	objectInputSignalsRow.add( objectInputSignalsControl.wrapper );
	objectInputSignalsRow.setDisplay( 'none' );
	container.add( objectInputSignalsRow );

	const objectOutputSignalsRow = new UIRow();
	const objectOutputSignalsControl = createTextActionButtonControl(
		getSignalPlaceholderLabel( strings, 'output' ),
		'150px',
		function () {

			showSignalPopup(
				objectOutputSignalsControl.button,
				strings.getKey( 'sidebar/events/outputs' ),
				currentOutputSignalLabels,
				'output'
			);

		}
	);
	objectOutputSignalsRow.add( new UIText( strings.getKey( 'sidebar/events/outputs' ) ).setWidth( '90px' ) );
	objectOutputSignalsRow.add( objectOutputSignalsControl.wrapper );
	objectOutputSignalsRow.setDisplay( 'none' );
	container.add( objectOutputSignalsRow );

	const objectFrustumCulledRow = new UIRow();
	const objectFrustumCulled = new UICheckbox().onChange( update );
	objectFrustumCulledRow.add( new UIText( strings.getKey( 'sidebar/object/frustumcull' ) ).setWidth( '90px' ) );
	objectFrustumCulledRow.add( objectFrustumCulled );

	const objectRenderOrderRow = new UIRow();
	const objectRenderOrder = new UINumber().setWidth( '50px' ).onChange( update );
	objectRenderOrderRow.add( new UIText( strings.getKey( 'sidebar/object/renderorder' ) ).setWidth( '90px' ) );
	objectRenderOrderRow.add( objectRenderOrder );

	const objectUUIDRow = new UIRow();
	const objectUUID = new UIInput().setWidth( '150px' ).setFontSize( '12px' ).setDisabled( true );
	objectUUIDRow.add( new UIText( strings.getKey( 'sidebar/object/uuid' ) ).setWidth( '90px' ) );
	objectUUIDRow.add( objectUUID );
	container.add( objectUUIDRow );

	function update() {

		const object = editor.selected;
		if ( object === null ) return;

		const newPosition = new THREE.Vector3( objectPositionX.getValue(), objectPositionY.getValue(), objectPositionZ.getValue() );
		if ( object.position.distanceTo( newPosition ) > TRANSFORM_EPSILON ) editor.execute( new SetPositionCommand( editor, object, newPosition ) );

		const newRotation = new THREE.Euler(
			objectRotationX.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationY.getValue() * THREE.MathUtils.DEG2RAD,
			objectRotationZ.getValue() * THREE.MathUtils.DEG2RAD
		);
		if ( new THREE.Vector3().setFromEuler( object.rotation ).distanceTo( new THREE.Vector3().setFromEuler( newRotation ) ) > TRANSFORM_EPSILON ) {

			editor.execute( new SetRotationCommand( editor, object, newRotation ) );

		}

		const newScale = getConstrainedScaleVector( object );
		if ( object.scale.distanceTo( newScale ) > TRANSFORM_EPSILON ) editor.execute( new SetScaleCommand( editor, object, newScale ) );

		if ( object.fov !== undefined && Math.abs( object.fov - objectFov.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'fov', objectFov.getValue() ) );
			object.updateProjectionMatrix();

		}

		if ( object.left !== undefined && Math.abs( object.left - objectLeft.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'left', objectLeft.getValue() ) );
			object.updateProjectionMatrix();

		}

		if ( object.right !== undefined && Math.abs( object.right - objectRight.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'right', objectRight.getValue() ) );
			object.updateProjectionMatrix();

		}

		if ( object.top !== undefined && Math.abs( object.top - objectTop.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'top', objectTop.getValue() ) );
			object.updateProjectionMatrix();

		}

		if ( object.bottom !== undefined && Math.abs( object.bottom - objectBottom.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'bottom', objectBottom.getValue() ) );
			object.updateProjectionMatrix();

		}

		if ( object.near !== undefined && Math.abs( object.near - objectNear.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'near', objectNear.getValue() ) );
			if ( object.isOrthographicCamera ) object.updateProjectionMatrix();

		}

		if ( object.far !== undefined && Math.abs( object.far - objectFar.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'far', objectFar.getValue() ) );
			if ( object.isOrthographicCamera ) object.updateProjectionMatrix();

		}

		if ( object.intensity !== undefined && Math.abs( object.intensity - objectIntensity.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'intensity', objectIntensity.getValue() ) );

		}

		if ( object.color !== undefined && object.color.getHex() !== objectColor.getHexValue() ) {

			editor.execute( new SetColorCommand( editor, object, 'color', objectColor.getHexValue() ) );

		}

		if ( object.groundColor !== undefined && object.groundColor.getHex() !== objectGroundColor.getHexValue() ) {

			editor.execute( new SetColorCommand( editor, object, 'groundColor', objectGroundColor.getHexValue() ) );

		}

		if ( object.distance !== undefined && Math.abs( object.distance - objectDistance.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'distance', objectDistance.getValue() ) );

		}

		if ( object.angle !== undefined && Math.abs( object.angle - objectAngle.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'angle', objectAngle.getValue() ) );

		}

		if ( object.penumbra !== undefined && Math.abs( object.penumbra - objectPenumbra.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'penumbra', objectPenumbra.getValue() ) );

		}

		if ( object.decay !== undefined && Math.abs( object.decay - objectDecay.getValue() ) >= 0.01 ) {

			editor.execute( new SetValueCommand( editor, object, 'decay', objectDecay.getValue() ) );

		}

		if ( object.visible !== objectVisible.getValue() ) {

			editor.execute( new SetValueCommand( editor, object, 'visible', objectVisible.getValue() ) );

		}

		const currentShowDimensions = ! object.userData || object.userData.showDimensions !== false;
		if ( currentShowDimensions !== objectDimensions.getValue() ) {

			const userData = JSON.parse( JSON.stringify( object.userData || {} ) );
			userData.showDimensions = objectDimensions.getValue();
			editor.execute( new SetValueCommand( editor, object, 'userData', userData ) );
			editor.signals.viewportRedrawRequested.dispatch();

		}

		if ( object.frustumCulled !== objectFrustumCulled.getValue() ) {

			editor.execute( new SetValueCommand( editor, object, 'frustumCulled', objectFrustumCulled.getValue() ) );

		}

		if ( object.renderOrder !== objectRenderOrder.getValue() ) {

			editor.execute( new SetValueCommand( editor, object, 'renderOrder', objectRenderOrder.getValue() ) );

		}

		if ( object.castShadow !== undefined && object.castShadow !== objectCastShadow.getValue() ) {

			editor.execute( new SetValueCommand( editor, object, 'castShadow', objectCastShadow.getValue() ) );

		}

		if ( object.receiveShadow !== objectReceiveShadow.getValue() ) {

			if ( object.material !== undefined ) object.material.needsUpdate = true;
			editor.execute( new SetValueCommand( editor, object, 'receiveShadow', objectReceiveShadow.getValue() ) );

		}

		if ( object.shadow !== undefined ) {

			if ( object.shadow.intensity !== objectShadowIntensity.getValue() ) editor.execute( new SetShadowValueCommand( editor, object, 'intensity', objectShadowIntensity.getValue() ) );
			if ( object.shadow.bias !== objectShadowBias.getValue() ) editor.execute( new SetShadowValueCommand( editor, object, 'bias', objectShadowBias.getValue() ) );
			if ( object.shadow.normalBias !== objectShadowNormalBias.getValue() ) editor.execute( new SetShadowValueCommand( editor, object, 'normalBias', objectShadowNormalBias.getValue() ) );
			if ( object.shadow.radius !== objectShadowRadius.getValue() ) editor.execute( new SetShadowValueCommand( editor, object, 'radius', objectShadowRadius.getValue() ) );

		}

		if ( isPictureType( object ) ) {

			const selectedSorting = parseInt( objectSorting.getValue(), 10 ) || 0;
			const currentSorting = object.userData && object.userData.sortingOrder !== undefined ? Number( object.userData.sortingOrder ) : 0;
			if ( currentSorting !== selectedSorting ) {

				const userData = JSON.parse( JSON.stringify( object.userData || {} ) );
				userData.sortingOrder = selectedSorting;
				object.renderOrder = 0 - userData.sortingOrder;
				editor.execute( new SetValueCommand( editor, object, 'userData', userData ) );
				editor.signals.objectChanged.dispatch( object );

			}

		}

		if ( isMediaType( object ) ) {

			const currentLoop = !! ( object.userData && object.userData.loop );
			if ( currentLoop !== objectLoop.getValue() ) {

				const userData = JSON.parse( JSON.stringify( object.userData || {} ) );
				userData.loop = objectLoop.getValue();
				editor.execute( new SetValueCommand( editor, object, 'userData', userData ) );

			}

			const player = mediaPreviewPlayers.get( object.uuid );
			if ( player ) player.element.loop = objectLoop.getValue();

		}

	}

	function updateRows( object ) {

		cleanupLegacyTransformArtifacts( container );

		objectTypeRow.setDisplay( '' );
		objectNameRow.setDisplay( '' );
		objectPrototypeDataRow.setDisplay( isPrototypeType( object ) ? '' : 'none' );
		objectTransformAxisHeaderRow.setDisplay( '' );
		objectPositionRow.setDisplay( '' );
		objectUUIDRow.setDisplay( '' );
		objectResetRow.setDisplay( 'none' );
		objectResetRow.dom.style.display = 'none';
		hideTransformActions();

		const isSceneEntity = editor.type && editor.type.toLowerCase() === 'verse' && object && object.userData && object.userData.meta_id != null;
		objectEditEntityButton.setDisplay( isSceneEntity ? 'inline-flex' : 'none' );
		objectUUIDRow.setDisplay( 'none' );

		const properties = {
			fov: objectFovRow,
			left: objectLeftRow,
			right: objectRightRow,
			top: objectTopRow,
			bottom: objectBottomRow,
			near: objectNearRow,
			far: objectFarRow,
			intensity: objectIntensityRow,
			color: objectColorRow,
			groundColor: objectGroundColorRow,
			distance: objectDistanceRow,
			angle: objectAngleRow,
			penumbra: objectPenumbraRow,
			decay: objectDecayRow,
			castShadow: objectShadowRow,
			receiveShadow: objectShadowRow,
			shadow: [ objectShadowIntensityRow, objectShadowBiasRow, objectShadowNormalBiasRow, objectShadowRadiusRow ]
		};

		for ( const property in properties ) {

			const uiElement = properties[ property ];

			if ( Array.isArray( uiElement ) ) {

				for ( let i = 0; i < uiElement.length; i ++ ) {

					uiElement[ i ].setDisplay( object[ property ] !== undefined ? '' : 'none' );

				}

			} else {

				uiElement.setDisplay( object[ property ] !== undefined ? '' : 'none' );

			}

		}

		objectLoopRow.setDisplay( isMediaType( object ) ? '' : 'none' );
		objectMediaPreviewRow.setDisplay( isMediaType( object ) ? '' : 'none' );
		objectMediaPreviewProgressRow.setDisplay( isMediaType( object ) ? '' : 'none' );
		updateAnimationPreviewUI( object );
		objectSortingRow.setDisplay( isPictureType( object ) ? '' : 'none' );
		objectInputSignalsRow.setDisplay( isSceneEntity ? '' : 'none' );
		objectOutputSignalsRow.setDisplay( isSceneEntity ? '' : 'none' );
		updatePictureScaleConstraint( object );
		if ( ! isSceneEntity ) hideSignalPopup();
		if ( activeMediaPreviewObject && activeMediaPreviewObject !== object ) stopMediaPreview( activeMediaPreviewObject );
		if ( activeAnimationPreviewObject && activeAnimationPreviewObject !== object ) stopAnimationPreview( activeAnimationPreviewObject );

		if ( object && object.type && typeof object.type === 'string' && object.type.toLowerCase() === 'module' ) {

			objectVisibleRow.setDisplay( 'none' );
			objectDimensionsRow.setDisplay( 'none' );

		} else {

			objectVisibleRow.setDisplay( '' );
			objectDimensionsRow.setDisplay( '' );

		}

		if ( object.isLight ) objectReceiveShadow.setDisplay( 'none' );
		if ( object.isAmbientLight || object.isHemisphereLight ) objectShadowRow.setDisplay( 'none' );

	}

	function updateTransformRows( object ) {

		if ( object.isLight || ( object.isObject3D && object.userData.targetInverse ) ) {

			objectTransformAxisHeaderRow.setDisplay( 'none' );
			objectRotationRow.setDisplay( 'none' );
			objectScaleRow.setDisplay( 'none' );
			objectResetRow.setDisplay( 'none' );
			objectResetRow.dom.style.display = 'none';
			hideTransformActions();

		} else {

			objectTransformAxisHeaderRow.setDisplay( '' );
			objectRotationRow.setDisplay( '' );
			objectScaleRow.setDisplay( '' );
			objectResetRow.setDisplay( 'none' );
			objectResetRow.dom.style.display = 'none';
			clearTransformHoverArtifacts();
			requestAnimationFrame( function () {

				updateBorderPosition();
				showTransformActions();

			} );

		}

	}

	const mediaUvPanel = buildMediaUvPanel(editor,container.dom);
	signals.objectSelected.add( function ( object ) {

		if ( object !== null ) {

			const selectedObjects = editor.getSelectedObjects ? editor.getSelectedObjects() : [];
			if ( selectedObjects.length > 1 ) {

				container.setDisplay( 'none' );

			} else {

				container.setDisplay( 'block' );
				updateRows( object );
				updateUI( object );
				resetObjectPanelScroll( container );

			}

		} else {

			container.setDisplay( 'none' );
			hideTransformActions();
			hideSignalPopup();
			if ( activeMediaPreviewObject ) stopMediaPreview( activeMediaPreviewObject );
			if ( activeAnimationPreviewObject ) stopAnimationPreview( activeAnimationPreviewObject );

		}

	} );

	signals.objectChanged.add( function ( object ) {

		if ( object !== editor.selected ) return;
		updateUI( object );

	} );

	signals.refreshSidebarObject3D.add( function ( object ) {

		if ( object !== editor.selected ) return;
		updateUI( object );

	} );

	function updateUI( object ) {
		mediaUvPanel.update(object);

		objectType.setValue( getLocalizedObjectType( object, editor ) );
		objectUUID.setValue( object.uuid );
		objectName.setValue( sanitizeObjectName( object.name ) );
		objectPrototypeData.setValue( getPrototypeDataValue( object ) );

		objectPositionX.setValue( object.position.x );
		objectPositionY.setValue( object.position.y );
		objectPositionZ.setValue( object.position.z );

		objectRotationX.setValue( object.rotation.x * THREE.MathUtils.RAD2DEG );
		objectRotationY.setValue( object.rotation.y * THREE.MathUtils.RAD2DEG );
		objectRotationZ.setValue( object.rotation.z * THREE.MathUtils.RAD2DEG );

		objectScaleX.setValue( object.scale.x );
		objectScaleY.setValue( object.scale.y );
		objectScaleZ.setValue( isPictureType( object ) ? 1 : object.scale.z );
		updatePictureScaleConstraint( object );

		if ( isPictureType( object ) && Math.abs( object.scale.z - 1 ) >= 0.001 ) {

			editor.execute( new SetScaleCommand( editor, object, new THREE.Vector3( object.scale.x, object.scale.y, 1 ) ) );

		}

		if ( object.fov !== undefined ) objectFov.setValue( object.fov );
		if ( object.left !== undefined ) objectLeft.setValue( object.left );
		if ( object.right !== undefined ) objectRight.setValue( object.right );
		if ( object.top !== undefined ) objectTop.setValue( object.top );
		if ( object.bottom !== undefined ) objectBottom.setValue( object.bottom );
		if ( object.near !== undefined ) objectNear.setValue( object.near );
		if ( object.far !== undefined ) objectFar.setValue( object.far );
		if ( object.intensity !== undefined ) objectIntensity.setValue( object.intensity );
		if ( object.color !== undefined ) objectColor.setHexValue( object.color.getHexString() );
		if ( object.groundColor !== undefined ) objectGroundColor.setHexValue( object.groundColor.getHexString() );
		if ( object.distance !== undefined ) objectDistance.setValue( object.distance );
		if ( object.angle !== undefined ) objectAngle.setValue( object.angle );
		if ( object.penumbra !== undefined ) objectPenumbra.setValue( object.penumbra );
		if ( object.decay !== undefined ) objectDecay.setValue( object.decay );
		if ( object.castShadow !== undefined ) objectCastShadow.setValue( object.castShadow );
		if ( object.receiveShadow !== undefined ) objectReceiveShadow.setValue( object.receiveShadow );

		if ( object.shadow !== undefined ) {

			objectShadowIntensity.setValue( object.shadow.intensity );
			objectShadowBias.setValue( object.shadow.bias );
			objectShadowNormalBias.setValue( object.shadow.normalBias );
			objectShadowRadius.setValue( object.shadow.radius );

		}

		objectVisible.setValue( object.visible );
		objectDimensions.setValue( ! object.userData || object.userData.showDimensions !== false );
		objectFrustumCulled.setValue( object.frustumCulled );
		objectRenderOrder.setValue( object.renderOrder );

		try {

			const sortingVal = object.userData && object.userData.sortingOrder !== undefined ? object.userData.sortingOrder : 0;
			objectSorting.setValue( String( sortingVal ) );

		} catch ( error ) {

			objectSorting.setValue( '0' );

		}

		if ( isMediaType( object ) ) {

			objectLoop.setValue( !! ( object.userData && object.userData.loop ) );

		}

		const isSceneEntity = editor.type && editor.type.toLowerCase() === 'verse' && object && object.userData && object.userData.meta_id != null;
		if ( isSceneEntity ) {

			const metaEvents = getSceneEntitySignalGroups( object, editor );
			const inputs = Array.isArray( metaEvents && metaEvents.inputs ) ? metaEvents.inputs : [];
			const outputs = Array.isArray( metaEvents && metaEvents.outputs ) ? metaEvents.outputs : [];

			currentInputSignalLabels = getSignalLabelList( inputs );
			currentOutputSignalLabels = getSignalLabelList( outputs );
			objectInputSignalsControl.setLabel( getSignalPlaceholderLabel( strings, 'input' ) );
			objectOutputSignalsControl.setLabel( getSignalPlaceholderLabel( strings, 'output' ) );

		} else {

			currentInputSignalLabels = [];
			currentOutputSignalLabels = [];
			objectInputSignalsControl.setLabel( getSignalPlaceholderLabel( strings, 'input' ) );
			objectOutputSignalsControl.setLabel( getSignalPlaceholderLabel( strings, 'output' ) );
			hideSignalPopup();

		}

		updateMediaPreviewUI( object );
		subtitleSidebar.update( object );
		updateTransformRows( object );

	}

	signals.sceneGraphChanged.add( function () {

		if ( editor.selected !== null ) {

			updateUI( editor.selected );

		}

	} );

	return container;

}

export { SidebarObject };
