// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

const DEFAULT_BASE = '/bpmn-extension-synthea-module';
const SITE_BASE = (process.env.DOCS_BASE_PATH || DEFAULT_BASE).replace(/\/$/, '');
const REPO = 'https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module';

/**
 * Prefix root-relative links written in Markdown with the site base.
 *
 * Astro rewrites links it generates, but not the ones you write yourself, so a link such as
 * `[guide](/modeling/modeling-guide/)` would resolve to the domain root and 404 with no build
 * error. Rewriting them here keeps the content base-agnostic: the guides are written as if the
 * site were at the root.
 */
function rehypeBaseLinks() {
  return (tree) => {
    const visit = (node) => {
      if (node.type === 'element' && node.properties) {
        for (const attribute of ['href', 'src']) {
          const value = node.properties[attribute];
          if (
            typeof value === 'string' &&
            value.startsWith('/') &&
            !value.startsWith('//') &&
            value !== SITE_BASE &&
            !value.startsWith(`${SITE_BASE}/`)
          ) {
            node.properties[attribute] = SITE_BASE + value;
          }
        }
      }
      for (const child of node.children || []) visit(child);
    };
    visit(tree);
  };
}

export default defineConfig({
  // Published under the repository path on GitHub Pages. The modeler (/modeler/) and the
  // converter result (/modules/) are built separately and copied next to this site by
  // tools/build-site.mjs.
  site: 'https://forschungsgruppe-digital-health.github.io',
  base: SITE_BASE,
  trailingSlash: 'always',
  markdown: { rehypePlugins: [rehypeBaseLinks] },

  integrations: [
    starlight({
      title: 'BPMN Extension for Synthea',
      favicon: '/favicon.svg',
      description: 'Model patient pathways in BPMN and convert them into Synthea modules.',
      lastUpdated: false,
      social: [{ icon: 'github', label: 'GitHub', href: REPO }],
      customCss: ['./src/styles/custom.css'],
      // The order is the learning path: Starlight's previous/next links follow it.
      sidebar: [
        { label: 'Overview', items: [{ label: 'What It Is and Who It Is For', link: '/' }] },
        {
          label: '1. Get Started',
          items: [
            { label: 'Basics: BPMN and Synthea', link: '/start/basics/' },
            { label: 'Quickstart: Your First Module', link: '/start/quickstart/' },
            { label: 'Glossary', link: '/start/glossary/' }
          ]
        },
        {
          label: '2. Model a Pathway',
          items: [
            { label: 'Modeling Guide', link: '/modeling/modeling-guide/' },
            { label: 'Which Type on Which Element', link: '/modeling/extension-matrix/' }
          ]
        },
        {
          label: '3. Check and Convert',
          items: [
            { label: 'Lint Rules', link: '/convert/lint-rules/' },
            { label: 'Converter Overview', link: '/convert/converter-overview/' },
            { label: 'Validator Overview', link: '/convert/validator-overview/' },
            { label: 'Conversion Rules', link: '/convert/implicit-rules/' },
            { label: 'Updating Synthea', link: '/convert/updating-synthea/' }
          ]
        },
        {
          label: '4. Background',
          items: [{ label: 'Synthea in Depth', link: '/background/synthea/' }]
        },
        {
          label: '5. For Developers',
          items: [
            { label: 'Start Here for Developers', link: '/developers/developer-guide/' },
            { label: 'Limitations', link: '/developers/limitations/' },
            { label: 'Concepts: How a BPMN Extension Works', link: '/developers/concepts/' },
            { label: 'Extension API', link: '/developers/extension-api/' },
            { label: 'Type Reference', link: '/developers/extension-api-types/' }
          ]
        },
        {
          label: 'Project & Help',
          collapsed: true,
          items: [
            { label: 'Contributing', link: '/project/contributing/' },
            { label: 'Status and Handover', link: '/project/status/' },
            { label: 'Report a Problem or Ask a Question', link: `${REPO}/issues` },
            { label: 'Releases and Changelog', link: `${REPO}/releases` },
            { label: 'Design Decisions (ADRs)', link: `${REPO}/tree/dev/docs/adr` }
          ]
        }
      ]
    })
  ]
});
