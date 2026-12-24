---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions before publishing the synthea extension to npmjs.com or GitHub Packages. Use when preparing a release, editing package.json, or turning publishing on.
---

# Naming and publishing conventions

1. Run `npm run conventions`, `npm run versions` and `npm run test:consumer`.
2. Before a release, or before publishing is turned on, also run the publish check
   with the values the repository variables have or will have:

   ```sh
   npm run publish:check -- --npm <true|stage> --github-packages <true|false> --repository forschungsgruppe-digital-health/bpmn-extension-synthea-module --private false
   ```

3. Report every field these commands name.
4. Check by hand what they cannot see:

**Always**

- The name `@forschungsgruppe-digital-health/bpmn-extension-synthea-module`, the
  `exports` map and the `bin` are unchanged. A new name or a removed entry breaks the
  users of the package: ask first.
- `bpmn-js`, `diagram-js` and the properties panels are `peerDependencies`. A new
  runtime dependency needs a question first.
- The lint plugin `bpmnlint-plugin-synthea` stays `private`. Its rules ship in the
  package as `extension/lint/lint-config.js`: after a change to a rule, the converter
  or the descriptor, `npm run lint:pack` ran and the file is committed. The release
  packs without running a script, so a stale file would be published.
- A changed dependency comes with the `package-lock.json` that `npm install` wrote on
  the Node version in `.nvmrc`.
- `package.json` has no `prepare`, `prepack` or other script that npm runs at pack or
  publish time, and no `publishConfig` except `"access": "public"`.

**Before a release**

- The titles of the pull requests since the last release have the right type; a
  breaking change has a `!`. For a pull request from `dev` to `main`, the list in its
  description counts instead: it names every change. See `docs/releasing.md`.
- The changelog in the release pull request shows all of them, and its title names
  the version that was asked for, if one was (`--release-as`).

**Before publishing is turned on**

- Publishing is off until `NPM_PUBLISH` is `true` or `stage`, or
  `GITHUB_PACKAGES_PUBLISH` is `true`. Recommend a value only after the publish check
  passes with it. Never set a variable, a secret or an environment without an explicit
  request.
- `NPM_TOKEN` belongs into the environment `npm`, never into the secrets of the
  repository, and only for the first publish. The trusted publisher is added, and the
  token deleted, right before the next release.
- With the first staged version the name is taken on npmjs.com for good. A public
  package on GitHub Packages can never become private again. With `stage`, GitHub
  Packages does not wait for the approval on npmjs.com.
- `docs/publishing.md` has the steps in order. Follow them there.

**When you edit `release-please.yml`**

- Take the change from the template. Do not loosen the jobs that publish:
  `npm test` guards their layout.
- The package has no build step. One that needs it changes the `pack` job, the
  publish check and their tests together: ask first.

Report the exact field to change. Do not change a version and do not publish unless
asked.
