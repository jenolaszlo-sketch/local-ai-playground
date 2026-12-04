// Minimal JSON-Schema subset validator for REFINE-01 harness probes.
// Validation only: the enforced-vs-voluntary question (R-03) is answered by
// the browser itself; this just checks whether an output conforms to a schema.
// Supports the subset probed in R-04: type, properties, required,
// additionalProperties:false, items, enum, const, pattern, min/maxLength,
// minimum/maximum, min/maxItems.

export function validate(schema, value, path = '$') {
  const errors = [];
  if (schema === undefined || schema === true) return { valid: true, errors };
  if (schema === false) return { valid: false, errors: [`${path}: boolean schema false rejects everything`] };
  if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
    return { valid: false, errors: [`${path}: schema is not a schema object`] };
  }
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    errors.push(`${path}: ${JSON.stringify(value)} not in enum ${JSON.stringify(schema.enum)}`);
  }
  if (schema.type !== undefined) {
    const t = schema.type;
    const actual = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
    const ok =
      t === 'object' ? actual === 'object' :
      t === 'array' ? actual === 'array' :
      t === 'string' ? actual === 'string' :
      t === 'number' ? actual === 'number' :
      t === 'integer' ? actual === 'number' && Number.isInteger(value) :
      t === 'boolean' ? actual === 'boolean' :
      t === 'null' ? actual === 'null' : true; // unknown type keyword: do not judge
    if (!ok) errors.push(`${path}: expected type ${t}, got ${actual}`);
  }
  if (typeof value === 'string') {
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${path}: '${value}' does not match pattern ${schema.pattern}`);
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path}: shorter than minLength ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path}: longer than maxLength ${schema.maxLength}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: ${value} < minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: ${value} > maximum ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: fewer than minItems ${schema.minItems}`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: more than maxItems ${schema.maxItems}`);
    if (schema.items !== undefined && typeof schema.items === 'object') {
      value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`).errors));
    }
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const props = schema.properties ?? {};
    for (const req of schema.required ?? []) {
      if (!(req in value)) errors.push(`${path}: missing required property '${req}'`);
    }
    for (const [k, v] of Object.entries(value)) {
      if (props[k] !== undefined) errors.push(...validate(props[k], v, `${path}.${k}`).errors);
      else if (schema.additionalProperties === false) errors.push(`${path}.${k}: additionalProperties=false rejects '${k}'`);
    }
  }
  return { valid: errors.length === 0, errors };
}
