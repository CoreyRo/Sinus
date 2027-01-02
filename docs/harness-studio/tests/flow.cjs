'use strict';

// Structural bounds and field types are checked by the v0.3 schema first.
module.exports = function validateFlow(graph, models) {
  const plan = graph.flow;
  if (graph.nodes.filter(n => n.type === 'orchestrate').length !== 1) throw Error('Expected one orchestration node');
  const roles = new Set();
  for (const role of plan.roles) {
    if (roles.has(role.id) || !models.get(role.requirement)?.capabilities.includes('text-generation')) throw Error('Invalid orchestration role');
    roles.add(role.id);
  }
  const steps = new Map(plan.steps.map(s => [s.id, s]));
  if (steps.size !== plan.steps.length || !steps.has(plan.result)) throw Error('Invalid orchestration result or duplicate step');
  const used = new Set();
  for (const step of plan.steps) {
    if (step.role && !roles.has(step.role)) throw Error('Unknown role');
    for (const dep of step.needs || []) {
      if (dep === step.id || !steps.has(dep)) throw Error('Invalid orchestration dependency');
      used.add(dep);
    }
    if (step.when && (!(step.needs || []).includes(step.when.step) ||
        (step.when.equals !== undefined && (step.when.status || 'ok') !== 'ok'))) throw Error('Invalid branch predicate');
    if (step.until !== undefined && (step.repeat || 1) < 2) throw Error('Loop termination needs a repeat bound');
  }
  for (const step of steps.values()) {
    if ((step.id === plan.result) === used.has(step.id)) throw Error('Every step must lead to the single result');
  }
  const done = new Set();
  for (let i = 0; i < steps.size; i++) {
    for (const s of steps.values()) if ((s.needs || []).every(id => done.has(id))) done.add(s.id);
  }
  if (done.size !== steps.size) throw Error('Cycle in orchestration dependencies');
};
