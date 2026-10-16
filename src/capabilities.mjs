import { readFile } from 'node:fs/promises';
import { z } from 'zod';

// Union targets (for example image hash OR Column slot) need the same managed
// key alternatives as simple targets. Keep every alternative's required fields.
function managedTargets(schema, {assetIdKey = 'assetKey'} = {}) {
  if (schema.anyOf || schema.oneOf) {
    const union = schema.anyOf ? 'anyOf' : 'oneOf';
    return {...schema, [union]: schema[union].map(item=>managedTargets(item,{assetIdKey}))};
  }
  const variants = [schema];
  for (const [id, key] of [['pageId','pageKey'],['assetId',assetIdKey],['assetIds','assetKeys'],['fontId','fontKey'],['styleId','styleKey'],['style','styleKey']]) {
    if (!schema.properties?.[id]) continue;
    for (const original of [...variants]) {
      const keyed = structuredClone(original);
      delete keyed.properties[id];
      keyed.properties[key] = id==='assetIds'?{type:'array',minItems:2,maxItems:100,items:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,80}$'}}:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,80}$'};
      keyed.required = [...(keyed.required ?? []).filter(k=>k!==id),key];
      variants.push(keyed);
    }
  }
  return variants.length === 1 ? schema : {oneOf:variants};
}

export const capabilityInput = z.object({
  area: z.string().min(1).max(60).optional(),
  status: z.enum(['planned', 'in_progress', 'verified']).optional(),
  query: z.string().min(1).max(100).optional(),
  contract: z.string().min(1).max(100).optional(),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(20).default(12),
  details: z.boolean().default(false)
}).strict();

export async function capabilities(input = {}) {
  const options = capabilityInput.parse(input);
  const catalog = JSON.parse(await readFile(new URL('../action-catalog.json', import.meta.url), 'utf8'));
  const areas = [...new Set(catalog.actions.map(action => action.area))].sort();
  if (options.area && !areas.includes(options.area)) throw new Error(`Unknown area. Choose from: ${areas.join(', ')}`);
  const counts = Object.fromEntries(['verified', 'in_progress', 'planned'].map(status => [status, catalog.actions.filter(action => action.implementation === status).length]));
  const base = { version: catalog.version, updated: catalog.updated, total: catalog.actions.length, counts };
  if(options.contract){
    const {actionContracts}=await import('./actions.mjs');const contract=actionContracts[options.contract],entry=catalog.actions.find(a=>a.id===options.contract||a.aliases?.includes(options.contract));
    if(!contract)return {...base,id:options.contract,executable:false,status:entry?.implementation??'unknown',hint:'No typed action-batch contract exists; use the catalog to inspect any separate tool.'};
    const target=z.toJSONSchema(contract.target);delete target.$schema;
    let value=contract.value?z.toJSONSchema(contract.value,{io:'input'}):undefined;if(value)delete value.$schema;
    const expandValues = schema => !schema ? schema : options.contract==='video.insert' ? managedTargets(schema,{assetIdKey:'fileKey'}) : (['fonts.select','images.replace','text.style_apply'].includes(options.contract)||options.contract.startsWith('galleries.')) ? managedTargets(schema) : schema;
    value=expandValues(value);
    let expected=contract.expected?z.toJSONSchema(contract.expected,{io:'input'}):undefined;if(expected)delete expected.$schema;expected=expandValues(expected);
    return {id:options.contract,status:entry?.implementation??'in_progress',scope:entry?.scope,readOnly:!!contract.readOnly,target:managedTargets(target),...(value?{value,expected:expected??'Same schema as value; observed initial precondition required when adopting different existing content.'}:{}),note:'Runtime cross-field and ownership validation also applies. An implemented contract is not proof of live acceptance; gated writers may reject.'};
  }
  // Discovery defaults to an index, never the entire catalog or the scraped DOM.
  if (!options.area && !options.status && !options.query) {
    return { ...base, areas, catalog: 'action-catalog.json', spec: 'SPEC.md', burndown: 'BURNDOWN.md', hint: 'Filter by area/status/query; request contract by exact action ID for one typed schema. Verified support may have a narrow scope.' };
  }
  const query = options.query?.toLowerCase();
  const selected = catalog.actions.filter(action => (!options.area || action.area === options.area)
    && (!options.status || action.implementation === options.status)
    && (!query || `${action.id} ${action.label} ${action.parameters.join(' ')}`.toLowerCase().includes(query)));
  const result = selected.slice(options.offset, options.offset + options.limit).map(action => ({
    id: action.id, label: action.label, status: action.implementation, evidence: action.evidence,
    tool: action.tool, ...(action.scope ? { scope: action.scope } : {}),
    ...(options.details ? { parameters: action.parameters, effect: action.effect, execution: action.execution, sources: action.sources, uiEvidence: action.uiEvidence, ...(action.validationConstraint ? {validationConstraint:action.validationConstraint} : {}) } : {})
  }));
  return {
    ...base, matched: selected.length, offset: options.offset,
    nextOffset: options.offset + result.length < selected.length ? options.offset + result.length : null,
    actions: result
  };
}

export function registerCapabilities(server) {
  server.registerTool('cargo_capabilities', {
    description: 'Discover Cargo action support and limits. No arguments returns a compact index; filter by area, status or query for a bounded page. Documented or observed actions are not automatically implemented.',
    inputSchema: capabilityInput,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, async input => {
    try { return { content: [{ type: 'text', text: JSON.stringify(await capabilities(input)) }] }; }
    catch (error) { return { content: [{ type: 'text', text: JSON.stringify({ status: 'blocked', message: error.message.slice(0, 500) }) }], isError: true }; }
  });
}
