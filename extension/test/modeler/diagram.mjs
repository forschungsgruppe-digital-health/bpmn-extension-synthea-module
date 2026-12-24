// The diagram of the modeler tests: one element of every BPMN type the panel knows, without any
// `synthea:` data except where a test needs a starting point (the state type of the start event and
// the decision of the second business rule task).
import synthea from '../../model/synthea.json' with { type: 'json' };

const SHAPES = [
  ['Start', 36, 36], ['Task', 100, 80], ['Rule', 100, 80], ['Decided', 100, 80], ['Timer', 36, 36],
  ['Throw', 36, 36], ['Call', 100, 80], ['Sub', 100, 80], ['Filled', 350, 200, true], ['Inner', 100, 80, false, 'Filled'],
  ['Gateway', 50, 50], ['Parallel', 50, 50], ['End', 36, 36], ['Note', 100, 30]
];

let x = 100;
const bounds = {};
const shapes = SHAPES.map(([id, width, height, expanded, inside]) => {
  const at = inside ? { x: bounds[inside].x + 40, y: bounds[inside].y + 40 } : { x, y: 100 };
  bounds[id] = at;
  if (!inside) x += width + 60;
  return `<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"${expanded === undefined ? '' : ` isExpanded="${!!expanded}"`}>`
    + `<dc:Bounds x="${at.x}" y="${at.y}" width="${width}" height="${height}" /></bpmndi:BPMNShape>`;
}).join('\n      ');



export const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:synthea="${synthea.uri}"
  id="Definitions" targetNamespace="https://example.invalid/bpmn">
  <bpmn:process id="Process" isExecutable="false">
    <bpmn:startEvent id="Start">
      <bpmn:extensionElements><synthea:stateTypeConfig stateType="Initial" /></bpmn:extensionElements>
    </bpmn:startEvent>
    <bpmn:task id="Task" name="Task" />
    <bpmn:businessRuleTask id="Rule" name="Rule" />
    <bpmn:businessRuleTask id="Decided" name="Decided">
      <bpmn:extensionElements><synthea:decisionConfig decisionRef="Decision_1" /></bpmn:extensionElements>
    </bpmn:businessRuleTask>
    <bpmn:intermediateCatchEvent id="Timer"><bpmn:timerEventDefinition id="Timer_definition" /></bpmn:intermediateCatchEvent>
    <bpmn:intermediateThrowEvent id="Throw" />
    <bpmn:callActivity id="Call" name="Call" />
    <bpmn:subProcess id="Sub" name="Sub" />
    <bpmn:subProcess id="Filled" name="Filled">
      <bpmn:task id="Inner" name="Inner" />
    </bpmn:subProcess>
    <bpmn:exclusiveGateway id="Gateway" />
    <bpmn:parallelGateway id="Parallel" />
    <bpmn:endEvent id="End" />
    <bpmn:sequenceFlow id="Flow" sourceRef="Start" targetRef="Task" />
    <bpmn:textAnnotation id="Note"><bpmn:text>Note</bpmn:text></bpmn:textAnnotation>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram">
    <bpmndi:BPMNPlane id="Plane" bpmnElement="Process">
      ${shapes}
      <bpmndi:BPMNEdge id="Flow_di" bpmnElement="Flow"><di:waypoint x="136" y="118" /><di:waypoint x="160" y="140" /></bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;
