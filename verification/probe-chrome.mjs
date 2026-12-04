// Probe the Prompt API surface in the experimental Chrome instance.
// Usage: node probe-chrome.mjs [port] [pageUrl]
import { connect, evaluate, navigate } from './cdp.mjs';

const port = Number(process.argv[2] ?? 9333);
const pageUrl = process.argv[3] ?? 'http://127.0.0.1:8321/probe.html';

const cdp = await connect(port);
await navigate(cdp, pageUrl);
const result = await evaluate(cdp, `(async () => {
  const out = {
    url: location.href,
    ua: navigator.userAgent,
    secureContext: window.isSecureContext,
    hasLanguageModel: 'LanguageModel' in self,
    hasSummarizer: 'Summarizer' in self,
    hasWriter: 'Writer' in self,
    hasTranslator: 'Translator' in self,
  };
  if ('LanguageModel' in self) {
    out.availability = await LanguageModel.availability();
    try { out.params = await LanguageModel.params(); } catch (e) { out.paramsError = String(e); }
  }
  return out;
})()`);
console.log(JSON.stringify(result, null, 2));
cdp.close();
process.exit(0);
