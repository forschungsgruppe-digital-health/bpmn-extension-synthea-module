// Read-only view of an opened DMN file: the decision table in a dialog. dmn-js is loaded only when
// the first table is opened.
const dialog = document.querySelector('#dmn-dialog');
const container = document.querySelector('#dmn-canvas');
let viewer = null;

export async function showDecision({ file, xml }, onError) {
  try {
    const [{ default: Viewer }] = await Promise.all([
      import('dmn-js/lib/Viewer'),
      import('dmn-js/dist/assets/diagram-js.css'),
      import('dmn-js/dist/assets/dmn-js-shared.css'),
      import('dmn-js/dist/assets/dmn-js-drd.css'),
      import('dmn-js/dist/assets/dmn-js-decision-table.css'),
      import('dmn-js/dist/assets/dmn-font/css/dmn.css')
    ]);
    viewer?.destroy();
    viewer = new Viewer({ container });
    document.querySelector('#dmn-name').textContent = file;
    dialog.showModal();
    await viewer.importXML(xml);
    const table = viewer.getViews().find((v) => v.type === 'decisionTable');
    if (table) await viewer.open(table);
  } catch (err) {
    console.error('failed to show the decision', err);
    dialog.close();
    onError(err);
  }
}

document.querySelector('#dmn-close').addEventListener('click', () => dialog.close());
