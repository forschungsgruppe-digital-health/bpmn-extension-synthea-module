# Quickstart: Your First Module

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

About ten minutes. You need a browser and nothing else: the [modeler](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/modeler/) of the published site runs everything locally in the page.

## 1. Open an Example

The modeler has no diagrams of its own: you open your files, which stay in your browser and are never uploaded. To follow this tutorial, open the **Examples** menu in the toolbar and choose **Anemia (submodule)**. The list on the left shows the diagram and the decision tables of the pathway, and the canvas shows the diagram: circles, boxes and diamonds connected by arrows. If you are not sure what they mean, read [Basics](basics.md) first.

**Try the lung cancer example** on the start screen opens all files of the pathway. Choose `anemia-submodule.bpmn` in the list.

![The modeler with the anemia pathway](images/quickstart-1-modeler.png)

You can also download the files (right-click, save link as). The anemia diagram needs two decision tables: save [anemia-submodule.bpmn](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/anemia-submodule.bpmn), [severe-anemia-probability.dmn](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/severe-anemia-probability.dmn) and [transfusion-needed.dmn](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/transfusion-needed.dmn), and open them together with **Open files…** or drag them onto the page. Without the tables, the conversion reports `DMN_DECISION_NOT_FOUND`. That is how you open your own files later. The example files also carry data of other extensions (`i18n:` for translated labels, `cp:` for clinical pathway data); the modeler and the converter ignore it.

The other files of the lung cancer pathway as downloads: [main pathway](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/synthea-lung-cancer.bpmn), [probabilities (decision table)](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/lung-cancer-probability.dmn), [treatment cycle](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/lung-cancer-treatment-submodule.bpmn) and [symptom check](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/examples/symptom-check-submodule.bpmn). The main pathway calls the three submodules, and the diagrams use the three decision tables, so open all files together: **Lung cancer pathway: all files** in the Examples menu does that, and for downloaded files put them all in one folder and use **Open folder…**.

## 2. Look at One Element

Click the task **Diagnosis: Anemia**. On the right, the **properties panel** shows what you can set. The group called **Synthea** is the new part. Its **State Type** says what the box becomes in Synthea, here `ConditionOnset`: the patient gets a diagnosis. The section **Code** holds the code system, the code and the display text of that diagnosis. Fields that are easy to get wrong have a short explanation under them.

![The Synthea group in the properties panel](images/quickstart-2-panel.png)

Further sections appear depending on the state type: for a box that sets an attribute, **Set Attribute** holds the attribute name and its value. Click a few other elements and watch the groups change. When nothing is selected, the panel shows the process; its section **Display** has the switch **Show text annotations**, which hides the notes next to the boxes (only on the screen; the file keeps them).

## 3. Change Something and Convert

Find the gateway **Additional B12 needed?** towards the right end of the diagram and click the flow named **10%** that leaves it: the section **Probability** holds its probability, 0.1. The numbers of all flows of one gateway must add up to 1.0. Change it to 0.5. While you work, the green **No Issues** at the bottom of the canvas turns into **1 Errors, 1 Warnings**, and the gateway gets a mark: move the pointer onto the mark to read that the probabilities now add up to 1.4. Set the value back to 0.1 (or press Ctrl/Cmd+Z), and **No Issues** returns.

Then press **Convert to Synthea** in the toolbar. A panel opens with the Synthea module the diagram becomes, in three tabs:

- **Graph**: the module as a state graph.
- **JSON**: the file Synthea runs. **Download JSON** saves it.
- **Messages**: problems and hints the converter found. Each message comes with an explanation and what to do.

![The converter result as a graph](images/quickstart-3-convert.png)

The conversion shows one note and, if only the anemia diagram and its tables are open, one warning. The warning says that the diagnosis comes right after `Initial`, so every patient would get it at birth. That is fine here: the anemia module only runs when the main pathway calls it, and with all files of the pathway open the warning does not appear. The note `DISTRIBUTION_REMAINDER` belongs to the gateway **Severe anemia?**: one of its branches takes its probability from an attribute, so the last branch gets the rest and its own number is not used. The conversion runs only when you press the button; after your next change the toolbar says it has not run since.

Your changes stay in your browser, and the modeler restores your files when you come back, as long as they fit into the storage of the browser (a few megabytes). If they do not fit, the modeler says so: save them with **Save .bpmn** before you reload. Each browser tab keeps files of its own. **Save .bpmn** (or Ctrl/Cmd+S) downloads your diagram; a dot next to a file name in the list marks unsaved changes. Closing such a file, or opening a file with the same name, asks first.

## 4. Draw a Tiny Pathway

Press **New** in the toolbar. You get the smallest complete module: a start event joined to an end event. The start event is the state `Initial`, the end event the state `Terminal`; there is nothing to configure, and the converter reports no problem. Now put a state in between:

1. Drag the double circle (intermediate event) from the palette on the left onto the arrow between the two events. It is inserted into the flow. Click the wrench next to it (**Change element**) and choose **Timer intermediate catch event**.
2. With the timer selected, open the group **Synthea**, then **Delay** in the properties panel: choose the shape **EXACT**, enter the value `3` and the unit `years`.
3. Press **Convert to Synthea**. The result has three states: `Initial`, your delay (3 years) and `Terminal`. On the JSON tab you see them as the file Synthea runs.

This is the smallest working module. More steps (conditions, branches, visits) follow the same pattern: one BPMN element, one state type, a few fields. The [modeling guide](modeling-guide.md) shows each of them.

## 5. On the Command Line, and in Synthea

**Save .bpmn** and put the file into a folder of its own: one folder is one pathway, and the files in it may call each other. You need Node.js, but no checkout of the repository:

```bash
npx @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc my-pathway --strict
```

This converts the folder and writes the modules to `out/modules`. [Your own pathway](converter-overview.md#your-own-pathway) has the options and shows how to run the modules in Synthea, which writes synthetic FHIR patients.

## Next

[Modeling Guide](modeling-guide.md): every kind of step, one section each. What the tool cannot do: [Limitations](limitations.md).
