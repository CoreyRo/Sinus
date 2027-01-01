# Custom dashboard widgets

In Command Center, choose **Add widget → Custom**, then **Edit workspace → Edit** on the new widget. Enter its title, paste a definition in **Visualization JSON**, and enter the current values in **Widget data JSON**. Save the widget. To try a complete layout, paste [release-health.json](../examples/command-center/release-health.json) into **Templates → Layout JSON**, preview it, then apply.

A definition declares an ID, field names and component order. For example, a release gate can show a meter followed by a status.

```json
{
  "id": "release-gate",
  "fields": [
    {"name": "passed", "kind": "number"},
    {"name": "ready", "kind": "boolean"}
  ],
  "components": [
    {"kind": "meter", "field": "passed", "text": "Checks passed", "maximum": 10},
    {"kind": "status", "field": "ready", "text": "Ready to ship"}
  ]
}
```

For this definition, enter `{"passed":8,"ready":false}` in the data field. In layout JSON and agent mutation requests, `content` contains that object encoded as a string. A granted agent can update those values with `set_content`. Use the layout proposal and owner review flow to change the fields or components.

| Component | Binding | Display |
| --- | --- | --- |
| `heading`, `text`, `item`, `code` | Literal `text`, or a field of any declared type | Native heading, body, bullet or code text. On a bound component, `text` supplies the label. |
| `metric` | Number | Labeled numeric reading |
| `meter` | Number | Labeled reading and segmented bar. `maximum` defaults to 100. |
| `status` | Boolean | Labeled Yes or No |

Set `required` to `false` to permit an absent field. The renderer skips components bound to missing optional fields. Clearing a widget keeps its definition and displays **Data unavailable** until the next valid update.

Definitions support up to 32 unique fields and 48 components. A data object accepts only the declared keys, each at most once. Strings are limited to 4,096 UTF-8 bytes, numbers to ±10¹², and total widget content to 16,384 bytes. Unknown component kinds, incompatible bindings and invalid values cause validation to reject the update. Native components display field strings as literal text. See the [visualization schema](custom-widget.schema.json).
