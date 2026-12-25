/**
 * The types of the extension (extension/model/synthea.json) for JSDoc, one per type of the
 * descriptor. This file holds no code. A test (extension/test/element-types.test.mjs) compares it
 * with the descriptor, so the two cannot drift apart.
 *
 * bpmn-moddle gives elements that have these properties and more (`$type`, `$parent`, ...); the
 * converter also builds plain objects with them, for example from a DMN table (dmn.mjs). Every
 * property is optional: a diagram can lack any of them.
 */

/**
 * A number of the diagram. bpmn-moddle gives a number, a model built by hand or by the converter may
 * have its text; `readNumber` (ranges.mjs) reads both.
 *
 * @typedef {number|string} NumberValue
 */

/** @typedef {{ delayShape?: string, delayValue?: string, delayValueHigh?: string, delayUnit?: string }} DelayConfig */

/**
 * @typedef {{
 *   conditionType?: string, attribute?: string, operator?: string, value?: string, negate?: boolean,
 *   gender?: string, race?: string, category?: string, quantity?: NumberValue, unit?: string,
 *   year?: NumberValue, month?: NumberValue, symptom?: string, vitalSign?: string,
 *   referencedAttribute?: string, codeSystem?: string, code?: string, codeDisplay?: string,
 *   priorStateName?: string, since?: string, minimum?: NumberValue, maximum?: NumberValue,
 *   conditions?: Condition[]
 * }} Condition
 */

/** @typedef {{ allow?: Condition }} GuardConfig */
/** @typedef {{ submodule?: string }} SubmoduleConfig */
/** @typedef {{ decisionRef?: string }} DecisionConfig */
/** @typedef {{ }} DocumentationOnly */

/**
 * @typedef {{
 *   probabilityKind?: string, probability?: NumberValue, probabilityAttribute?: string,
 *   probabilityDefault?: NumberValue
 * }} ProbabilityConfig
 */

/**
 * @typedef {{
 *   requiresEncounterContext?: boolean, encounterId?: string, wellness?: boolean,
 *   encounterClass?: string, reason?: string, telemedicinePossibility?: string,
 *   dischargeCode?: string, dischargeDisplay?: string, encounterCodeSystem?: string,
 *   encounterCode?: string, encounterCodeDisplay?: string
 * }} EncounterContext
 */

/** @typedef {{ targetEncounter?: string }} EncounterReference */
/** @typedef {{ attribute?: string, action?: string, amount?: NumberValue }} CounterConfig */

/**
 * @typedef {{
 *   attribute?: string, valueKind?: string, value?: string, valueAttribute?: string,
 *   distribution?: string, distributionRound?: boolean, distributionValue?: NumberValue,
 *   distributionMean?: NumberValue, distributionStandardDeviation?: NumberValue,
 *   distributionMin?: NumberValue, distributionMax?: NumberValue, distributionLow?: NumberValue,
 *   distributionHigh?: NumberValue
 * }} SetAttributeConfig
 */

/** @typedef {{ attribute?: string }} AssignToAttributeConfig */
/** @typedef {{ attribute?: string }} ReferencedByAttributeConfig */
/** @typedef {{ stateType?: string, codeSystem?: string, code?: string, codeDisplay?: string }} StateTypeConfig */
/** @typedef {{ symptom?: string }} SymptomConfig */
/** @typedef {{ category?: string }} ObservationConfig */

/**
 * @typedef {{
 *   valueShape?: string, value?: NumberValue, valueHigh?: NumberValue, unit?: string,
 *   decimals?: NumberValue
 * }} ValueConfig
 */

/** @typedef {{ administration?: boolean, chronic?: boolean }} MedicationConfig */

/**
 * @typedef {{
 *   refills?: NumberValue, asNeeded?: boolean, dosageAmount?: NumberValue,
 *   dosageFrequency?: NumberValue, dosagePeriod?: NumberValue, dosageUnit?: string,
 *   durationQuantity?: NumberValue, durationUnit?: string
 * }} PrescriptionConfig
 */

