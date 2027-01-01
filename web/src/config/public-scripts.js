/* global __PUBLIC_SCRIPTS_VERSION__ */

/**
 * URL of a file in public/scripts, with the version that every other reference to
 * it carries in a production build. See scripts/version-public-scripts.mjs.
 */
export function publicScriptUrl(name) {
  const version = typeof __PUBLIC_SCRIPTS_VERSION__ === 'string' ? __PUBLIC_SCRIPTS_VERSION__ : '';
  return `/scripts/${name}${version ? `?v=${version}` : ''}`;
}
