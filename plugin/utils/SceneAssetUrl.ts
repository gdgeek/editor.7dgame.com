import { sceneAssetCdnEnabled } from './SceneAssetRuntimeConfig.js';

const PUBLIC_COS_OBJECT_ORIGIN =
	/^(?:https?:)?\/\/7dgame-public-1251022382\.cos\.ap-nanjing\.myqcloud\.com(?=\/)/i;
const SCENE_ASSET_CDN_ORIGIN = 'https://data.7dgame.com';
const COS_ORIGIN_QUERY_KEYS = new Set( [
	'q-signature', 'q-sign-algorithm', 'q-ak', 'x-cos-security-token', 'sign', 'token', 'authorization',
	'ci-process'
] );

export function resolveSceneAssetUrl( url: string, enabled = sceneAssetCdnEnabled ): string {

	if ( ! enabled || typeof url !== 'string' || ! PUBLIC_COS_OBJECT_ORIGIN.test( url ) ) return url;

	const { searchParams } = new URL( url, SCENE_ASSET_CDN_ORIGIN );
	for ( const key of searchParams.keys() ) {

		// Signed URLs and COS image/video processing need the original endpoint.
		if ( COS_ORIGIN_QUERY_KEYS.has( key.toLowerCase() ) ) return url;

	}

	// Keep encoded object keys and query parameters exactly as supplied.
	return url.replace( PUBLIC_COS_OBJECT_ORIGIN, SCENE_ASSET_CDN_ORIGIN );

}
