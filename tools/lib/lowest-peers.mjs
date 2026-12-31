// The lowest version each range of `peerDependencies` allows, for
// `node tools/test-consumer.mjs --lowest`.
import semver from 'semver';

/**
 * @param {Record<string, string>} [peerDependencies] package name → range
 * @returns {Record<string, string>} package name → the lowest version of the range
 */
export function lowestPeers(peerDependencies = {}) {
  /** @type {Record<string, string>} */
  const lowest = {};
  for (const [name, range] of Object.entries(peerDependencies)) {
    const version = semver.validRange(range) ? semver.minVersion(range) : null;
    if (!version) {
      throw new Error(`peerDependencies: "${name}": "${range}" is not a range with a lowest version`);
    }
    lowest[name] = version.version;
  }
  return lowest;
}
