# Modeling Guide — Building a Pathway with the Extension

> **Synthea version:** built against Synthea v4.0.0. Other versions can behave differently; see [Updating Synthea](updating-synthea.md).

A practical, task-oriented guide for actually modeling a BPMN patient pathway
with this extension — not a conceptual introduction (see
[Synthea in Depth](synthea.md) for that) and not the exhaustive technical mapping
reference (see [Conversion Rules](implicit-rules.md) for that). This page
answers "I want to model X — which element, which `synthea:` group, which
fields?" Read top to bottom once, then use it as a lookup.

---

## 0. Setup

You need only a browser: open the [modeler](https://forschungsgruppe-digital-health.github.io/bpmn-extension-synthea-module/modeler/) of the published site, press
**New** or open a file (the [quickstart](quickstart.md) shows how). Everything
below is done by selecting an element on the canvas and filling in the
matching section of the group **Synthea** in the properties panel on the
right. Names in bold are the names in the panel. Names in code style are the
names in the XML. The panel is **dynamic**: many sections only show the fields
that are meaningful for the value you've already set (e.g. the **Condition
type** `Age` shows **Quantity** and **Unit** and hides the fields of an
attribute). If a field you expect isn't there, check whether a dropdown above
it needs to be set first.

**You need the XML only for a few lists.** The values of a lab report or of a
blood pressure are entered in the file; so are a second imaging series, care
plan activity, supply, allergy reaction or prescription instruction, of which
the panel shows one each, and more than three sub-conditions.
[Adding the Values in the XML](#adding-the-values-in-the-xml) shows the steps.

**Checking your work in the browser:** the modeler checks the diagram while
you edit (the same lint rules as on the command line) and marks wrong or
missing entries in the panel. **Convert to Synthea** shows the module and, on
the **Messages** tab, every problem the converter found, each with an
explanation. A diagram with no errors there converts.

**The XML behind the panel.** When you read or edit the XML yourself:

- The extension's namespace is
  `https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0`, its
  prefix `synthea`. Declare it on `definitions`:
  `xmlns:synthea="https://forschungsgruppe-digital-health.github.io/schema/synthea/1.0"`.
- This guide names the **types** of the model, which start with a capital
  letter (`synthea:StateTypeConfig`, `synthea:ConditionConfig`). In the XML
  the **element** starts with a small letter: `<synthea:stateTypeConfig>`,
  `<synthea:conditionConfig>`. Only the first letter changes. The
  [type reference](extension-api-types.md) lists every type with its fields.
- The example files write `bpmn2:task` where this guide writes `bpmn:task`.
  The prefix is only a name for the BPMN namespace; both are the same.
- The examples also carry `i18n:` (translated labels) and `cp:` (BPMN4CP
  clinical pathway data) from other extensions. The converter ignores them;
  you do not need them.

**Beyond the browser:** converting on the command line, many files at once,
and running the modules in Synthea are described in
[Your Own Pathway](converter-overview.md#your-own-pathway). A checkout of the
repository is set up in the [developer guide](developer-guide.md#2-set-up).

What the converter refuses or changes is listed in [Limitations](limitations.md).
If you start from an existing BPMN diagram that was not drawn for Synthea, read
[Bringing an Existing Diagram](#13-bringing-an-existing-diagram) first.

---

## 2. Start and End

- **Start event** → `Initial`. Nothing to configure — unambiguous. The generated
  state is always named `Initial` whatever the event's label says (Synthea
  requires that exact name), and a module needs exactly one start event.
- **End event** → defaults to `Terminal`. For a death outcome, choose the
  **State Type** `Death` (`stateType` of `synthea:StateTypeConfig`) and name the
  cause in the section **Referenced by Attribute**: under **Cause of death by**
  choose **Attribute set by an earlier state** and enter the attribute of the
  `ConditionOnset` that caused it (§8), or choose **Code of the cause
  (optional)** and fill in the section **Code**.
- **Death at a later point in time:** Synthea's `Death` can also *schedule* the
  death — the patient dies after a time span while the module goes on (the
  upstream lung cancer module does this for stage I–IV). Draw it as an
  ordinary element in the flow (a task or intermediate event, **not** an end
  event) with the **State Type** `Death` and fill in the section **Time until
  death**: **Value: exact or range** `RANGE` (or `EXACT`), the numbers and the
  **Unit of time** (`years`, `months`, …). The flow continues after it. Do not
  model this with a timer boundary event on a call activity — GMF has no
  boundary events and the converter rejects them.

### When Does the Module Start?

Synthea runs every module for every patient **from birth**: the start event is
reached on the day the patient is born. Whatever comes right after it happens
to a newborn. A pathway therefore usually **waits first**:

- **A Delay right after the start event** picks the age at which the pathway
  begins. The lung cancer pathway starts with a delay of `RANGE` 45–65 years
  (§3), then decides who gets the disease.
- **A Guard** (§4c) with an `Age` condition (e.g. `>= 18 years`) waits until
  the patient is old enough, then goes on.
- **A risk over the whole life** is a loop: delay (e.g. 1 year) → probability
  gateway → the "no" branch leads back to the delay. Each pass is one more
  chance.

Keep in mind that a decision is taken **once**, at the age the flow reaches
it. A probability gateway after a delay of 1–10 years gives the disease only
to children between 1 and 10; a later condition such as "adult?" is then never
true. The converter warns (`INITIAL_WITHOUT_WAIT`) when a state that records
something can run right after the start event without a Delay or Guard before
it. That is fine for a submodule (it starts when it is called) or a disease
that starts at birth on purpose.

---

## 3. Making the Patient Wait — `DelayConfig`

**Element:** Intermediate event with a **Timer** event definition (click the
event, click the wrench (**Change element**) and choose **Timer intermediate
catch event**; the properties panel then shows the BPMN "Timer" group — this alone
is the unambiguous signal that the state is `Delay`, nothing else needs a timer).

**Section Delay:** choose the **Delay shape** `EXACT` or `RANGE`, then enter
the **Delay value** and the **Delay unit**. For `RANGE`, also enter **Delay
value, high**, which is only shown then. (XML: `delayShape`, `delayValue`,
`delayUnit`, `delayValueHigh`.)

```xml
<synthea:delayConfig delayShape="RANGE" delayValue="21" delayValueHigh="28" delayUnit="days" />
```

`RANGE` draws evenly between the two values. It is the only shape besides
`EXACT`: Synthea's `distribution` syntax for a delay (Gaussian, exponential)
is not modeled.

---

## 4. Branching

Four different mechanisms, pick based on what actually decides the branch:
a probability (4a), a condition (4b), waiting for a condition (4c) or a
decision table (4d).

**Every branch of an exclusive gateway needs one of 4a/4b.** A flow name such
as "Gender = F" or "28%" is only a label — the converter reads
`synthea:conditionConfig` (4b) or `synthea:probabilityConfig` (4a), never the
text. At most one outgoing flow may omit both (the BPMN default flow, or the
branch that receives the probability remainder). Lint rule SYN-27
(`gateway-branches-require-condition-or-probability`) warns about gateways
that break this.

On a **probability** gateway the branch without a value receives the
remainder. You may also mark it as the default flow; that changes nothing. On
a **condition** gateway the branch without a condition must be the default
flow (lint rule SYN-35, see 4c).

An **inclusive** gateway is different: each branch is decided on its own, so none, some or all
of them can happen, and there is no fallback or remainder branch. Every outgoing flow needs its
own condition or probability (lint rule `inclusive-branches-require-condition-or-probability`).
Inclusive and parallel gateways must form a block with their join; the rules are under
[Gateway patterns](#13-bringing-an-existing-diagram) in §13.

**Joining branches again:** draw an exclusive gateway with several incoming
flows and one outgoing flow, or let the flows end directly on the next
element. Both are fine. A joining gateway needs no configuration; it becomes a
`Simple` state that only passes the patient on. One gateway may also join and
split at once, e.g. the decision a loop leads back to (§2, "A risk over the
whole life"): several flows in, the branches with their probabilities or
conditions out.

### 4a. By Fixed or Dynamic Probability — `ProbabilityConfig`

**Element:** a sequence flow leaving an exclusive or inclusive gateway (the
probability lives on the flow, not the gateway itself). At an exclusive
gateway the numbers must sum to 1.0 (lint rule `probability-sum-valid`). At an
inclusive gateway each branch has its own. At a parallel gateway a probability
is the error `PARALLEL_BRANCH_CONFIG`.

**Section Probability:** choose under **Probability as** (`probabilityKind`)

- **Fixed number**, and enter the **Probability (0.0 - 1.0)** (`probability`), or
- **Value of a patient attribute**, and enter the **Attribute that holds the
  probability** (`probabilityAttribute`) and the **Default probability**
  (`probabilityDefault`; required, an attribute without a default is an
  error). The weight is then read from the patient at run time.

In hand-written XML you can leave `probabilityKind` (`FIXED` or `ATTRIBUTE`)
out: the converter takes it from the field that is set.

```xml
<bpmn:sequenceFlow id="Flow_Yes" sourceRef="Gateway_Risk" targetRef="Task_Onset">
  <bpmn:extensionElements>
    <synthea:probabilityConfig probability="0.1" />
  </bpmn:extensionElements>
</bpmn:sequenceFlow>
```

**The order of the flows matters when the weights come from attributes.**
Synthea gives whatever the other branches leave to the **last** branch. With
fixed numbers that sums up to 1.0 and the order is irrelevant; with attributes
the sum is only known at run time. So the branch whose probability *is* the
attribute (e.g. "lung cancer", `probability_of_lung_cancer`) must come
**before** the catch-all branch ("no lung cancer"). Put it the other way round
and the attribute is silently ignored: the first branch takes its default, the
event branch takes the remainder, and every patient gets the default risk. The
order is the order of the sequence flows in the file. The converter prints a
note (`DISTRIBUTION_REMAINDER`) when the last branch has a probability of its own,
because Synthea never uses that value: it names the branch that receives the
remainder and the value that is not used. Leave the value off the last branch to
make it the remainder by design.

### 4b. By a Structured Condition — `Condition` / `ConditionConfig`

**Element:** a sequence flow.

**Section Condition:** choose the **Condition type** (`conditionType`, a
dropdown of all 20 Synthea `condition_type` values) and fill in the fields
that appear — the panel only shows those of the chosen type:

| **Condition type** | Fields shown (XML attribute) | Notes |
|---|---|---|
| `Attribute` | **Attribute name** (`attribute`), **Operator** (`operator`), **Value** (`value`) | The general case — compares a named patient attribute. To test whether it is set at all use the operator `is nil` / `is not nil` **without a value**; `== nil` compares with the *text* "nil" and makes Synthea throw for an attribute that holds a diagnosis or medication (the converter rejects it) |
| `Gender` | **Gender** (`gender`) | `M` or `F` |
| `Race` | **Race** (`race`) | `White`, `Native`, `Hispanic`, `Black`, `Asian` or `Other`, written exactly so |
| `Socioeconomic Status` | **Category** (`category`) | `High`, `Middle` or `Low` |
| `Age` | **Quantity** (`quantity`), **Unit** (`unit`), **Operator** | |
| `Date` | **Year** (`year`), **Month** (`month`), **Operator** | Only year/month — Synthea's fuller day/hour/minute date object isn't modeled |
| `Symptom` | **Symptom name** (`symptom`), **Operator**, **Value** | |
| `Vital Sign` | **Vital sign name** (`vitalSign`), **Operator**, **Value** | |
| `Observation` | **Referenced attribute** (`referencedAttribute`) **or** **Code system** + **Code** + **Code display text** (`codeSystem`, `code`, `codeDisplay`), **Operator**, **Value** | Identifies the observation either by an attribute set by a prior state, or by its code (the usual case for a value measured in a lab panel, e.g. LOINC `20570-8` hematocrit). Use one of the two, never both; with a code, all three code fields are required. The most recent observation with that code is compared, and it must have been recorded before this check |
| `Active Condition` / `Active Medication` / `Active Allergy` / `Active CarePlan` | **Referenced attribute** **or** **Code system** + **Code** + **Code display text** | Same two ways — "is the thing referenced by this attribute / carrying this code currently active" |
| `PriorState` | **Prior state name** (`priorStateName`), **Since** (`since`), **Quantity**, **Unit** | **Quantity** and **Unit** here mean Synthea's `within: {quantity, unit}` — the *same* fields Age uses, different meaning by context |
| `True` / `False` | none | Constants, mainly for testing |

The converter and the lint report a condition without a field Synthea needs
(`CONDITION_INVALID`). Needed is every field in the table, except the value with
the operators `is nil` and `is not nil`, one of the two where the table says
**or**, one of year and month in a `Date`, and **Since**, **Quantity** and
**Unit** in a `PriorState`, which only limit how far back it looks. The
operator is `==`, `!=`, `<`, `>`, `<=` or `>=`.

**Negate (Not)** (`negate`, a checkbox, always present) inverts the whole
condition; the converter writes it as Synthea's `Not`.

In the XML the condition sits inside `synthea:conditionConfig` on the flow,
for example "age 18 or older":

```xml
<bpmn:sequenceFlow id="Flow_Adult" sourceRef="Gateway_Age" targetRef="Task_Next">
  <bpmn:extensionElements>
    <synthea:conditionConfig>
      <synthea:condition conditionType="Age" operator="&gt;=" quantity="18" unit="years" />
    </synthea:conditionConfig>
  </bpmn:extensionElements>
</bpmn:sequenceFlow>
```

Write `>` and `<` as `&gt;` and `&lt;` in the XML; the panel does that for you.

**Combining conditions — `And` / `Or` / `At Least` / `At Most`:** pick one of
these as **Condition type** and the sections **Sub-condition 1**,
**Sub-condition 2** and **Sub-condition 3** appear below. Each is a full
condition with a type of its own (same table as above) — e.g. `And` with
**Sub-condition 1** = `Age >= 45` and **Sub-condition 2** = `Gender == F`
models "age 45 or older AND female". `At Least`/`At Most` additionally need
**Minimum**/**Maximum** (`minimum`, `maximum`: how many of the sub-conditions
must/may hold). A message about a sub-condition starts with its number
(`Sub-condition 2 of "And": …`). The panel goes one level deep and up to
three sub-conditions — the schema itself has no such limit, but deeper or
wider nesting needs hand-edited XML.

### 4c. By Waiting Until a Condition Becomes True — `GuardConfig`

**Element:** an exclusive gateway (the panel and the converter accept `GuardConfig` only there).

**Section Guard:** the same **Condition type**, fields and table as 4b
(including the sub-conditions). The difference from 4b is *when* it is
checked: a Guard re-evaluates on every simulation tick until it passes — a
plain conditional flow checks once, when reached.

In the XML the condition sits inside `synthea:guardConfig` on the gateway (the
modeler writes the inner element as `synthea:condition`; `synthea:allow`, the
name of the field, is read as well):

```xml
<bpmn:exclusiveGateway id="Gateway_Adult" name="Adult (18+)?">
  <bpmn:extensionElements>
    <synthea:guardConfig>
      <synthea:condition conditionType="Age" operator="&gt;=" quantity="18" unit="years" />
    </synthea:guardConfig>
  </bpmn:extensionElements>
</bpmn:exclusiveGateway>
```

A gateway that branches on conditions (4b) needs a **default flow**, the flow
with no condition of its own: click the flow, then the wrench next to it
(**Change element**), and choose **Default flow**. In the XML this is the
attribute `default="FlowId"` of the gateway. Without it, the lint reports an
error (`exclusive-gateway-requires-default-flow`). If the flow without a
condition is not marked, the converter still treats it as the fallback and
warns (`TRANSITION_FALLBACK_NOT_DEFAULT`). If every flow has a condition,
Synthea goes to its default `Terminal` when none matches; the converter adds
nothing and reports the warning `TRANSITION_NO_FALLBACK`.

### 4d. By a Decision Table

**Element:** a business rule task. Add a task, click the wrench (**Change
element**) and choose **Business rule task**.

**Section Decision (DMN):** enter the **Decision id** (`decisionRef` of
`synthea:decisionConfig`), the id of the decision in a `.dmn` file. Open the
`.dmn` file along with the diagram (**Open files…** or **Open folder…**), then
convert. Each rule of the table sets the attribute its output names, and a
later condition (4b) can branch on that attribute.

The modeler shows a table but cannot change it. Create it with a DMN editor,
for example [demo.bpmn.io/dmn](https://demo.bpmn.io/dmn). What a table may contain and how it is
translated is in [Decision Tables (DMN)](implicit-rules.md#decision-tables-dmn).

---

## 5. Changing the Simulated Patient

**`SetAttributeConfig`** (task or intermediate event with the **State Type**
`SetAttribute`) → section **Set Attribute**: the **Attribute name** (`attribute`) and the choice
**Value as** (`valueKind`), which decides which fields follow (the fields of
the other choices are cleared when the choice changes):
- **Fixed value** → **Value** (`value`): a number, true/false or text (the plain Synthea case);
- **Copy of another attribute** → **Attribute to copy the value from**
  (`valueAttribute`) — e.g. a hospice reason that always is the patient's lung
  cancer diagnosis, whatever `ConditionOnset` stored it (the attribute must
  have been assigned by an earlier state, see §8);
- **Drawn from a distribution** → **Distribution** (`distribution`), a value
  drawn per patient: `EXACT` (**Value**), `UNIFORM` (**Lowest value**,
  **Highest value**), `GAUSSIAN` (**Mean**, **Standard deviation**, optional
  **Minimum** and **Maximum**) or `EXPONENTIAL` (**Mean**), optionally with
  **Round to a whole number** (`distributionRound`). The upstream lung cancer
  module draws the length of stay this way (exponential, mean 3, rounded) — a
  fixed `3` would give every patient the same stay.

A leftover field of another choice is an error; with no value at all the
attribute is set to `null`. Synthea's `valueCode`, `range` and `expression`
aren't modeled.

**`CounterConfig`** (task or intermediate event with the **State Type**
`Counter`) → section **Counter**: **Attribute name** (`attribute`), **Action** (`action`:
`increment` or `decrement`) and **Amount** (`amount`, 1 if left blank).

Neither produces a FHIR record — they're pure simulation bookkeeping.

---

## 6. Modeling a Clinical Event

**Element:** usually a `Task` (also valid: Intermediate Event for
`ConditionOnset`/`ConditionEnd`/`AllergyOnset`/`AllergyEnd` — both element
choices are equally correct, the real lung-cancer pathway actually uses Task
for all of these). Which of the 20 clinical state types applies
(`Procedure`, `Observation`, `MedicationOrder`, `ImagingStudy`, `CarePlanStart`,
`Device`, `SupplyList`, …) is chosen under **State Type** (`stateType`) —
don't rely on inferring it from the element's name. (The full list has 29
values; the other 9 — `Initial`/`Terminal`/`Simple`/`Guard`/`Delay`/`SetAttribute`/
`Counter`/`CallSubmodule`/`Physiology` — are control states covered
elsewhere in this guide, not clinical events.)

**Allergies:** Synthea requires two fields on `AllergyOnset`, in the section
**Allergy**: the **Allergy type** (`allergyType`: `allergy` or `intolerance`)
and the **Category** (`category`: `medication`, `food` or `environment`). The
section **Reaction** holds one reaction: the **SNOMED code of the reaction**,
the **Display text of the reaction** and the probability of each severity,
**Probability: no reaction**, **Probability: mild**, **Probability: moderate**
and **Probability: severe** (`severityNone`, `severityMild`,
`severityModerate`, `severitySevere`). Synthea uses these as weights, so fill
in **Probability: no reaction** for the share without the reaction. Further
reactions are `synthea:allergyReaction` elements in the XML. None of the lung
cancer files uses an allergy.

**Add, where applicable:**
- The clinical **code** of the state (SNOMED for most conditions/procedures,
  RxNorm for medications, LOINC for observations): section **Code**, right
  below **State Type** — **Code system**, **Code** and **Display text**
  (`codeSystem`, `code` and `codeDisplay` of `synthea:stateTypeConfig`). Synthea
  needs the code (a `ConditionOnset` without one stops the simulation). One code
  per state. In the panel the system is a dropdown; in the XML it is the URI:

  | System | `codeSystem` in the XML | Typical use |
  |---|---|---|
  | SNOMED CT | `http://snomed.info/sct` | conditions, procedures, encounters |
  | LOINC | `http://loinc.org` | observations, lab panels |
  | RxNorm | `http://www.nlm.nih.gov/research/umls/rxnorm` | medications |
  | CVX | `http://hl7.org/fhir/sid/cvx` | vaccines |

  The panel offers these four for a state. The codes themselves come from the
  terminology (e.g. the SNOMED CT browser, RxNav for RxNorm, the LOINC search)
  or from an existing Synthea module for the same disease.
- For `ConditionOnset`/`AllergyOnset` specifically: **Assign to Attribute** if
  a later state needs to reference this exact instance (see §8), and
  **Encounter Reference** if the diagnosis should only be formally recorded at
  a *future* encounter rather than immediately (§10).

---

### Fields Synthea Requires on Some Clinical States

| State type | Panel section | What goes in |
|---|---|---|
| `Observation` | **Observation** + **Value** | **Observation category** (HL7: `vital-signs`, `laboratory`, …); **Value: exact or range** (`valueShape`), **Value** (`value`) and, for `RANGE`, **Highest value** (`valueHigh`), between which the simulation draws; **Unit** (e.g. `{score}`, `mg/dL`) and optional **Decimals** |
| `MultiObservation` | **Observation** + **Report Observations** (XML) | **Observation category**, the panel's LOINC code (section **Code**) and at least one contained value as `synthea:reportObservation` — see below |
| `ImagingStudy` | **Imaging Series** | one series: **Body site code** and **Body site display text** (`bodySiteCode`, `bodySiteDisplay`), **Modality code** (DICOM, e.g. `CT`) and **Modality display text** (`modalityCode`, `modalityDisplay`), **Image title** (`instanceTitle`), **SOP class code** and **SOP class display text** (`sopClassCode`, `sopClassDisplay`), optional **Min. number of instances** and **Max. number of instances** (`minInstances`, `maxInstances`). More series can be added in the XML (`synthea:imagingStudySeries`, repeatable) |
| `Vaccine` | **Code** + **Vaccine** | the CVX code of the vaccine in **Code**; **Series** (`series`), the dose number, is optional |
| `SupplyList` | **Supply** | one supply: **Quantity** (`quantity`, at least 1), **SNOMED code of the supply** and **Display text of the supply**. More supplies are `synthea:supplyItem` elements in the XML |
| `VitalSign` | **Vital Sign** + **Value** | **Vital sign** (`vitalSign`), the name of a Synthea vital sign such as `Systolic Blood Pressure`, and in section **Value**: **Value: exact or range**, **Value** and, for `RANGE`, **Highest value**, with the **Unit**. It only sets the value in the patient (§7) |

The code of the state itself is the section **Code** (see above).

#### Lab Panels — `DiagnosticReport` with Contained Observations

A lab **panel** that bundles many single values (blood count, metabolic panel,
urinalysis) is Synthea's `DiagnosticReport`: one state for the report, with
its single observations *inside* it. Choose the **State Type**
`DiagnosticReport` and enter the panel's LOINC code (section **Code**). The
single values are a list in the XML; the section **Report Observations** only
shows them.

#### Adding the Values in the XML

1. Set the state type and the code in the panel and press **Save .bpmn**.
2. Open the file in a text editor and search for the name of the task.
3. Put one `<synthea:reportObservation … />` per value before the closing
   `extensionElements` tag of this task.
4. Save the file and open it in the modeler again. **Report Observations** now
   lists the values.

```xml
<synthea:reportObservation code="718-7" codeDisplay="Hemoglobin [Mass/volume] in Blood"
    category="laboratory" unit="g/dL" valueShape="RANGE" value="10" valueHigh="11.9" />
```

Change or remove a value the same way. The other lists of §0 work alike: a
further `synthea:imagingStudySeries`, `synthea:carePlanActivity`,
`synthea:supplyItem`, `synthea:allergyReaction` or
`synthea:prescriptionInstruction` goes next to the one the panel wrote.

| Attribute | Meaning |
|---|---|
| `code`, `codeDisplay` | the LOINC code of this single value (the system is LOINC by definition) |
| `category` | HL7 observation category, usually `laboratory` |
| `unit` | e.g. `g/dL`, `%`, `{nominal}` |
| **exactly one** of the three below | |
| `valueShape` + `value` (+ `valueHigh`) | `EXACT`, or `RANGE` — the simulation draws a value between `value` and `valueHigh`; optional `decimals` |
| `valueCodeSystem`, `valueCode`, `valueCodeDisplay` | a *coded* value instead of a number, e.g. SNOMED "Cloudy urine (finding)" for an urinalysis |
| `vitalSign` | the name of a Synthea vital sign that supplies the number (e.g. `Glucose`) |

**The values are your decision — they cannot be derived from the panel's
LOINC code.** LOINC says *which* panel it is, but not which tests *your*
module includes, nor which values a simulated patient should get. In the
anemia module the "severe" blood count draws a hematocrit of 20–30 %, the
"routine" one 30–35 %, and the later hematocrit check (`Observation` condition
on LOINC `20570-8`) relies on exactly that difference. Take the ranges from
the Synthea module you are reproducing (as the lung cancer files do) or from
clinical reference ranges agreed with a clinician. A report without contained
observations is incomplete: the converter reports it, and `--strict` refuses
to write the module.

#### Several Values Measured Together — `MultiObservation`

A **blood pressure** is two values taken at once (systolic and diastolic).
Synthea records that as a `MultiObservation`: one state with the panel's LOINC
code and the single values inside, added like the values of a lab panel. It
needs the **Observation category** (section **Observation**) as well:

```xml
<bpmn:task id="Task_BP" name="Blood pressure">
  <bpmn:extensionElements>
    <synthea:stateTypeConfig stateType="MultiObservation" codeSystem="http://loinc.org"
        code="85354-9" codeDisplay="Blood pressure panel with all children optional" />
    <synthea:observationConfig category="vital-signs" />
    <synthea:reportObservation code="8480-6" codeDisplay="Systolic blood pressure"
        category="vital-signs" unit="mm[Hg]" valueShape="RANGE" value="140" valueHigh="180" decimals="0" />
    <synthea:reportObservation code="8462-4" codeDisplay="Diastolic blood pressure"
        category="vital-signs" unit="mm[Hg]" valueShape="RANGE" value="90" valueHigh="110" decimals="0" />
  </bpmn:extensionElements>
</bpmn:task>
```

The difference to a `DiagnosticReport`: a report is a document that *contains*
results (a lab panel); a `MultiObservation` is one measurement with several
parts. Like every observation it needs a visit (§9).

---

## 7. `VitalSign` / `Symptom` / `SetAttribute` / `Counter` Produce No FHIR Record

These four produce no FHIR record. Choose the **State Type** on the real
element (a task, usually) — a text annotation cannot carry it: the converter
ignores text annotations and the properties panel offers no sections on them.
The section **Display** of the process (click the empty canvas) has the switch
**Show text annotations**: it hides them on the canvas only, the file keeps
them.

A `Symptom` needs its **Symptom name** (section **Symptom**, `symptom` — the
label of the element is not parsed) and a severity: section **Value** with
`EXACT` or `RANGE` (Synthea scores symptoms on a scale; the simulation draws a
value from the range).

Synthea keeps **one value per symptom name** and adds the values of all symptoms up: a patient
goes to the emergency room when the sum exceeds 500 (primary care 300, urgent care 350). Two
states with the same name therefore overwrite each other instead of adding up. The real
`symptom_check` module uses this: its states are labelled "Bloody Cough", "Fever" and so on, but
nine of them have the symptom name `Cough`. To get the same behavior, set the name in the panel
and leave the label as you want to read it.

### Steps That Are Only Drawn — Documentation Only

A step that belongs in the drawing but not in the simulation (a hand-over, an
administrative step): tick **No Synthea state (documentation only)** in the
section **Documentation Only** of a task, an exclusive gateway or an
intermediate event. The element stays in the drawing and becomes no state: the
converter joins its incoming flows to its one outgoing flow (note
`DOCUMENTATION_ONLY`). It needs exactly one outgoing flow, and the panel hides
its other Synthea sections.

### Optional Fields That Still Change the Result

These fields are optional in Synthea, but they change what the simulation
does or writes:

- **`Procedure` duration** (section **Duration (optional)**, the same value fields as above, with a
  **Unit of time**): Synthea lets the procedure take this long. Without it, a daily treatment loop
  with radiation (0.5 to 4 hours) and a hearing test (30 minutes) is shorter than in the original
  module. An exact value becomes `low` = `high`.
- **`MedicationOrder` administered** (section **Medication**, checkbox **Administered during the
  encounter**, `administration`): the medication is given in the encounter, as chemotherapy is.
  Without it Synthea writes the order as a prescription for home ("community"); with it, as
  inpatient with a Medication resource.
- **`MedicationOrder` chronic** (section **Medication**, checkbox **Chronic medication**,
  `chronic`): a medication taken permanently. Synthea then plans wellness visits more often for
  the patient.
- **`MedicationOrder` prescription** (section **Prescription**): dosage, duration and refills.
  "One tablet twice a day for 4 weeks, 3 refills" is **Dosage: doses at a time** `1`, **Dosage:
  times per period** `2`, **Dosage: length of a period** `1`, **Dosage: unit of the period**
  `days`, **Duration: how long** `4`, **Duration: unit** `weeks` and **Refills** `3`. Fill in all
  four dosage fields or none, and both duration fields or none. **As needed** marks a medication
  without a schedule. One instruction (**SNOMED code of the instruction** and its display text)
  fits in the panel; more are `synthea:prescriptionInstruction` elements in the XML.
- **`CarePlanStart` activity** (section **Care Plan Activity**): **SNOMED code of the activity**
  and **Display text of the activity**. The panel shows one; add more as repeated
  `synthea:carePlanActivity` elements in the XML. Only the care plan resource changes,
  not the simulation.


---

## 8. Linking a Later State Back to an Earlier One — Assign / Referenced by Attribute

**Problem this solves:** "which medication is this actually discontinuing?"
— with several similar prescriptions in the same path, relying on plain
diagram order is ambiguous.

**How:** on the *start* state (e.g. `MedicationOrder`), section **Assign to
Attribute** → enter any attribute name under **Assign result to attribute**,
e.g. `chemotherapy_i_order`. On the *end* state (e.g. the matching
`MedicationEnd`), section **Referenced by Attribute** → under **Names the ended
entity by** choose **Attribute set by an earlier state** and enter the **same**
name under **Reference the attribute set by an earlier Assign to Attribute**. The other choice, **Code, or the nearest earlier start state**,
names the entity by its code instead, and the section **Code** reappears; the
panel clears the code when you pick the attribute and removes the reference
when you pick the code, because Synthea takes one of the two. That's the whole
mechanism — no ID reference, just a matching string on both ends.

```xml
<!-- start -->
<synthea:assignToAttributeConfig attribute="chemotherapy_i_order" />
<!-- end -->
<synthea:referencedByAttributeConfig attribute="chemotherapy_i_order" />
```

Lint rule `referenced-by-attribute-matches-assign` warns if a
`ReferencedByAttributeConfig` attribute has no matching `AssignToAttributeConfig`
anywhere in the same process — usually a typo. `ReferencedByAttributeConfig`
is only meaningful on `ConditionEnd`/`AllergyEnd`/`MedicationEnd`/
`CarePlanEnd`/`DeviceEnd`/`Death`; `AssignToAttributeConfig` only on
`ConditionOnset`/`AllergyOnset`/`MedicationOrder`/`CarePlanStart`/`Device` —
using either elsewhere gets a lint warning.

Using this pair is optional — without it, pairing silently falls back to
plain diagram order, which is fine when there's genuinely only one candidate.

---

## 9. Grouping Several Steps into One Visit — `EncounterContext`

**Problem this solves:** several states (a measurement, a procedure, a
diagnosis) all happening "during the same doctor visit," without drawing
explicit `Encounter`/`EncounterEnd` bracket states (this project derives them
instead — see [ADR-0003](adr/0003-encounter-context-implicit-scoping.md)).

**How:** on *every* clinical state that belongs to the visit — section
**Encounter Context**:
- Tick **Encounter context** (`requiresEncounterContext`): it says the state
  needs a visit, and the consistency lint rules below only look at ticked
  states.
- **Encounter ID** (`encounterId`) — any string, shared by every member of
  this one visit. Must be unique enough not to collide with an unrelated visit
  elsewhere in the same process. The converter groups states **by this id**,
  ticked or not: a state with an **Encounter ID** belongs to that visit even
  without the tick (one state in the lung cancer main pathway, "Stem Cells",
  is written that way; tick the box in your own models).
- **Wellness encounter** (`wellness`) — is this a routine/preventive visit?
  **Not cosmetic**: when ticked, Synthea pauses the module until the next
  already-scheduled routine checkup actually occurs (managed by Synthea's own
  scheduler, typically 1–3 years out) — an emergency diagnosis should almost
  always leave it unticked.
- **Encounter class** (`encounterClass`) — **only shown while Wellness
  encounter is unticked** (Synthea requires it for every non-wellness
  encounter): `ambulatory`, `emergency`, `urgentcare`, `inpatient`,
  `outpatient`, `hospice`, `home`, `snf` or `virtual` (the encounter types of
  Synthea v4.0.0). For a routine check-up, tick **Wellness encounter** and do
  not use the class `wellness`.
- **Reason** (`reason`, optional) — why the visit happens: the attribute a prior
  `ConditionOnset` assigned its diagnosis to (§8), e.g. `hypertension`
  for a follow-up visit after `assignToAttributeConfig attribute="hypertension"`.
  Like the class and the code it belongs to the visit, so set it **the same on
  every member** or not at all (otherwise `ENCOUNTER_INCONSISTENT`). Only the
  visit has a reason in this extension: Synthea's own `reason` on
  `MedicationOrder`, `Procedure` or `CarePlanStart` is not modeled, so the
  converted states carry none.
- **Encounter code system**, **Encounter code** and **Encounter code display
  text** (`encounterCodeSystem`, `encounterCode`, `encounterCodeDisplay`; shown
  with the class, i.e. for non-wellness visits) — **required by Synthea** for
  every non-wellness encounter; all three parts together, and the same on
  every member (lint rule SYN-28). Typical SNOMED CT codes: `185347001`
  *Encounter for problem (procedure)*, `50849002` *Emergency room admission
  (procedure)*.
- **Telemedicine possibility** (`telemedicinePossibility`, optional) — whether
  Synthea may turn the visit into a virtual one: `none`, `possible` or `always`.
- **Discharge disposition: NUBC code** and **Discharge disposition: display
  text** (`dischargeCode`, `dischargeDisplay`, optional, both or none) — where
  the patient goes when the visit ends.

Every member of the same **Encounter ID** group must agree on **Wellness
encounter** (lint rule `wellness-consistent-within-encounter`) and on the
**Encounter class** (lint rule `encounter-class-consistent-within-encounter`,
which also warns if a non-wellness group sets no class at all).

**What if a state is reachable from more than one visit?** Leave it untagged
(no `EncounterContext` at all): it then belongs to whichever visit is open on
the path actually taken. Only if it must carry a different **Wellness
encounter** or **Encounter class** per path, draw it twice, once per incoming
path, each copy tagged with its own **Encounter ID**
([Conversion Rules](implicit-rules.md#e-gaps-and-edge-cases), section E).

**How far does a visit reach?** The converter opens the encounter before the
first tagged state and closes it again where the visit ends:
- every state on a path *between* two tagged states is inside the visit;
- untagged states *after* the last tagged one stay inside it (that is what
  makes an untagged shared state work) until the flow reaches a
  `Terminal`, a `Death`, a submodule call, a state of another visit, or a
  **delay of one day or more** — after the last tagged state a visit does not
  go on for days, so such a delay closes it;
- a delay *between* two states of the same visit (you tagged both) is part of
  the stay if it is shorter than a week: that is how an inpatient stay of
  several days is modeled (a loop with a 1 day delay inside the visit, as in
  the upstream treatment cycle). A delay of a week or more between them splits
  the visit in two;
- in a loop, every pass through such a long delay starts a new visit.

If a state that Synthea only allows during a visit (medication, procedure,
observation, diagnostic report, imaging, care plan start, device, supply list)
ends up outside every visit, the converter warns (`STATE_OUTSIDE_ENCOUNTER`):
tag it, or move it behind a tagged state.

---

## 10. Deferring a Diagnosis to a Future Visit — `EncounterReference`

**Element:** a `ConditionOnset` or `AllergyOnset` state only (enforced by
lint rule `encounter-reference-requires-condition-or-allergy-context`).

**Section Encounter Reference:** enter under **Encounter reference**
(`targetEncounter`) the **Encounter ID** of the visit (§9) this diagnosis
should attach to; the converter replaces it by the name of that group's
generated `Encounter` state (`target_encounter`). This models Synthea's
distinction between *when a condition starts* (now) and *when it's formally
diagnosed and charted* (at a later encounter) — e.g. a disease process
begins now, but isn't recorded until a scheduled follow-up confirms it.

**Why it matters — a diagnosis without it can be lost.** A `ConditionOnset`
only appears in the patient's record if it happens *during* an encounter, or
if an encounter names it as its `target_encounter`. An onset that happens
between visits and has no target is "onset but never discovered": the condition
exists in the simulation but never shows up in the record. So every diagnosis
that is drawn *outside* a visit should point at the visit where it is found
(in the lung cancer pathway: the suspected cancer at the first emergency visit,
the confirmed type at the biopsy visit, each staged diagnosis at the visit
before treatment starts).

**The encounter must be in the same module** as the diagnosis: Synthea
looks for the target among the states this module has already processed.
The converter reports an **Encounter reference** that is not the **Encounter
ID** of a group in the same file (`TARGET_ENCOUNTER_UNKNOWN`), and one whose
group is entered at several places that cannot share one `Encounter` state
(`TARGET_ENCOUNTER_AMBIGUOUS`). That is why `Procedure: MRI Brain` — the state
of the visit the staged diagnoses point at — sits in the main pathway, right
before the treatment submodule is called, and not at the start of the
submodule.

Combine it with the *assign to attribute* of §8 when later states or logic
need to refer to the diagnosis (the hospice reason and the cause of death do).

---

## 11. Reusable Submodules — `SubmoduleConfig`

**Element:** a call activity. Draw a task, click the wrench (**Change
element**) and choose **Call activity**.

**Section Submodule:** enter under **Submodule reference** (`submodule`) the
module the call activity invokes (e.g. `lung_cancer_treatment_submodule`).
Write the bare module name: it is the **file name** of the BPMN file with `-`
replaced by `_` (`lung-cancer-treatment-submodule.bpmn` →
`lung_cancer_treatment_submodule`), not the process name; the converter checks
that every call resolves to a file of the same run. The BPMN attribute
`calledElement` is not needed, and the converter does not read it. The example
files carry it for other BPMN tools.

**Where the files end up is the converter's job, and it matters.** The
converter writes the module nobody calls to the top and the modules it calls
into a subfolder named after it, and turns every submodule name into that
path, because Synthea runs every file directly in its modules directory for
every patient and treats only files in a subfolder as submodules. Copy the
whole output directory. More in
[File Names and Wrong Calls](converter-overview.md#file-names-and-wrong-calls).

A **sub-process** with content is converted in the same way, as a module of
its own that the sub-process calls; its rules are under "Embedded subprocesses
and placeholders" in [§13](#13-bringing-an-existing-diagram).

---

## 12. Before You Consider It Done

In the browser:

1. No entry in the panel is marked as wrong or missing.
2. **Convert to Synthea** shows no error on the **Messages** tab; read the
   warnings and notes too.
3. Look at the **Graph** tab: does the patient go the way you meant? Think
   about the age at which each decision is taken (§2, "When does the module
   start?").

To convert on the command line and run the modules in Synthea, follow
[Your Own Pathway](converter-overview.md#your-own-pathway).

With a checkout ([developer guide](developer-guide.md#2-set-up)), in addition:

4. `npm run validate` — lint, round trip, XSD conformance, package
   conventions, the tests with the golden files and the strict conversion
   of the lung cancer files.
5. `node tools/lint.mjs <your files>` and `npm run bpmn2gmf -- <your files> --strict`
   — your actual content, not just the example fixtures.
6. If you added a genuinely new pattern, consider whether it needs a
   fixture in `examples/valid/` (and, for anything a lint rule should catch,
   `examples/invalid/`) so the pattern stays tested.

For the full technical mapping (every BPMN element → every candidate Synthea
state, disambiguation signals, transition-type rules, and the complete list
of gaps and edge cases), see [Conversion Rules](implicit-rules.md).

---

## 13. Bringing an Existing Diagram

An **existing clinical BPMN diagram** that was not designed with Synthea in
mind (e.g. a clinical-governance, documentation, or quality-assessment model)
has to satisfy four structural preconditions. Open the diagram in the modeler
first: it reports most of these problems. They need manual restructuring
*before* any `synthea:` element gets added. Modeling directly on top of a
diagram that does not qualify produces a result that looks complete but can't
be translated to a working Synthea module.

**1. Single pool, patient perspective only.** Synthea has no concept of
multiple actors — no pools, no lanes-as-roles, no message flows between
them. Collapse every pool down to what happens *to* the patient. Example:
a diagram with separate "GP" and "Radiology" pools — "GP orders X-ray" →
message flow → "Radiology receives order" → "Radiology performs X-ray" →
message flow back → "GP reviews result" — becomes a single state:
`Procedure: Chest X-Ray` (**State Type** `Procedure`). For every message flow between two non-patient pools, ask
"what does the *outcome* of this mean for the patient" and model only that
outcome as one state — not the handoff itself.

**2. Gateway patterns.** A Synthea transition always resolves to exactly one
next state (or waits, via Guard), so GMF has neither "0 to N of these can
happen" nor true parallelism. The converter rewrites the two block patterns
into a sequence, and the diagram keeps the meaning for the reader:

- **Parallel (`AND`) split with its join:** the branches run one after the
  other, in the order of the split's outgoing flows. Put them in the order
  that matters clinically; a condition or probability on such a flow is an
  error (`PARALLEL_BRANCH_CONFIG`), because every parallel branch is taken.
- **Inclusive (`OR`) split with its join:** each branch is decided on its own
  by the condition or probability on its flow, so none, some or all branches
  can happen. Every branch needs one (§4).

Both must be a structured block: every branch is a region with one way in and
one way out (decisions and sub-processes inside are fine, nested blocks too)
and all branches end in one join of the same kind. A branch that ends the
process, loops back to the split, or has flows from outside is an error
(`PARALLEL_NOT_STRUCTURED`, `INCLUSIVE_NOT_STRUCTURED`) and has to be
remodelled. Complex and event-based gateways have no counterpart.

**3. Embedded subprocesses and placeholders.** An embedded (expanded)
`subProcess` with ordinary sequential content inside — no multi-instance loop,
no boundary events — is converted: its content becomes a
module of its own and the subprocess becomes the call of it (see below).
Remove the subprocess boundary and wire its states into the parent flow only
if you want one module instead of two. A subprocess that's actually an empty
placeholder linking out to a separate diagram (e.g. via an external
`cp:definitionCanonical` reference) should instead become a call activity
with a **Submodule reference** pointing at that separate pathway (see §11) — it
already matches the intent, just the wrong BPMN element type.

*Sub-process:* what is drawn inside a sub-process (it needs its own start event and an end event)
becomes a module of its own, `<file>_<sub-process name>`, a submodule; the sub-process becomes the
`CallSubmodule` state that calls it (note `SUBPROCESS_EXTRACTED`). Nested sub-processes become
modules inside modules. Patient attributes are global in Synthea, so what the inside sets is seen
outside. An encounter cannot span the boundary: use a different **Encounter ID** inside (error
`ENCOUNTER_ACROSS_SUBPROCESS`). An empty sub-process names a module of a file of its own with
`synthea:submoduleConfig`, like a call activity (the plain way); naming a module on a sub-process
with content is `SUBPROCESS_SUBMODULE_CONFLICT`. A lab report with contained measurements is **not** a sub-process:
it is a task of type `DiagnosticReport` whose values are listed as `synthea:reportObservation`,
because Synthea embeds the observations inside that one state.

**4. Drop data objects, message flows, and organization-specific
extensions.** `dataObject`/`dataObjectReference` elements, quality
indicators (e.g. BPMN4CP), and similar artifacts have no Synthea
equivalent. If a data object just restates something another state
already captures (e.g. a "lab report" object next to the task
that actually performs the lab test), it's redundant — remove it. If it
represents something no state currently produces (e.g. a standalone
administrative document), decide per case: does it gate any real branching
logic (→ model that as a plain attribute + `Guard`/`Condition`, see §5 and
§4c — nothing new to build, this is the ordinary mechanism), or is it
irrelevant to the simulated clinical course (→ drop it, no loss for patient
data generation)?

The modeler and the converter report unsupported gateways, loop markers,
unstructured blocks and message flows. They ignore data objects without a
message. They cannot tell whether a step is about the patient: check that
yourself, ideally against a specific reference diagram.
