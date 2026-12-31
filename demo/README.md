# Modeling Playground (Demo)

An interactive [bpmn-js](https://bpmn.io) modeler for the Synthea extension — open a
diagram, select an element, edit its `synthea:` properties groups (e.g. `State type`,
`Encounter Context`), convert it to Synthea modules, and save the resulting `.bpmn`.

This is a **private, non-published** workspace (it is not in the npm package's
`files`). It exists to demonstrate and manually test the extension; the
deterministic checks in the repo root (`npm run validate`, `npm run xsd:ext`)
remain the source of truth for pass/fail.

## What It Wires Up

It instantiates a bpmn-js `Modeler` with the **real** repo artifacts — no copies:

- `moddleExtensions: { synthea: <descriptor> }` — `../extension/model/synthea.json`
- `additionalModules: [ …, syntheaModule ]` — `../extension/src/index.js` (the properties panel, the palette and menu filters, the modeling rules)
- your own diagrams — the modeler opens no diagram by itself. Open `.bpmn` or `.xml` files (BPMN XML), a whole folder or drop
  them on the page; the open files are listed on the left. Everything stays in the browser, nothing is
  uploaded (see [The Stored Session](#the-stored-session)). A main pathway whose call activities name other files
  (**Submodule reference**, the file name with `_` instead of `-`) needs those files open as well: open
  the folder. A file whose name is already open is loaded again; if that would
  drop unsaved changes, one question names the files, and "no" keeps them (`src/open-files.js`). The **Examples** menu opens the real files of `../examples/lung-cancer/`
  (loaded on demand); the Quickstart of the site offers them for download as well.

So whatever you change in `extension/` is reflected here on the next reload.

`npm run demo:build` builds the modeler as a static app. The GitHub Pages workflow builds it the same way, as one part of the whole site (`tools/build-site.mjs`, see below).

## The Stored Session

The open files of a tab are kept in `localStorage`, so that a reload or the next visit gives them back
(`src/session.js`). They are stored 0.8 seconds after a change, and at once when the page is left or goes to
the background.

- Each tab has a session of its own. A reload gives a tab its own files, and **Close all** forgets only
  the session of that tab.
- A new tab goes on with the session that was stored last among those no open tab holds. If every
  session is open in a tab, it starts empty.
- A duplicated tab starts with a copy.
- The ten sessions stored last are kept, and those of open tabs. If the storage of the browser is full,
  the sessions of closed tabs give way to the files of the open one, the oldest first. If that is not
  enough, or the storage is blocked, the modeler works without it.
- When the files do not fit, one message says that a reload loses the changes from now on, and the
  browser asks before a page with unsaved changes is left.

An open tab marks its session with a [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).
Browsers offer these only to pages from `https:` or `localhost`. When the modeler is opened over plain
`http:` from another computer, tabs do not know of each other: a new tab then goes on with the last session
even if another tab has it open, and the one that stores last wins.

## Problems While You Draw, and When You Convert

The lint runs live, so a mistake shows while you model it. The conversion runs only when you ask for
it. The two are shown apart:

- **Lint** (the same rules as `npm run lint:valid`, through `bpmn-js-bpmnlint`): an icon on the
  element and the count at the bottom of the canvas. This includes the converter's own checks, run
  before the conversion (rule `converter-errors`), and the checks of the values in the fields (time
  units, operators, ranges, code shapes). The rules are bundled for the browser from `.bpmnlintrc`
  into `extension/lint/lint-config.js` by `tools/pack-lint-config.mjs`, which `npm run dev` and `build` run first; after changing a rule,
  restart the dev server.
- **Converter** (`src/converter-panel.js`): runs when you press **Convert to Synthea** (or the
  converter status in the toolbar). A problem gets a dashed outline and a **C** badge on the element
  (the message on hover), and the toolbar shows the count; a click opens the Messages tab with an
  explanation of each code. The next change removes the result and the toolbar says
  "Converter: not run since the last change", so an old result is never taken for the current
  diagram. Unlike the lint this is the plain conversion together with the other opened files, so it
  also sees a missing sub-module.

Below the canvas, the list **Findings** holds what the lint reports on all elements, and the warnings
of the import. A click on a row selects its element. For a finding of the lint it also opens the field
to change in the properties panel, or the list **Problems** if the finding has no field of its own.
The list starts collapsed and comes from
[bpm-plus-diagnostics](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics), a
release candidate that only the demo uses (`src/diagnostics.js`). The version it uses, 0.1.0-rc.2, needs Node.js 24. On
Node.js 22 npm leaves it out, and the demo runs without the list. The messages of the converter are
not in it.

Both also show in the properties panel: the list **Problems** at the top of the group "Synthea"
lists what the lint and the last conversion found on the selected element, and a message that belongs
to one field appears under that field too (`extension/src/SyntheaDiagnostics.js`).

Red is an error, orange a warning. The decision is still the one from `npm run validate`.

The two slots are the whole mental model: **`moddleExtensions` is the data layer**
(parse/serialise — required: without it the `synthea:` data is kept on save, but the panel, the lint
and the converter do not see it) and
**`additionalModules` is the UI layer** (the editing controls — optional). See
[`../docs/concepts.md`](../docs/concepts.md).

> Which `synthea:` group appears on which BPMN element is decided in
> `../extension/src/properties-panel/groups/`; [`../docs/extension-matrix.md`](../docs/extension-matrix.md)
> lists it per state type.

## Run It

From the repo root (deps are installed once via the workspace):

```bash
npm ci             # installs this demo too (it is an npm workspace)
npm run demo       # vite dev server → http://localhost:5173/modeler/
```

Or from here: `npm run dev` / `npm run build` / `npm run preview`.

## Where It Can Run

- **Locally** — `npm run demo`.
- **Dev container / GitHub Codespaces** — `.devcontainer/` installs everything
  and auto-starts this server on a forwarded port (zero local setup). The preview
  opens on port 5173 once `npm ci` finishes; on a cold first boot it may be
  briefly unavailable while dependencies install.
- **Docker** — `docker compose up` in the repo root runs this dev server in a
  container; `http://localhost:5173/` leads to the modeler.
- **GitHub Pages** — `tools/build-site.mjs` builds the whole site: the overview and guides
  (`docs-site/`) at the root, this modeler under `modeler/` and the converter result under
  `modules/`. `.github/workflows/pages.yml` builds and checks it for every pull request, and
  publishes it on every push to `main`.

`npm run test:page -w demo` tests the built modeler in a browser
([Continuous Integration](../docs/continuous-integration.md#the-modeler-page-in-a-browser)).

> Static hosting is enough because bpmn-js runs entirely in the browser. The
> published bundle is public, so keep only abstract/synthetic diagrams here —
> never real data.
