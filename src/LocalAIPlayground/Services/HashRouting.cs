using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Routing;
using Microsoft.JSInterop;

namespace LocalAIPlayground.Services;

/// <summary>
/// Fragment (hash) routing so the published Blazor WebAssembly app supports direct entry,
/// refresh and browser back/forward on a static host such as GitHub Pages. Adapted from
/// policy-playground's Services/HashRouting.cs (canonical pattern for a Pages project site).
/// </summary>
/// <remarks>
/// GitHub Pages serves the site root only and returns a bare HTTP 404 for every other
/// unmatched path, so a path-based deep link cannot be served. Routes are therefore carried
/// in the URL fragment (<c>#/needle</c>): the fragment is never sent to the server, survives
/// reload, and is part of browser history. Two signals are reconciled: the JS
/// <c>hashchange</c> listener (applied to the Blazor router) and Blazor's own
/// <c>LocationChanged</c> (used only to mirror genuine router navigations back into the
/// fragment).
/// </remarks>
public sealed class HashRouting
{
    private readonly NavigationManager _nav;
    private readonly IJSRuntime _js;
    private string _lastRoute = string.Empty;

    public HashRouting(NavigationManager nav, IJSRuntime js)
    {
        _nav = nav;
        _js = js;
    }

    /// <summary>Applies any fragment route present on entry and starts listening for changes.</summary>
    public async Task InitializeAsync()
    {
        var route = await _js.InvokeAsync<string?>("lai.hashRoute") ?? string.Empty;
        _lastRoute = route;
        if (!string.IsNullOrEmpty(route) && !IsCurrentRoute(route))
        {
            _nav.NavigateTo(route, replace: true);
        }

        _nav.LocationChanged += OnLocationChanged;
        var reference = DotNetObjectReference.Create(this);
        await _js.InvokeVoidAsync("lai.onHashChange", reference);
        await _js.InvokeVoidAsync("lai.onLinkClick", reference);
    }

    /// <summary>Called from JS on a hashchange (fragment entry, back/forward, link click).</summary>
    [JSInvokable]
    public async Task HashChanged()
    {
        var route = await _js.InvokeAsync<string?>("lai.hashRoute") ?? string.Empty;
        if (string.Equals(route, _lastRoute, StringComparison.Ordinal))
        {
            return; // already applied
        }

        _lastRoute = route;
        if (!IsCurrentRoute(route))
        {
            _nav.NavigateTo(route, replace: true);
        }
    }

    /// <summary>Called from JS when an in-app fragment link is clicked.</summary>
    [JSInvokable]
    public void NavigateFromLink(string route)
    {
        if (string.IsNullOrEmpty(route)) { return; }
        if (!IsCurrentRoute(route))
        {
            _nav.NavigateTo(route, replace: true);
        }
    }

    private async void OnLocationChanged(object? sender, LocationChangedEventArgs e)
    {
        try
        {
            // Fragment-only changes arrive here too; they are owned by HashChanged, and
            // mirroring them would rewrite the address bar away from the servable root path.
            if (e.Location.Contains('#'))
            {
                return;
            }

            var route = RelativeRoute(e.Location);
            _lastRoute = route;
            await _js.InvokeVoidAsync("lai.setHashRoute", route);
        }
        catch (Exception)
        {
            // JS interop is unavailable during disposal; the URL fragment is a convenience.
        }
    }

    private bool IsCurrentRoute(string route)
    {
        if (string.IsNullOrEmpty(route))
        {
            return string.Equals(new Uri(_nav.Uri).AbsolutePath.TrimEnd('/'),
                new Uri(_nav.BaseUri).AbsolutePath.TrimEnd('/'), StringComparison.OrdinalIgnoreCase);
        }

        Uri target;
        try
        {
            target = new Uri(new Uri(_nav.BaseUri), route);
        }
        catch (UriFormatException)
        {
            return false;
        }

        var current = new Uri(_nav.Uri);
        return string.Equals(current.AbsolutePath.TrimEnd('/'), target.AbsolutePath.TrimEnd('/'), StringComparison.OrdinalIgnoreCase)
            && string.Equals(current.Query, target.Query, StringComparison.OrdinalIgnoreCase);
    }

    private string RelativeRoute(string absoluteLocation)
    {
        var baseUri = _nav.BaseUri;
        if (absoluteLocation.StartsWith(baseUri, StringComparison.OrdinalIgnoreCase))
        {
            return Uri.UnescapeDataString(absoluteLocation.Substring(baseUri.Length));
        }

        return Uri.UnescapeDataString(new Uri(absoluteLocation).AbsolutePath.TrimStart('/'));
    }
}
