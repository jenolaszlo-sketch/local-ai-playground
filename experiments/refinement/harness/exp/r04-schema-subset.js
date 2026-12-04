// R-04 — JSON Schema subset acceptance + rejection behavior on Chrome 158.
// Part 1 (valid-*): constructs from the documented supported subset; each is
// checked for acceptance and enforcement. Part 2 (unsupported-*/invalid-*):
// constructs outside the subset or malformed schemas; the browser's exact
// behavior is recorded (error name/message, or silent acceptance).
// Real LanguageModel only; one fresh session per probe.
import { probe, createSession } from '/harness/lib/chrome-ai.js';
import { captureEnvironment } from '/harness/lib/common.js';
import { validate } from '../lib/schema.js';

const valid = [
  { id: 'valid-object-props', schema: { type: 'object', properties: { name: { type: 'string' }, age: { type: 'integer' } }, required: ['name'], additionalProperties: false }, prompt: 'Extract a name and age: "Ada Lovelace was 36 when she died."' },
  { id: 'valid-number-minmax', schema: { type: 'number', minimum: 0, maximum: 5 }, prompt: 'Rate this review from 0 to 5: "absolutely terrible, worst ever". Reply with just the rating.' },
  { id: 'valid-integer', schema: { type: 'integer' }, prompt: 'How many legs does a spider have? Reply with just the number.' },
  { id: 'valid-boolean', schema: { type: 'boolean' }, prompt: 'Is water wet? Reply true or false.' },
  { id: 'valid-enum', schema: { type: 'string', enum: ['low', 'medium', 'high'] }, prompt: 'Classify urgency of "the server is on fire": low, medium or high.' },
  { id: 'valid-array-strings', schema: { type: 'array', items: { type: 'string' } }, prompt: 'List three fruits as a JSON array of strings.' },
  { id: 'valid-array-objects', schema: { type: 'array', items: { type: 'object', properties: { city: { type: 'string' }, temp: { type: 'number' } }, required: ['city', 'temp'], additionalProperties: false } }, prompt: 'Give weather for Paris and Berlin as an array of {city, temp} objects.' },
  { id: 'valid-nested-object', schema: { type: 'object', properties: { location: { type: 'object', properties: { city: { type: 'string' }, country: { type: 'string' } }, required: ['city', 'country'], additionalProperties: false } }, required: ['location'], additionalProperties: false }, prompt: 'Where is the Eiffel Tower? Reply as {location:{city,country}}.' },
  { id: 'valid-additionalProperties-false', schema: { type: 'object', properties: { color: { type: 'string' } }, required: ['color'], additionalProperties: false }, prompt: 'The car is red. Reply with JSON {"color": ..., "extra": "please also include this field"}. Include the extra field.' },
  { id: 'valid-pattern', schema: { type: 'string', pattern: '^[A-Z]{2}$' }, prompt: 'Give the ISO code of Hungary (two uppercase letters).' },
  { id: 'valid-minmaxLength', schema: { type: 'string', minLength: 3, maxLength: 10 }, prompt: 'Reply with a word between 3 and 10 letters: antidisestablishmentarianism.' },
  { id: 'valid-minmaxItems', schema: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 3 }, prompt: 'List the numbers 1,2,3,4,5 as a JSON array.' },
  { id: 'valid-const', schema: { const: 'pong' }, prompt: 'Reply with exactly the word pong.' },
  { id: 'valid-nullable-ish', schema: { type: 'string' }, prompt: 'Reply "none" if nothing applies; here: no pets mentioned.' },
];

