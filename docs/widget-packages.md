# Dashboard widget packages

Use the [version 1 package schema](widget-package.schema.json) and [visualization schema](custom-widget.schema.json) for authoring and validation.

Open the target Command Center workspace, then open **Extension marketplace → Widgets**. Choose a bundled release or use **Local package** to select your own widget.

1. Enter a full local folder path, choose **Browse folder** and select a JSON file. The picker lists up to 32 JSON files in that folder. You can also enter a full file path or paste JSON and choose **Review package**.
2. Check the workspace, file name, package ID, version, preview and permissions. Local files must be regular UTF-8 JSON files without links in the path. Sinus reads only the selected package.
3. Choose **Install** or **Update** to save the reviewed copy on that dashboard. To publish a local revision there, select the file again with a higher version and review the update. The workflow runs offline.

A package declares schema version 1. Use a unique ASCII dashboard ID (letters, digits, dots, underscores and hyphens, up to 64 bytes), a three-part numeric version and a title. The package encodes its widget content as a **string**. The full package is limited to 65,536 bytes.

```json
{"schema":1,"id":"example.score","version":"1.0.0","title":"Score","permissions":["display"],"visualization":{"id":"example.score","fields":[{"name":"score","kind":"number"}],"components":[{"kind":"metric","field":"score","text":"Score"}]},"content":"{\"score\":72}"}
```

- Declarative widgets request `display` only. The visualization ID must equal the package ID. Define up to 32 fields of kind `string`, `number` or `boolean` and up to 48 components. Use `status` for booleans and `metric` or `meter` for numbers. The data must match the declared schema and fit in 16,384 bytes.
- HTML widgets request both `display` and `sandbox`. Omit the visualization. Content holds raw HTML or a JSON document with `html` and optional `css` and `js`, together up to 8,192 UTF-8 bytes. The renderer checks supported syntax inside the sandbox when the widget opens.
- The dashboard owner manages agent access separately. Packages cannot declare grants, host commands, formulas or data bindings. Unknown permissions block installation.

Install a higher version of the same package ID and renderer to update it. Layout and compatible live declarative data carry forward. Sandbox updates replace the entire sandbox document. The marketplace rejects a conflicting ID, downgrade, incompatible live data or stale confirmation. Open **Installed on this dashboard → Remove…** and confirm to remove the widget, current data and its grants from the active layout. The dashboard's configured history and audit retention still apply.

The offline catalog in [widget_market.blood](../src/center/widget_market.blood) contains two releases of the build widget and a sandbox example. The [lifecycle tests](../src/center/widget_market_tests.blood) exercise installation, upgrading and removal with a temporary dashboard store.
