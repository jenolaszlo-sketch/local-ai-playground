using LocalAIPlayground;
using LocalAIPlayground.Adapters.Browser;
using LocalAIPlayground.Services;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

builder.Services.AddScoped(sp => new HttpClient { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) });
builder.Services.AddScoped<ChromeAiClient>();
builder.Services.AddScoped<NeedleWasmClient>();
builder.Services.AddScoped<BrowserNeedleClient>();
builder.Services.AddScoped<BrowserEnvironment>();
builder.Services.AddScoped<EngineRegistry>();
builder.Services.AddScoped<ResultExporter>();
builder.Services.AddScoped<HashRouting>();

await builder.Build().RunAsync();