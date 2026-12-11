import { UIRow, UIHorizontalRule } from '../../../three.js/editor/js/libs/ui.js';

import { AddObjectCommand } from '../../../three.js/editor/js/commands/AddObjectCommand.js';
import { MetaFactory } from '../../mrpp/MetaFactory.js';
import { Builder } from '../../mrpp/Builder.js';
import { ResourceInitializationError, notifyUninitializedResource, prepareEntityResourceReferences, preparePickedResource } from '../../mrpp/ResourceInitialization.js';
import { ensureMetaSignalRegistry } from '../../mrpp/MetaSignalRegistry.js';
import type { MrppEditor } from '../../types/mrpp.js';

function injectMrppAddMenu( editor: MrppEditor, addMenuOptions: any ): void {

	const factory = new MetaFactory( editor );
	const builder = new Builder();
	const strings = editor.strings;

	// Expose resources globally so other modules can access them
	const resources = new Map();
	window.resources = resources;

	// Map of resource-type → UIRow for visibility toggling
	const resourceMenuItems = new Map();

	if ( editor.type.toLowerCase() === 'meta' ) {

		_injectMetaMode( editor, addMenuOptions, factory, builder, strings, resources, resourceMenuItems );

	} else if ( editor.type.toLowerCase() === 'verse' ) {

		_injectVerseMode( editor, addMenuOptions, factory, builder, strings, resources );

	}

}

// ── Meta mode ────────────────────────────────────────────────────────

function _injectMetaMode( editor: MrppEditor, options: any, factory: any, builder: any, strings: any, resources: Map<string, any>, resourceMenuItems: Map<string, any> ): void {

	// --- helpers ---
	const allResourceTypes = [ 'voxel', 'polygen', 'picture', 'video', 'audio', 'particle', 'phototype' ];
	let lastAvailableResourceTypes: any[] | null = Array.isArray( ( editor as any ).availableResourceTypes )
		? ( editor as any ).availableResourceTypes
		: null;

	const updateResourceMenuItems = function ( availableTypes: any ) {

		if ( ! availableTypes || ! Array.isArray( availableTypes ) ) return;
		if ( availableTypes.length === 0 ) {

			availableTypes = allResourceTypes;

		}

		lastAvailableResourceTypes = availableTypes;
		( editor as any ).availableResourceTypes = availableTypes;

		// Hide all resource menu items first
		resourceMenuItems.forEach( ( menuItem ) => {

			menuItem.dom.style.display = 'none';

		} );

		// Show available ones
		availableTypes.forEach( ( type: any ) => {

			const menuItem = resourceMenuItems.get( type );
			if ( menuItem ) {

				menuItem.dom.style.display = 'block';

			}

		} );

	};

	const requestAvailableResourceTypes = function () {

		editor.signals.messageSend.dispatch( {
			action: 'get-available-resource-types'
		} );

	};

	const ensureResourceMenuItems = function () {

		if ( lastAvailableResourceTypes ) {

			updateResourceMenuItems( lastAvailableResourceTypes );
			return;

		}

		requestAvailableResourceTypes();

	};

	const loadResource = async function ( picked: any ) {

		const data = preparePickedResource( editor, picked );
		if ( ! data ) return;

		// Save resource to local and global collections
		resources.set( data.id.toString(), data );

		if ( ! editor.data.resources ) editor.data.resources = [];

		// Update or add resource
		const existingIndex = editor.data.resources.findIndex( (resource: any) =>
			resource && resource.id == data.id
		);

		if ( existingIndex >= 0 ) {

			editor.data.resources[ existingIndex ] = data;

		} else {

			editor.data.resources.push( data );

		}

		// Create object from resource
		const raw = builder.resource( data );
		if ( raw ) {

			const node = await factory.building( raw, resources );
			if ( node ) {

				editor.execute( new AddObjectCommand( editor, node ) );

			}

		}

	};

	const loadResourceBatch = async function ( items: any ) {

		if ( ! Array.isArray( items ) || items.length === 0 ) return;

		for ( const item of items ) {

			if ( ! item ) continue;
			await loadResource( item );

		}

	};

	const loadPhototype = async function ( data: any ) {

		const node = await factory.building( builder.phototype( data ), resources );
		editor.execute( new AddObjectCommand( editor, node ) );
		console.log( '加载phototype:', data );

	};

	// --- signal handler ---

	editor.signals.messageReceive.add( async function ( params: any ) {

		switch ( params.action ) {

			case 'load-resource':
				if ( Array.isArray( params.data ) ) {

					await loadResourceBatch( params.data );

				} else if ( params.data && Array.isArray( params.data.resources ) ) {

					await loadResourceBatch( params.data.resources );

				} else if ( params.data ) {

					await loadResource( params.data );

				}

				break;

			case 'load-resources':
				if ( params.data && Array.isArray( params.data.resources ) ) {

					await loadResourceBatch( params.data.resources );

				} else if ( Array.isArray( params.data ) ) {

					await loadResourceBatch( params.data );

				}

				break;

			case 'available-resource-types':
				updateResourceMenuItems( params.data );
				break;

			case 'load-phototype':
				loadPhototype( params.data );
				break;

		}

	} );

	// --- menu items ---

	// Entity (Point)
	let option = new UIRow();
	option.setClass( 'option' );
	option.setTextContent( strings.getKey( 'menubar/add/point' ) );
	option.onClick( async function () {

		const node = await factory.building( builder.entity(), resources );
		editor.execute( new AddObjectCommand( editor, node ) );

	} );
	options.add( option );

	// Text
	option = new UIRow();
	option.setClass( 'option' );
	option.setTextContent( strings.getKey( 'menubar/add/text' ) );
	option.onClick( async function () {

		const node = await factory.building( builder.text(), resources );
		editor.execute( new AddObjectCommand( editor, node ) );

	} );
	options.add( option );

	// Resource-type menu items (hidden by default, shown via available-resource-types)
	const createResourceMenuItem = function ( resourceType: any ) {

		const menuItem = new UIRow();
		menuItem.setClass( 'option' );
		menuItem.setTextContent( strings.getKey( 'menubar/add/' + resourceType ) );
		menuItem.onClick( async function () {

			editor.signals.messageSend.dispatch( {
				action: 'load-resource',
				data: { type: resourceType }
			} );

		} );
		resourceMenuItems.set( resourceType, menuItem );
		return menuItem;

	};

	const allPossibleResourceTypes = [ '-', ...allResourceTypes.slice( 0, 6 ), '-', allResourceTypes[ 6 ] ];
	allPossibleResourceTypes.forEach( type => {

		if ( type === '-' ) {

			options.add( new UIHorizontalRule() );
			return;

		}

		const menuItem = createResourceMenuItem( type );
		menuItem.dom.style.display = 'none'; // hidden by default
		options.add( menuItem );

	} );

	const menuDom = options.dom && options.dom.parentElement;
	if ( menuDom ) {

		menuDom.addEventListener( 'mouseenter', ensureResourceMenuItems );
		menuDom.addEventListener( 'click', ensureResourceMenuItems );

	}

	// Request available resource types
	requestAvailableResourceTypes();

	// If editor already has available resource types, update immediately
	if ( ( editor as any ).availableResourceTypes ) {

		updateResourceMenuItems( ( editor as any ).availableResourceTypes );

	}

	window.setTimeout( ensureResourceMenuItems, 300 );
	window.setTimeout( function () {

		if ( lastAvailableResourceTypes ) return;
		updateResourceMenuItems( allResourceTypes );

	}, 1200 );

}

