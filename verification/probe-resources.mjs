// List resource URLs the current page loaded (to see which ExperimentalAdapters fingerprint ran).
import { connect, evaluate } from './cdp.mjs';
const cdp = await connect(9333);
const res = await evaluate(cdp, `performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('_framework') || n.includes('artifacts')).join('\\n')`, { awaitPromise: false });
console.log(res);
console.log('location:', await evaluate(cdp, 'location.href', { awaitPromise: false }));
cdp.close();
