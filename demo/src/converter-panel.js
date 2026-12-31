// "Convert to Synthea" panel: runs the bpmn2gmf converter in the browser on the
// open diagram and shows the result as a graph, as JSON and as messages.
import { convert, fileBaseFor } from '../../extension/src/converter/convert.mjs';
import { explain } from '../../extension/src/converter/explanations.mjs';
import { renderGraph } from './gmf-graph.js';

const $ = (sel) => document.querySelector(sel);

const counted = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The line in the head of the panel.
 *
 * @param {object} states the states of the module, by name
 * @param {{ level: string }[]} messages
 */
export function summaryOf(states, messages) {
  const ofLevel = (level) => counted(messages.filter((m) => m.level === level).length, level);
  return [counted(Object.keys(states).length, 'state'), ofLevel('error'), ofLevel('warning'), ofLevel('note')].join(' · ');
}

/**
 * @param {object} opts
 * @param {() => Promise<string>} opts.getXml        XML of the diagram that is open now
 * @param {() => {file: string}|null} opts.getCurrent  the open file ({ file } is its path)
 * @param {() => {file: string, xml: string}[]} opts.getFiles  all files the user opened (submodules are called by the main one)
 */
export function initConverterPanel({ getXml, getCurrent, getFiles, onResult = () => {}, onError = () => {} }) {
  const panel = $('#converter-panel');
  const select = $('#cp-module');
  const body = $('#cp-body');
  const summary = $('#cp-summary');
  let result = null; // { modules, diagnostics }
  let tab = 'graph';
  let scale = 1;
  let graph = null;
  let opener = null; // what had the focus when the panel opened

  // The panel covers the diagram, the lists and the properties panel (<main>). While it is open they
  // take no focus and no key, and the focus is in the panel; closing gives it back to where it was.
  function open() {
    if (!panel.hidden) return;
    opener = document.activeElement;
    panel.style.top = `${$('.chrome').offsetHeight}px`;
    panel.hidden = false;
    $('main').setAttribute('inert', '');
    panel.focus();
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    $('main').removeAttribute('inert');
    if (opener?.isConnected) opener.focus();
    opener = null;
  }

  // Converts the open diagram together with the other opened files (the main pathway calls the
  // submodules). Runs only when asked for (the Convert button, the converter status, a "C" badge).
  async function compute() {
    const current = getCurrent();
    const xml = await getXml();
    const inputs = getFiles().map((f) => ({ path: f.file, xml: f.file === current.file ? xml : f.xml }));
    return convert(inputs);
  }

  async function run(openTab) {
    const current = getCurrent();
    if (!current) return;
    result = await compute();
    onResult(result.diagnostics, result.modules);
    const own = fileBaseFor(current.file);
    select.innerHTML = '';
    for (const m of result.modules) {
      const o = document.createElement('option');
      o.value = m.fileBase;
      o.textContent = `${m.path}${m.ok ? '' : '  (errors)'}`;
      select.appendChild(o);
    }
    select.value = result.modules.some((m) => m.fileBase === own) ? own : result.modules[0]?.fileBase ?? '';
    // A module with errors has no graph or JSON: open on the messages that say what is wrong.
    tab = openTab ?? (selected()?.ok === false ? 'messages' : 'graph');
    open(); // before the graph is drawn: fit() needs the size of the panel
    render();
  }

  const selected = () => result?.modules.find((m) => m.fileBase === select.value);
  const messagesOf = (m) => result.diagnostics.items.filter((i) => !i.module || i.module === m?.fileBase);

  function render() {
    const m = selected();
    const msgs = messagesOf(m);
    summary.textContent = m ? summaryOf(m.json.states, msgs) : 'nothing converted';
    document.querySelectorAll('#cp-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#cp-graph-tools').hidden = tab !== 'graph';
    body.innerHTML = '';
    if (!m) return;

    if (tab === 'graph') {
      if (!m.ok) {
        body.innerHTML = '<p class="cp-note">This module has errors and was not converted. See Messages.</p>';
        return;
      }
      graph = renderGraph(m.json);
      const holder = document.createElement('div');
      holder.className = 'cp-graph';
      holder.innerHTML = graph.svg;
      body.appendChild(holder);
      fit();
    } else if (tab === 'json') {
      const pre = document.createElement('pre');
      pre.className = 'cp-json';
      pre.textContent = m.ok ? JSON.stringify(m.json, null, 2) : 'This module has errors and was not converted. See Messages.';
      body.appendChild(pre);
    } else {
      // Grouped by code: one explanation per kind of message, then every place it occurs.
      const wrap = document.createElement('div');
      wrap.className = 'cp-messages';
      const groups = new Map();
      for (const i of msgs) groups.set(i.code, [...(groups.get(i.code) ?? []), i]);
      if (!groups.size) wrap.textContent = 'No messages.';
      for (const [code, items] of groups) {
        const info = explain(code);
        const sec = document.createElement('section');
        sec.className = items[0].level;
        const h = document.createElement('h3');
        h.textContent = `${items[0].level.toUpperCase()}  ${code}  (${items.length}x)`;
        sec.appendChild(h);
        if (info) {
          const dl = document.createElement('dl');
          for (const [k, label] of [['what', 'What happened'], ['why', 'What it means'], ['fix', 'What to do']]) {
            const dt = document.createElement('dt');
            dt.textContent = label;
            const dd = document.createElement('dd');
            dd.textContent = info[k];
            dl.append(dt, dd);
          }
          sec.appendChild(dl);
        }
        const ul = document.createElement('ul');
        for (const i of items) {
          const li = document.createElement('li');
          const where = [i.element, i.label && `"${i.label}"`].filter(Boolean).join(' ');
          li.textContent = `${where ? `[${where}] ` : ''}${i.message}`;
          ul.appendChild(li);
        }
        sec.appendChild(ul);
        wrap.appendChild(sec);
      }
      body.appendChild(wrap);
    }
  }

  function applyScale() {
    const svg = body.querySelector('svg');
    if (!svg || !graph) return;
    svg.setAttribute('width', graph.width * scale);
    svg.setAttribute('height', graph.height * scale);
  }
  function fit() {
    if (!graph) return;
    scale = Math.min(1, (body.clientWidth - 24) / graph.width) || 1;
    applyScale();
  }
  const zoom = (f) => {
    scale = Math.min(3, Math.max(0.1, scale * f));
    applyScale();
  };

  const runShowingErrors = (openTab) => run(openTab).catch((err) => {
    console.error('conversion failed', err);
    onError(err);
    open();
    body.textContent = `Conversion failed: ${err.message}`;
  });
  $('#convert').addEventListener('click', () => runShowingErrors());
  $('#cp-close').addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  $('#cp-tabs').addEventListener('click', (e) => {
    if (e.target.dataset.tab) { tab = e.target.dataset.tab; render(); }
  });
  select.addEventListener('change', () => {
    if (selected()?.ok === false) tab = 'messages';
    render();
  });
  $('#cp-zoom-in').addEventListener('click', () => zoom(1.25));
  $('#cp-zoom-out').addEventListener('click', () => zoom(0.8));
  $('#cp-fit').addEventListener('click', fit);
  $('#cp-download').addEventListener('click', () => {
    const m = selected();
    if (!m?.ok) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`${JSON.stringify(m.json, null, 2)}\n`], { type: 'application/json' }));
    link.download = `${m.fileBase}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  });

  return { show: runShowingErrors };
}