/** @typedef {{ code?: string, codeDisplay?: string }} PrescriptionInstruction */
/** @typedef {{ allergyType?: string, category?: string }} AllergyConfig */

/**
 * @typedef {{
 *   code?: string, codeDisplay?: string, severityNone?: NumberValue, severityMild?: NumberValue,
 *   severityModerate?: NumberValue, severitySevere?: NumberValue
 * }} AllergyReaction
 */

/** @typedef {{ vitalSign?: string }} VitalSignConfig */
/** @typedef {{ quantity?: NumberValue, code?: string, codeDisplay?: string }} SupplyItem */
/** @typedef {{ series?: NumberValue }} VaccineConfig */
/** @typedef {{ code?: string, codeDisplay?: string }} CarePlanActivity */

/**
 * @typedef {{
 *   bodySiteCode?: string, bodySiteDisplay?: string, modalityCode?: string, modalityDisplay?: string,
 *   instanceTitle?: string, sopClassCode?: string, sopClassDisplay?: string,
 *   minInstances?: NumberValue, maxInstances?: NumberValue
 * }} ImagingStudySeries
 */

/**
 * @typedef {{
 *   code?: string, codeDisplay?: string, category?: string, unit?: string, valueShape?: string,
 *   value?: NumberValue, valueHigh?: NumberValue, decimals?: NumberValue, valueCodeSystem?: string,
 *   valueCode?: string, valueCodeDisplay?: string, vitalSign?: string
 * }} ReportObservation
 */

/** @typedef {{ condition?: Condition }} ConditionConfig */

/**
 * The elements of the extension on one BPMN element, by `$type` (see `extensionsOf` in
 * converter/ir.mjs).
 *
 * @typedef {{
 *   'synthea:DelayConfig'?: DelayConfig[],
 *   'synthea:Condition'?: Condition[],
 *   'synthea:GuardConfig'?: GuardConfig[],
 *   'synthea:SubmoduleConfig'?: SubmoduleConfig[],
 *   'synthea:DecisionConfig'?: DecisionConfig[],
 *   'synthea:DocumentationOnly'?: DocumentationOnly[],
 *   'synthea:ProbabilityConfig'?: ProbabilityConfig[],
 *   'synthea:EncounterContext'?: EncounterContext[],
 *   'synthea:EncounterReference'?: EncounterReference[],
 *   'synthea:CounterConfig'?: CounterConfig[],
 *   'synthea:SetAttributeConfig'?: SetAttributeConfig[],
 *   'synthea:AssignToAttributeConfig'?: AssignToAttributeConfig[],
 *   'synthea:ReferencedByAttributeConfig'?: ReferencedByAttributeConfig[],
 *   'synthea:StateTypeConfig'?: StateTypeConfig[],
 *   'synthea:SymptomConfig'?: SymptomConfig[],
 *   'synthea:ObservationConfig'?: ObservationConfig[],
 *   'synthea:ValueConfig'?: ValueConfig[],
 *   'synthea:MedicationConfig'?: MedicationConfig[],
 *   'synthea:PrescriptionConfig'?: PrescriptionConfig[],
 *   'synthea:PrescriptionInstruction'?: PrescriptionInstruction[],
 *   'synthea:AllergyConfig'?: AllergyConfig[],
 *   'synthea:AllergyReaction'?: AllergyReaction[],
 *   'synthea:VitalSignConfig'?: VitalSignConfig[],
 *   'synthea:SupplyItem'?: SupplyItem[],
 *   'synthea:VaccineConfig'?: VaccineConfig[],
 *   'synthea:CarePlanActivity'?: CarePlanActivity[],
 *   'synthea:ImagingStudySeries'?: ImagingStudySeries[],
 *   'synthea:ReportObservation'?: ReportObservation[],
 *   'synthea:ConditionConfig'?: ConditionConfig[]
 * }} ExtensionElements
 */

export {};
