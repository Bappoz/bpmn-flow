import { describe, expect, it } from 'vitest';
import { WorkflowEngine, parseBpmn } from '../src/index.js';
import type { FlowNode } from '../src/index.js';
import { EXTERNAL_JOB, LINEAR } from './fixtures.js';

function diagram(extensions: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:acme="https://acme.example/bpmn" id="D" targetNamespace="t">
  <bpmn:process id="P" isExecutable="true">
    <bpmn:startEvent id="S" />
    <bpmn:task id="Work">
      <bpmn:extensionElements>${extensions}</bpmn:extensionElements>
    </bpmn:task>
    <bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="F1" sourceRef="S" targetRef="Work" />
    <bpmn:sequenceFlow id="F2" sourceRef="Work" targetRef="E" />
  </bpmn:process>
</bpmn:definitions>`;
}

async function work(extensions: string): Promise<FlowNode> {
  const model = await parseBpmn(diagram(extensions));
  return model.processes[0]!.flowNodes.find((node) => node.id === 'Work')!;
}

describe('extension elements', () => {
  it('keeps attributes, text and nested elements of an unknown namespace', async () => {
    const node = await work(`
      <acme:agent role="author" budget="2.5">
        <acme:prompt>  Fix &lt;this&gt;  </acme:prompt>
        <acme:allow tool="Edit" /><acme:allow tool="Bash" />
      </acme:agent>`);

    expect(node.extensions).toEqual([
      {
        type: 'acme:agent',
        attributes: { role: 'author', budget: '2.5' },
        children: [
          { type: 'acme:prompt', attributes: {}, text: 'Fix <this>', children: [] },
          { type: 'acme:allow', attributes: { tool: 'Edit' }, children: [] },
          { type: 'acme:allow', attributes: { tool: 'Bash' }, children: [] },
        ],
      },
    ]);
  });

  it('keeps several extensions in document order', async () => {
    const node = await work('<acme:b /><acme:a /><acme:b n="2" />');
    expect(node.extensions?.map((e) => e.type)).toEqual(['acme:b', 'acme:a', 'acme:b']);
  });

  it('leaves namespace declarations out of the attributes', async () => {
    const node = await work('<x:y xmlns:x="https://x.example" z="1" />');
    expect(node.extensions?.[0]?.attributes).toEqual({ z: '1' });
  });

  it('still reads the job, and shows its element too', async () => {
    const node = (await parseBpmn(EXTERNAL_JOB)).processes[0]!.flowNodes.find(
      (n) => n.id === 'Charge',
    );
    expect(node?.job).toEqual({ type: 'charge', retries: 2 });
    expect(node?.extensions?.[0]?.type).toBe('zeebe:taskDefinition');
  });

  it('is absent when the diagram declares none', async () => {
    const nodes = (await parseBpmn(LINEAR)).processes[0]!.flowNodes;
    expect(nodes.every((node) => node.extensions === undefined)).toBe(true);
  });

  it('is plain data: it survives JSON and does not change execution', async () => {
    const model = await parseBpmn(diagram('<acme:agent role="author" />'));
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
    expect((await new WorkflowEngine(model.processes[0]!).start()).status).toBe('completed');
  });
});