// ── Verse mode ───────────────────────────────────────────────────────

function _injectVerseMode( editor: MrppEditor, options: any, factory: any, builder: any, strings: any, resources: Map<string, any> ): void {

	// Signal handler for add-module
	editor.signals.messageReceive.add( async function ( params: any ) {

		if ( params.action === 'add-module' ) {

			const payload = params.data;
			const data = payload && payload.data;
			if (
				! data ||
				typeof data !== 'object' ||
				data.id == null ||
				! Object.prototype.hasOwnProperty.call( data, 'data' ) ||
				data.data === undefined
			) {

				console.warn( 'Cannot add module: invalid meta payload.', payload );
				editor.showNotification( strings.getKey( 'menubar/add/metaLoadFailure' ), true );
				return;

			}

			const signalRegistry = ensureMetaSignalRegistry( editor );
			const signalDefinition = signalRegistry.validate( data.events );
			if ( ! signalDefinition.ok || ! signalDefinition.value ) {

				console.warn( `Cannot add module meta_id=${ String( data.id ) }: ${ signalDefinition.reason }` );
				editor.showNotification( strings.getKey( 'menubar/add/metaLoadFailure' ), true );
				return;

			}

			const setup = payload.setup;
			const title = typeof payload.title === 'string' && payload.title.trim() !== ''
				? payload.title
				: String( data.title || data.name || 'Module' );

			if ( ! Array.isArray( data.resources ) ) {

				console.warn( `Cannot add module meta_id=${ String( data.id ) }: resources is missing.` );
				editor.showNotification( strings.getKey( 'menubar/add/metaLoadFailure' ), true );
				return;

			}

			const placementResources = new Map( resources );
			data.resources.forEach( (resource: any) => {

				if ( resource && resource.id != null ) placementResources.set( resource.id.toString(), resource );

			} );
			try { prepareEntityResourceReferences( data.data, placementResources ); } catch ( error ) {

				if ( ! ( error instanceof ResourceInitializationError ) ) throw error;
				notifyUninitializedResource( editor, error );
				return;

			}

			const node = factory.addModule( builder.module( data.id, title ) );

			node.userData.data = JSON.stringify( setup );
			node.userData.custom = data.custom;

			if ( data && data.data ) {

				await factory.readMeta( node, data.data, placementResources, editor );

			}

			await factory.addGizmo( node );
			const signalRegistration = signalRegistry.upsert( data.id, signalDefinition.value, false );
			if ( ! signalRegistration.ok ) {

				console.warn( `Cannot register signals for meta_id=${ String( data.id ) }: ${ signalRegistration.reason }` );
				editor.showNotification( strings.getKey( 'menubar/add/metaLoadFailure' ), true );
				return;

			}
			for ( const resource of data.resources ) {

				if ( resource?.id == null ) continue;
				const id = String( resource.id );
				resources.set( id, placementResources.get( id ) );

			}
			editor.execute( new AddObjectCommand( editor, node ) );

		}

	} );

	// Meta menu item (adds a meta scene to the verse)
	const option = new UIRow();
	option.setClass( 'option' );
	option.setTextContent( strings.getKey( 'menubar/add/meta' ) );
	option.onClick( async function () {

		editor.signals.messageSend.dispatch( {
			action: 'add-meta'
		} );

	} );
	options.add( option );

}

export { injectMrppAddMenu };