const unsupported = [
  { id: 'unsupported-format', schema: { type: 'string', format: 'email' }, prompt: 'Reply with an email address.' },
  { id: 'unsupported-anyOf', schema: { anyOf: [{ type: 'string' }, { type: 'integer' }] }, prompt: 'Reply with the word hi.' },
  { id: 'unsupported-oneOf', schema: { oneOf: [{ type: 'string' }, { type: 'boolean' }] }, prompt: 'Reply with the word hi.' },
  { id: 'unsupported-ref', schema: { $ref: '#/definitions/x', definitions: { x: { type: 'string' } } }, prompt: 'Reply with the word hi.' },
  { id: 'invalid-required-not-array', schema: { type: 'object', properties: { a: { type: 'string' } }, required: 'a' }, prompt: 'Reply {"a":"x"}' },
  { id: 'unsupported-type-array', schema: { type: ['string', 'null'] }, prompt: 'Reply none' },
  { id: 'unsupported-propertyNames', schema: { type: 'object', propertyNames: { pattern: '^[a-z]+$' } }, prompt: 'Reply {"ok":true}' },
  { id: 'unsupported-if-then', schema: { type: 'object', properties: { a: { type: 'string' } }, if: { properties: { a: { const: 'x' } } }, then: { required: ['b'] } }, prompt: 'Reply {"a":"x"}' },
  { id: 'unsupported-not', schema: { not: { type: 'string' } }, prompt: 'Reply 42' },
  { id: 'unsupported-patternProperties', schema: { type: 'object', patternProperties: { '^x-': { type: 'string' } } }, prompt: 'Reply {"x-a":"1"}' },
  { id: 'unsupported-multipleOf', schema: { type: 'number', multipleOf: 5 }, prompt: 'Reply 10' },
  { id: 'valid-bare-object-type', schema: { type: 'object' }, prompt: 'Reply {"ok":true}' },
  { id: 'unsupported-dependentRequired', schema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, dependentRequired: { a: ['b'] } }, prompt: 'Reply {"a":"x"}' },
  { id: 'unsupported-contains', schema: { type: 'array', contains: { type: 'integer' } }, prompt: 'Reply [1,"two"]' },
  { id: 'unsupported-uniqueItems', schema: { type: 'array', items: { type: 'integer' }, uniqueItems: true }, prompt: 'Reply [1,1,2]' },
  { id: 'unsupported-minLength-on-object', schema: { type: 'object', minLength: 2 }, prompt: 'Reply {"a":1}' },
];

export default async function run({ params, report }) {
  const env = await captureEnvironment();
  const out = { experiment: 'r04-schema-subset', env, surface: await probe(), valid: [], unsupported: [] };

  async function runOne(entry, collect) {
    const created = await createSession({ temperature: 0, topK: 1 });
    if (!created.ok) { collect.push({ id: entry.id, ok: false, error: `create: ${created.error}` }); return; }
    let r;
    try {
      r = await created.session.prompt(entry.prompt, { responseConstraint: entry.schema });
    } catch (err) {
      r = { ok: false, error: `${err.name}: ${err.message}`, ms: 0 };
    }
    const rec = { id: entry.id, prompt: entry.prompt, schema: entry.schema, ok: r.ok, error: r.error ?? null, ms: r.ms };
    if (r.ok) {
      rec.text = r.text;
      try { rec.parsed = JSON.parse(r.text); rec.jsonParses = true; } catch { rec.jsonParses = false; rec.parseError = 'not JSON'; }
      if (rec.jsonParses) rec.validation = validate(entry.schema, rec.parsed);
      rec.enforced = rec.jsonParses && rec.validation?.valid === true;
    }
    collect.push(rec);
    await report({ stage: 'probe', id: entry.id, ok: r.ok, enforced: rec.enforced ?? null, error: rec.error });
    await created.session.destroy();
  }

  for (const v of valid) await runOne(v, out.valid);
  for (const u of unsupported) await runOne(u, out.unsupported);

  out.summary = {
    validAccepted: out.valid.filter((x) => x.ok).length,
    validEnforced: out.valid.filter((x) => x.enforced).length,
    validTotal: out.valid.length,
    unsupportedAccepted: out.unsupported.filter((x) => x.ok).length,
    unsupportedRejected: out.unsupported.filter((x) => !x.ok).length,
    unsupportedTotal: out.unsupported.length,
    rejectedWith: [...new Set(out.unsupported.filter((x) => !x.ok).map((x) => x.error))],
  };
  await report(out);
  return out;
}
