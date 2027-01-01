# Changelog

## [0.3.0-rc.2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/compare/v0.3.0-rc.1...v0.3.0-rc.2) (2026-12-31)


### ⚠ BREAKING CHANGES

* require bpmn.io versions that install together ([#185](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/185))

### Features

* lead a finding to its field and describe the whole extension API ([#184](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/184)) ([177d257](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/177d257f3b715603ece5b475bfb90de0b8e3b1b4))


### Bug Fixes

* keep branch order and foreign data, correct help and messages ([#187](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/187)) ([177d257](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/177d257f3b715603ece5b475bfb90de0b8e3b1b4))
* make each edit in the properties panel one undo step ([#109](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/109)) ([177d257](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/177d257f3b715603ece5b475bfb90de0b8e3b1b4))
* require bpmn.io versions that install together ([#185](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/185)) ([177d257](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/177d257f3b715603ece5b475bfb90de0b8e3b1b4))


### Miscellaneous

* release 0.3.0-rc.2 ([177d257](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/177d257f3b715603ece5b475bfb90de0b8e3b1b4))

## [0.3.0-rc.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/compare/v0.2.2...v0.3.0-rc.1) (2026-12-26)


### ⚠ BREAKING CHANGES

* the package is now called @forschungsgruppe-digital-health/bpmn-extension-synthea-module. A project that uses it as a git or file dependency under the name bpmn-js-synthea-extension has to change the name in its package.json and in every import. The export paths, the namespace URI and the prefix are unchanged. Node.js 22 is supported from 22.12 on.

### Features

* add the converter-feedback module with the markers on the canvas ([e5f9e8d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e5f9e8d6797b718275e3382ce68b59ac710584af))
* add the converter-feedback module with the markers on the canvas ([c5410e3](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c5410e3ece7bafec24b5b81a3cabb9ff465bf5d6)), refs [#57](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/57)
* **demo:** list the findings of the live lint below the diagram ([e13055a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e13055a558c9da89846c12f2832bd9bd58a64353))
* publish as @forschungsgruppe-digital-health/bpmn-extension-synthea-module and release as the template does ([#67](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/67)) ([216fd87](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/216fd87f6e10c8afc6fb387f263159021e942975))
* write gmf_version into every converted module ([adbeac8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/adbeac8f729eef4c5ff375a5d802fd20e91a777d))
* write the Synthea version into every converted module ([0d1e9b0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0d1e9b042b13b609cea4db4bce7c56c3c072f052))


### Bug Fixes

* **converter:** reject duplicate and invalid module names, split Windows paths ([85e46c1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/85e46c175c6fc07d86c1422719e564d2f00787fe))
* **converter:** reject duplicate and invalid module names, split Windows paths ([248b1c4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/248b1c48a923450ace709fddd68f20a1c2cc62f8)), refs [#51](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/51)
* **converter:** reject numbers and time units Synthea cannot use ([6429396](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/64293966c3008064dcfd87f9f54bd9973b1809ef))
* **converter:** reject numbers and time units Synthea cannot use ([f9b72e7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/f9b72e746160aa5bcaf413bbacd404334a6d1577)), refs [#50](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/50)
* **converter:** report a boolean or number that would be read as another value ([c3b6ee6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c3b6ee6514ac9a58cbb971ef9bc252d23956a068))
* correct three links on the site ([64b482c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/64b482c317399cedd87ed77da533a8ddf85436f4))
* correct three links on the site ([22699f7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/22699f74debd289e27ce6ff25dd0f0e851d3639a))
* **demo:** ask before a file that is opened again replaces unsaved changes ([#95](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/95)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* **demo:** keep a stored session per browser tab, and store at once when the page is left ([#97](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/97)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* **demo:** keep every button of the converter panel in the window when it is narrow ([#98](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/98)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* **demo:** keep the toolbar buttons at full width and the version label on one line ([058755d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/058755dff8958e6d2549d2f72c3b3ecb78297d1d))
* **demo:** open other diagrams after a conversion with errors ([ff31b5f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/ff31b5f22af6fba58a46834f448ec003da9947e6))
* **demo:** open other diagrams after a conversion with errors ([68d61fa](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/68d61fa87663bc32a513fbd399d72e535d13fea5))
* keep the focus in a field of a sub-condition while the user types ([#91](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/91)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* keep what belongs to each enumeration value in tables checked against the descriptor ([#74](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/74)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* make converter, lint and panel agree on condition times and non-finite numbers ([d8d53f0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/d8d53f015bf4b6f35f099a0ad11be5be51cb5c7e))
* name a module after its file when the process has no name ([8b3a641](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/8b3a641e004025f711bee9e90a7d26bbc1097802))
* **panel:** remove the attribute when a number field is emptied, and test the panel in a real modeler ([#70](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/70)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* reject condition times, non-finite delays and close the gaps between converter, lint and panel ([0a4ae4f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0a4ae4f6afda2b74c79e92248c9ea26e83e999ca))
* remember the open sections of the properties panel per modeler ([#90](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/90)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* report a condition that lacks a field Synthea needs ([#96](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/96)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* report a problem of a state on its element, also without a name ([#100](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/100)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* say what the field "Encounter context" does ([#101](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/101)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))
* treat a number field with only spaces as emptied, and keep events off the border of an expanded sub-process ([#73](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/73)) ([621d326](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/621d32620fa619fbe5440675d078cc02d67475e7))


### Miscellaneous

* release 0.3.0-rc.1 ([6f548dc](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/6f548dc74d66ed8aed31cebd74390a402669fff5))

## [0.2.2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/compare/v0.2.1...v0.2.2) (2026-12-09)


### Features

* DMN decision tables for business rule tasks ([31f2ef7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/31f2ef7cced7dee50a137fd7eea79472b1809cc8))
* more DMN tables, loaded by the main and anemia pathways ([bd592d2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bd592d2f4d31c7471e0e393d13133900db1949a2))


### Documentation

* add status and handover page ([fa0de99](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/fa0de99ed2f159a28727bb093a37e22563b370cb))
* name the three decision tables of the example ([8a5b5d2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/8a5b5d225c0d1b25b00af531ff1d62230be256b0))

## [0.2.1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/compare/v0.2.0...v0.2.1) (2026-12-02)


### Features

* ship the lint rules with the package as /lint ([0c9c50a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0c9c50ad5d0cb4a5531dda432e7b87280ed0ce34))


### Documentation

* arc42 chapters 1, 3, 6 and 7 ([e744fbe](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e744fbe3b4beca3d3307d0dbde4d4db3e561d174))
* arc42 chapters 2, 4, 8, 10 and 11 ([422406d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/422406dd2325ba9a8708028f25b0edfcc7753570))
* **arc42:** the deploy after validate can start late, it did not fail ([62048b8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/62048b8bf4ea97d764a4c2400b2ff35af9a3d31b))
* encounter classes and upstream comparison up to date ([0acb9d4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0acb9d42ce5b23f3cad1425ffa3a497c9a347a96))

## [0.2.0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/compare/v0.1.0...v0.2.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* derive Encounter scope from EncounterContext instead of drawing it (ADR-0003)

### Features

* a sub-process becomes a CallSubmodule and its content a module of its own; Value as and Probability as ([4c437aa](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4c437aa78f518464f7f50488ee09a5b06262d0be))
* a switch that hides the text annotations on the canvas ([3161e79](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/3161e79702d05652be6d0f79f5601d5300cc7342))
* add Counter/SetAttribute/AssignToAttribute config types ([2a0dd31](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/2a0dd3184bc048acb3733a0b943651b3f32bb504))
* add Delay/Guard/Wellness/Submodule/EncounterContext/EncounterReference config types ([5c3e072](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5c3e072c08cbc9334fb54ceae6c87a95c0d6c709))
* add Docker setup and CI jobs for the install and the image ([e15b61f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e15b61fafea338be26f91e729f42cf71db7e447c))
* add EncounterContext.reason, mirroring Synthea Encounter.reason ([46dd371](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/46dd371acca86fc3603c5bea59545d41684cf0d9))
* add initial BPMN prototype for Synthea lung cancer module ([c1be850](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c1be8505f69159db9975c46a6b1e473f0376bacd))
* add lung cancer clinical pathway BPMN modules ([5c71ca7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5c71ca7378751bd4b272adc33e07c9d32dfec020))
* add pathway selector to demo, exposing all five real BPMN files ([0dc576a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0dc576ade8157622b1047aea4d384c77ff387d36))
* add ReferencedByAttributeConfig, the AssignToAttribute counterpart ([be4db30](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/be4db30fd6206d98461f53866d2e39d62d24b2da))
* add Synthea moddle extension (Probability, StateType, Condition) ([5228977](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/522897781829743f6e46111303b53441bfd629a7))
* annotate the anemia submodule with synthea: state types ([924b506](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/924b5062701ac770db27b8d2585533bc572b9137))
* bpmn2gmf converter, validation and docs for the lung cancer pathway ([1fcae0c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/1fcae0cd062e246c6a19d193a7e7dfcc83310a8a))
* **bpmn2gmf:** fold conditional branches into probability gateways as complex_transition ([8684a8b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/8684a8b7befcc939fbe6c5057f0e040f254d044f))
* check alternatives and ignored configs, clear what no longer applies in the panel ([03386d4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/03386d44f97b2636b8f36ac31fa58ebf2b6c9f43))
* close the open points of the panel, the matrix and the sub-process ([5f33de0](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5f33de0b766517d2e6f274bd58bb4ce13dae1b35))
* codes, code-based conditions and clinical states in bpmn2gmf (phase 2) ([86e4dc5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/86e4dc5cd1d5b3551e991100bc7eb297c3e2cb5d))
* compare every state and transition with upstream and fix the deviations it found ([61d7037](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/61d703772db88d5d93309d5afa53ae7e3e5413d4))
* **condition:** full Synthea condition vocabulary + combinators ([bf64708](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bf6470810db8a75669300d940ea4ffc37cf953db))
* convert parallel and inclusive gateways, link events and documentation-only elements ([3ce02a6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/3ce02a6c08827c87ac3cf84dcfff79245de5ee16))
* converter in the demo and on Pages, unique names and default flows in the models ([5b7f82a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5b7f82a9bbb2070ffb70c13909b4e560580624f5))
* **converter:** order checks on the generated modules (Level 1) ([a1e487b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a1e487bb3a1f7cca2b47bbc1aa271c1bca4b3a0a))
* **demo:** add an Examples menu that opens the real lung cancer pathway on demand ([c3e0c1e](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c3e0c1ea2259b0255d8d67e184664dde9197a523))
* **demo:** add an overview landing page and move the modeler to modeler/ ([c6bdb0d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c6bdb0d7599a26fe1c2c8a928e676bb2fde0e446))
* **demo:** add New button to start a blank diagram ([a1e85f2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a1e85f2b85b2aff4d47d1a7aa4661306929bead7))
* **demo:** convert only when asked; the lint stays live ([bd682ae](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bd682ae546e18f4b535612b805b9aa7172008de3))
* **demo:** open your own files and folders in the modeler, styled like the docs site ([16bafb8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/16bafb8a302c310b5bdb85e64f8cad37cdb66ce1))
* derive Encounter scope from EncounterContext instead of drawing it (ADR-0003) ([2a2a391](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/2a2a391807778cdbd4effe29c727e508e89459bd))
* **docs:** publish the guides as a Starlight site, like the medical-terminology extension ([a9af7e1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a9af7e1751f5de06ddcaf92b7c04cb7526951268))
* **encounter:** add encounterClass to EncounterContext (SYN-25) ([4f37097](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4f3709772ef2d8d801b25a546485220c33a55834))
* **encounter:** tag Anemia_Encounter and Consult_Referral encounters ([f8659c5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/f8659c54c3e8206b4f598cff8ed0544b1eb7e045))
* **encounter:** tag Diagnosis Encounters I-IV in the main pathway ([37be7f7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/37be7f7d574f35af443ce8ffeb62353d9d369213))
* **encounter:** tag SCLC Treatment Encounter in treatment submodule ([d114eef](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/d114eef7810594703bf7e47da5ed055c3d3fe25e))
* fields Synthea requires in the extension, filled in the lung-cancer models ([05b2af7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/05b2af74123c6dec7a5f5f18979164ebe64ffa54))
* keep the clinical codes on synthea:stateTypeConfig ([b089f6c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/b089f6c709ecad4c9c6af28e966ed34b3b5e7a4c))
* **lint:** add referenced-by-attribute-matches-assign rule (SYN-24) ([02eb620](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/02eb620e654222e2dde21f1de916650d1fbe20a8))
* **lint:** add SYN-26 attribute-name-lower-snake-case rule; document unit values ([dd16a1b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/dd16a1b53e7cba1058e35316667fb54938bacdf1))
* **lung-cancer:** add missing CarePlanStart state to treatment submodule ([2e9b513](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/2e9b5132e87ba1d4a7f602676a25bfb81c328c3f))
* **lung-cancer:** fhirmap and term in the form of the real packages ([57aa9ed](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/57aa9ed6d07bf07bd0d9159ad0bed6a879a11458))
* **lung-cancer:** map the two Pain_Vital observations ([bf92104](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bf92104e9574a47cb9cb160f7b42470df8c529f5))
* make the package installable as a file-based dependency ([0874259](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0874259e1da3844e05a42709c53e9a14a361247f))
* matrix of the synthea: types, panel and menus offer only what the converter accepts ([1cdd3ca](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/1cdd3caed9ad9b3c60708816db3fb7367f0968e1))
* offer only what Synthea can use in the modeler; start events get Initial; mark wrong and missing entries in the panel ([5773442](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5773442a2b5ad33fe0bd40fa33a9e3ecdf923308))
* **panel:** extend dynamic field visibility to Delay and Encounter Context ([a961aad](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a961aad854b835ad4941e930924ef57f89aaf86f))
* readable diagrams without overlaps or broken words ([6e94ff5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/6e94ff5e22a14fc1038bc711a8fec15324088867))
* run in real Synthea and match upstream's behavior ([569e1de](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/569e1deae3e48fe8176c04a16b62767a901ab3c3))
* script and Docker service to generate a FHIR test data set ([79d802d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/79d802db0c7e6b787297ca149087916abfb54813))
* **set-attribute:** add value field to SetAttributeConfig ([ac0c532](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/ac0c532d50d454b15878645809bedcac4262b6ad))
* show the lint and converter problems in the properties panel ([b22a6c2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/b22a6c2b8d3b8667058a3e2ac70039953785cce2))
* **tools:** add bpmn2gmf converter (phase 1) with lint rule SYN-27 and schema fixes ([fdcf35d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/fdcf35df4d9e2faf606fb78c0922ad8d33b858f2))
* **tools:** add cross-file attribute usage report ([bd6209a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bd6209a0cc636e817c6b529b4a20ef39414b2a52))
* **tools:** bpmn2gmf encounter synthesis (phase 3) ([79f6a27](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/79f6a272ed5dbae1c1c923723986d1ceb700fbd6))
* **tools:** bpmn2gmf phase 5 with gateway fusion and comparison with upstream ([cb06d70](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/cb06d70f90e9e6f6b136cf45564479ac1f367414))
* treat .xml like .bpmn in the modeler and in the module name ([d371b38](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/d371b38e8a181ee25ce79e141cb3a0790d6cbc6c))
* Vaccine, allergy, supply list, vital sign, prescription and encounter fields ([a3cc4ab](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a3cc4abf12d92a640dd5194ed40b6cc93fee170c))
* validate the diagram before the conversion, live in the modeler ([c319cb6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c319cb6779101bd720e9b093f68f6c3b3cf6141f))
* **validation:** JSON Schema for Synthea modules, generated from required-fields ([9564a20](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/9564a20b58c0be540f094f15977fbe83c351a5fe))


### Bug Fixes

* add missing EXACT value to DelayDistributionKind enum ([aabcccf](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/aabcccf696532d664ecf065dc500046f6ee267c4))
* **anemia:** untag convergent states instead of forcing one encounterId ([9a47c0b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/9a47c0b56706da018cd7657195d7faa605a9fbf8))
* backfill missing synthea: config elements in the real lung-cancer path ([e02a207](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e02a20774d91050ee8a5ac6e7337130de1263c00))
* **ci:** match the new modeler page title in the Docker smoke check ([aca94a4](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/aca94a473a2302ddc161bff49067dc6dc11853b0))
* **ci:** wait for the modeler at /modeler/ and update the documented URLs ([5cd7520](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5cd752034e354cd5778ea538e6b7e8f2d6e62a9b))
* DelayConfig cannot represent RANGE/GAUSSIAN/UNIFORM delays ([154632e](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/154632e595c2e51c993248d1c0b1ed35e4cc57e9))
* **demo:** clear the unsaved mark when every change is undone ([e77083b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e77083b28765695ffb4a41c95a7e5a0949003d51))
* **demo:** keep the diagram and properties panel in the light palette; correct the timer steps in the Quickstart and the modeling guide ([04dc127](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/04dc12787a98ee43b2a05fe8d4d0c14a90a8908a))
* **demo:** no dead links under vite dev or Docker; stack the panels on phones; tidy the error toast ([3305e05](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/3305e0520c8b3ee7ed004e2601d5296a1b07ab60))
* **demo:** send the bare address and /modeler to /modeler/ in the dev server, preview and Docker ([84c3991](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/84c39918be6b6473c712d18224c8dcdc875fa722))
* **docs:** add the extension API pages to the documentation site ([80a71d2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/80a71d22bde31d2950b865b94bf1414b5be5cefa))
* don't count probabilityAttribute flows as unfixed in probability-sum-valid ([6147698](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/6147698a4676c6cde95ef37b744d311e83bf0477))
* drop redundant "(synthea)" suffix from properties-panel group labels ([99bf537](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/99bf5376ee111ae7b0f9e8d955a4fae7222a67dd))
* keep the version out of the generated type reference ([6075168](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/60751682d77153df96cdb57eafa7ed2991206979))
* **lung-cancer:** attribute names, built-in allowlist and gateway conditions ([4a74975](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4a749758d2c16d56c7a9a8e2e76be8e8e1c288fe))
* **lung-cancer:** restore the original positions of the notes and connections ([cf5d5d7](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/cf5d5d7ac2454efe181db172870883c4591b4f82))
* make demo viewport fit robust against layout timing ([9193b72](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/9193b728d526d0322049b7ccb78ce88bfc662c6f))
* mark a default sequence flow at every XOR gateway split ([32f0cb8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/32f0cb81b26f2f9f442b995c4d1afe9a5056c436))
* model submodule invocations as callActivity, not subProcess ([f04eec1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/f04eec1aed7c737a3e41d7c2f474ef16e6964072))
* pair the treatment path's 3 real MedicationOrder/MedicationEnd states ([1ec7fe2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/1ec7fe2a534a4de4124ec5c354e0161bbd954e01))
* **panel:** show Encounter Reference for Task-modeled ConditionOnset/AllergyOnset ([c00a2ab](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c00a2abd1b0a5ddc8002a680cce36daa5443cbcd))
* point convert:site to examples/lung-cancer ([4e96ba2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4e96ba2d6a3dae883ff82ec24041c1e37263180e))
* record the checked-out commit on the converter result page ([af25aa6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/af25aa68590c633c77b0116ab90e6beedd16a944))
* remove dead Encounter/EncounterEnd entries from state-type-fhirmap-consistent ([5fde07b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5fde07b686c8a2dc2c0dfe65473230fb6782a2c6))
* repair the demo build and a zoom-timing runtime error ([c4e964e](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c4e964e7e761f2058635415b424524149e7fd2b6))
* write the descriptor in the format Release Please uses, so a release changes only its version ([4968445](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4968445b3e5ffa143d856d7e54052b03b67cfc6b))


### Documentation

* add a collapsed Project & help group (contributing, issues, releases, ADRs) ([1c00a6a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/1c00a6adabc8fe5e0cdb934c06f493a8c9dd3950))
* add a quick start with screenshots and field descriptions in the properties panel ([4e45071](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/4e450716c713a555ed5d2defdf7fbf62f2b4a46c))
* add ADRs for Encounter modeling, fix stale synthea: attribute references ([a9c3044](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a9c30443a9a388637c583fec1dc568494c759a94))
* add and refine the task-oriented modeling guide ([0adc336](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/0adc336a7b79b8889d4ef24dcadecda779a0f6ca))
* add BPMN-to-Synthea conversion rules reference ([a3e4b87](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a3e4b8757542c7480a32e19c1718673a91fa9640))
* add overviews of the converter, the validator and the lint rules ([01db6ac](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/01db6ac9280af149a649a6b5bd46be3b6fab27ac))
* add the Apache-2.0 license text and Synthea's notice for the upstream test modules ([7473c71](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/7473c71a22481d9593203075a3bd978af3c09275))
* add the extension API page and a generated type reference ([c8f43b5](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c8f43b531fe1f4c5a524d90f13c1d47a17798988))
* align conversion rules with fhirmap:/term: namespaces and structured conditions ([c302515](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c30251592dfc9e544928d298b98deffac66e993a))
* align the implementation docs with the converter ([5cc01d2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5cc01d2ec15094cffda3b87dc5114ad93e719dd7))
* arc42 architecture index and the building block view ([f38e679](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/f38e67929d5ee0e4164413a9df5de5fe68821d05))
* clone dev instead of the deleted feat/bpmn2gmf branch ([57424e6](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/57424e69b9507d943b9cb9cadfd831ce616c3571))
* close the gaps two newcomer test runs found in the modeling guide ([db43c1a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/db43c1a115576d43e69abcd659829cab9d55be1b)), closes [#17](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/17)
* correct stale and contradicting statements ([49c418c](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/49c418cb0dbe592d2792c40302dbdcbcb24fc4fe))
* correct the converter overview against the code ([c328496](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/c3284960105da23a3a5f1692bc15e9f4678d8dc0))
* correct the remaining guides, ADR-0001, the conformance skill and the devcontainer ([04309dd](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/04309ddcb42a5398e0656f970ff046fa190d811a))
* correct the type count in the extension matrix and the npm note in CONTRIBUTING ([da71657](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/da71657121fca4491ba2ea29a28ebe3c4054875a))
* correct two stale/inaccurate open points ([7d9f33d](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/7d9f33dfd4db1c0b64aa840d80b9bcc46beaa983))
* correct type, enum and lint rule counts in the README ([32034b1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/32034b14475f47f1f4503045bb0fa7e7ecfe2b2c))
* declare BPMN conformance class for the real lung-cancer pathway ([e700444](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e7004440ab23279e3774112de64c0e18fc7fac88))
* describe the extension folder and the repository as they are now ([fd50f6e](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/fd50f6e58004f83fb114196c044dbb4cc64f84ce))
* document the negate/Not bridging contract, fix stale references ([392bb0a](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/392bb0ad00086e533784254dbab30333f0ed74b1))
* draw the runtime data-flow diagram as an SVG instead of Mermaid ([19ef260](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/19ef260899486778ff91ad60e131b671e8bee76f))
* extension matrix, quick start, README. ([5773442](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5773442a2b5ad33fe0bd40fa33a9e3ecdf923308))
* flag submodule path values as unconfirmed placeholders ([1ebb8c2](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/1ebb8c22a0de794e430f08ec5b10067048b386c4))
* JSDoc for the extension and the converter, and a check that keeps it ([13e76a9](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/13e76a91296b37459b5924c7da81b10abae17442))
* link the GitHub Pages preview in the README ([5f725ad](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/5f725ad1eb0da7bed92f9d1eb1580c1cb1f005aa))
* mark ADR-0003 accepted, fix remaining stale references and demo text ([a298d21](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/a298d21877ae89c0aa3d4937601c0a028c2d56e6))
* new quick start screenshots of the current modeler ([07fd576](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/07fd576a4b2dfa054517855d94f8e8a1e9d01236))
* new screenshots of the modeler for the quick start ([cc9300f](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/cc9300fa1d7401103b30d84e2c23311d764a6b02))
* note that targetEncounter's value convention is undecided ([94e36ee](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/94e36ee539be8e1a154971e9ab326416eb012b07))
* one place per topic, the README links to it ([bd3d34b](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/bd3d34b382e4245e02484aa645deb7f17a9ec061))
* order the site as a learning path and add basics, quickstart and glossary ([71b4fc8](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/71b4fc82ab1096a90b420e017f489251cfe03cd5))
* remove leftover template text and stale comments in code and metadata ([e024be1](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e024be14dcbcce75a6ee1de65458a4ce4722e081))
* replace the template README, add funding, citation and the license holder, set the package metadata ([2eb6216](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/2eb6216e7ca6a6b48ab295b2ad522cae8e4cac2d))
* required fields checked against the wiki, README and guide brought up to date ([7023fcb](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/7023fcbbc3a08dc3c364d8c4fb088536f271dbff))
* synthea.md becomes Synthea in depth, without the MiHUB working notes ([e41f711](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e41f711aa3ff3fce9710d4cb47bf40020cb29379))
* update the README quick start for the new modeler (Examples menu, Save .bpmn) ([e8f3d92](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/e8f3d92af5d6608b9cfbca82d33e82ef4795a2ba))
* **validator:** restructure the overview, say which checks of Kramer et al. were taken over ([b413dcf](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/commit/b413dcf0b66ae3facba532e15be71198e4186061))
