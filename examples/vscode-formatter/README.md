# Trim Trailing Whitespace

This JavaScript formatter registers a document formatting provider without declaring a command. It uses the VS Code API directly and needs no build step.

1. Open a JavaScript file in Serum and add some trailing spaces or tabs. Leave the changes unsaved.
2. Open **Extensions → Import VS Code extension**, enter this folder’s full path and select **Preview**.
3. Select **Review…** beside **Format Document**. Check the active file and read [the extension](extension.cjs) before choosing **Trust and run once**.
4. Check that the trailing whitespace disappeared from the editor. Save when ready.

In VS Code, launch the folder with `code --extensionDevelopmentPath="./examples/vscode-formatter"` from the Sinus checkout. Open a JavaScript file and choose **Format Document With… → Trim Trailing Whitespace**.
