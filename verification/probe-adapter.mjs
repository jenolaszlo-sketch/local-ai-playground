import { connect, evaluate } from './cdp.mjs';
const cdp = await connect(9333);
const res = await evaluate(cdp, `performance.getEntriesByType('resource').map(r => r.name).filter(n => /ExperimentalAdapters|LocalAIPlayground|blazor\\.webassembly|^.*dotnet\\.[a-z0-9]+\\.js/.test(n)).join('\\n')`, { awaitPromise: false });
console.log(res);
cdp.close();
