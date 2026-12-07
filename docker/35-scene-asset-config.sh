#!/bin/sh
set -eu

enabled=false
if [ "${SCENE_ASSET_CDN_ENABLED:-false}" = true ]; then
    enabled=true
fi

printf 'export const sceneAssetCdnEnabled = %s;\n' "$enabled" \
    > /usr/share/nginx/html/plugin-dist/utils/SceneAssetRuntimeConfig.js
