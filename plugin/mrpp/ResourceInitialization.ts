import type { MrppEditor } from '../types/mrpp.js';
import type { Object3D } from 'three';

type Resource = Record<string, unknown>;

const asObject = ( value: unknown ): Resource | null =>

	typeof value === 'object' && value !== null && ! Array.isArray( value ) ? value as Resource : null;

const readObject = ( value: unknown ): Resource | null => {

	if ( typeof value !== 'string' ) return asObject( value );
	try { return asObject( JSON.parse( value ) ); } catch { return null; }

};

const finite = ( value: unknown ): value is number => typeof value === 'number' && Number.isFinite( value );
const positive = ( value: unknown ): value is number => finite( value ) && value > 0;
const pixelDimension = ( value: unknown ): boolean =>
	positive( value ) && Number.isInteger( value ) && value <= 2_147_483_647;

const vector = ( value: unknown ): number[] | null => {

	const point = asObject( value );
	if ( ! point ) return null;
	const coordinates = [ point.x, point.y, point.z ];
	return coordinates.every( finite ) ? coordinates : null;

};

const validMetadata = ( type: string, info: Resource ): boolean => {

	if ( type === 'audio' ) return positive( info.length );
	if ( type === 'polygen' || type === 'voxel' ) {

		const size = vector( info.size );
		const center = vector( info.center );
		if ( ! size || ! center || size.some( n => n < 0 ) || ! size.some( n => n > 0 ) ) return false;
		// Yii2 serializes missing legacy model metadata with these placeholder values.
		return type === 'voxel' || ! ( size.every( n => n === 1 ) && center.every( n => n === 0 ) &&
			info.faces === 0 && Array.isArray( info.anim ) && info.anim.length === 0 );

	}

	const size = asObject( info.size );
	return Boolean( size && pixelDimension( size.x ) && pixelDimension( size.y ) &&
		( type !== 'video' || positive( info.length ) ) );

};

const metadataTypes = new Set( [ 'picture', 'video', 'audio', 'polygen', 'voxel' ] );
const legacyReferenceFields = new Map( [
	[ 'picture', 'picture' ], [ 'video', 'video' ], [ 'sound', 'sound' ],
	[ 'polygen', 'polygen' ], [ 'voxel', 'voxel' ], [ 'imagetarget', 'picture' ]
] );

export class ResourceInitializationError extends TypeError {

	constructor( readonly resourceName: string ) {

		super( `${ resourceName } 缺少有效的初始化信息，请重新处理或替换素材。` );

	}

}

export function prepareResourceForPlacement<T extends Resource>( resource: T ): T {

	const type = typeof resource.type === 'string' ? resource.type.toLowerCase() : '';
	if ( ! metadataTypes.has( type ) ) return resource;
	const info = readObject( resource.info );
	if ( ! info || ! validMetadata( type, info ) ) {

		throw new ResourceInitializationError( String( resource.name || resource.id || type ) );

	}

	// The existing node loaders consume the API's JSON string representation.
	return typeof resource.info === 'string' ? resource : { ...resource, info: JSON.stringify( info ) };

}

export function preparePickedResource<T extends Resource>( editor: MrppEditor, resource: T ): T | null {

	try { return prepareResourceForPlacement( resource ); } catch ( error ) {

		if ( ! ( error instanceof ResourceInitializationError ) ) throw error;
		notifyUninitializedResource( editor, error );
		return null;

	}

}

export function notifyUninitializedResource( editor: MrppEditor, error: ResourceInitializationError ): void {

	editor.showNotification( `${ error.resourceName } · ${ editor.strings.getKey( 'menubar/add/resourceNotInitialized' ) }`, true );

}

function prepareResourceReference(
	type: unknown, parameters: Resource | null, resources: Map<string, Resource>, visited: Set<string>, requireBinding: boolean
): void {

	const nodeType = typeof type === 'string' ? type.toLowerCase() : '';
	const legacyField = legacyReferenceFields.get( nodeType );
	const legacyId = legacyField ? parameters?.[ legacyField ] : undefined;
	const id = nodeType === 'imagetarget' && ( ! parameters?.resource || parameters.resource === '0' )
		? legacyId : parameters?.resource ?? legacyId;
	if ( id == null && ! ( requireBinding && legacyField ) ) return;

	const numericId = typeof id === 'number' || typeof id === 'string' ? Number( id ) : NaN;
	const key = String( numericId );
	const resource = resources.get( key );
	if ( ! resource || ! Number.isSafeInteger( numericId ) || numericId <= 0 ) {

		throw new ResourceInitializationError( String( parameters?.name || id || type || '素材' ) );

	}
	if ( ! visited.has( key ) ) {

		resources.set( key, prepareResourceForPlacement( resource ) );
		visited.add( key );

	}

}

export function prepareEntityResourceReferences( data: unknown, resources: Map<string, Resource> ): void {

	const root = readObject( data );
	if ( ! root ) return;
	const stack = [ root ];
	const visited = new Set<string>();
	while ( stack.length ) {

		const node = stack.pop()!;
		prepareResourceReference( node.type, asObject( node.parameters ), resources, visited, true );
		const children = asObject( node.children );
		for ( const group of [ children?.entities, children?.addons ] ) {

			if ( ! Array.isArray( group ) ) continue;
			for ( const child of group ) {

				const item = asObject( child );
				if ( item ) stack.push( item );

			}

		}

	}

}

export function assertCopiedResourcesInitialized( editor: MrppEditor, objects: Object3D[] ): void {

	const resources = new Map<string, Resource>( typeof window !== 'undefined' ? window.resources : undefined );
	if ( Array.isArray( editor.data?.resources ) ) {

		for ( const resource of editor.data.resources ) {

			if ( resource?.id != null ) resources.set( String( resource.id ), resource );

		}

	}
	const definitions = new Map<string, unknown>();
	if ( Array.isArray( editor.data?.metas ) ) {

		for ( const meta of editor.data.metas ) {

			if ( meta?.id != null ) definitions.set( String( meta.id ), meta.data );

		}

	}
	const visited = new Set<string>();
	for ( const object of objects ) {

		object.traverse( node => {

			const parameters = asObject( node.userData );
			if ( parameters?.type ) prepareResourceReference( parameters.type, parameters, resources, visited, false );
			if ( node.type === 'Module' && parameters?.meta_id != null ) {

				const id = String( parameters.meta_id );
				prepareEntityResourceReferences( definitions.get( id ), resources );
				definitions.delete( id );

			}

		} );

	}

}

export function canDuplicateResources( editor: MrppEditor, objects: Object3D[] ): boolean {

	try { assertCopiedResourcesInitialized( editor, objects ); } catch ( error ) {

		if ( ! ( error instanceof ResourceInitializationError ) ) throw error;
		notifyUninitializedResource( editor, error );
		return false;

	}
	return true;

}
