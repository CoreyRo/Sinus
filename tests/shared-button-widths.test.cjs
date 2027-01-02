const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// The shared button in desktop.blood defaults to .Fill. Keep that behavior
// for list rows, selectors and bounded cells. Use .Hug or .Fixed for actions.
// Each exception identifies a single call so new siblings need their own review.
const reviewed = [
  // Fixed-width cells and segmented choices.
  'appearance/aorta_brand aorta_tab_button Aorta',
  'appearance/appearance font_rows source style remove apply',
  'appearance/appearance theme_rows open theme',
  'settings/prefs preference_toggle toggle',
  // Long extension commands only fill the available width when measured too wide.
  'extensions/plasma_tools plasma_extensions command-$j:fit',
];

// Native button_box takes width as argument three. Its .Fill uses are full
// row targets, menu entries, selectors and overlays inside bounded controls.
const nativeRows = [
  'agents/agents_panel agent_switch choice',
  'center/center_kanban center_board_card title',
  'center/dock_view center_option id',
  'chat/thread_board thread_board group-$group',
  'debug/dap_ui dap_inspect dap-frame-$i local-$i',
  'delegation/child_tasks_ui child_report_controls check-$result',
  'desktop/desktop row_button key',
  'desktop/menus menu_popup items[i]',
  'desktop/side_panel side_panel tab-$i',
  'editor/editor_popout editor_content tab-$i word-$i',
  'editor/editor_tabs editor_tab_picker file-$i',
  'editor/outline outline_rows extension-$n line-$i',
  'extensions/plasma_tools plasma_files key',
  'git/git_view git_conflict_panel open',
  'git/git_view git_group diff',
  'git/git_view git_history subject-$i',
  'github/github_ui github_view title',
  'harness/studio_canvas studio_port $side-$port',
  'harness/studio_canvas studio_card handle',
  'language-services/intel_ui intel_view diagnostic-$i location-$i',
  'models/model_ui picker_item key',
  'settings/prefs preference_choice label',
  'settings/settings_dialog settings_icon action',
  'settings/settings_layout settings_select action',
  'settings/settings_layout settings_checkbox action',
  'settings/tips hint_box site',
  'spaces/spaces space_entry open open',
];

// Split only top-level arguments. A label can contain commas or parentheses,
// and the event can span lines and contain calls, arrays and record literals.
function argumentsOf(tokens) {
  const args = [''];
  let depth = 1;
  for (const [part] of tokens) {
    if (part.startsWith('//')) continue;
    if ('([{'.includes(part)) depth++;
    if (')]}'.includes(part) && --depth === 0) return args;
    if (part === ',' && depth === 1) args.push('');
    else args[args.length - 1] += part;
  }
  assert.fail('Unterminated shared button call');
}

function* unboundedButtons(source) {
  const tokens = source.matchAll(/\/\/[^\n]*|"(?:\\.|[^"\\])*"|\w+|[^\s]/g);
  let owner = '';
  let previous = '';
  for (const token of tokens) {
    const word = token[0];
    if (word.startsWith('//')) continue;
    if (previous === 'fn') owner = word;
    if (word === '(' && (previous === 'button_box' || (previous === 'button' && owner !== 'button'))) {
      const args = argumentsOf(tokens);
      const native = previous === 'button_box';
      const width = native ? args[2] : args[7] || '.Fill';
      if (native && !width.includes('.Fill')) continue;
      if (!/^(?:ui\.Sizing)?\.(?:Hug$|Fixed\{)/.test(width)) {
        const id = args[native ? 0 : 2].replace(/^"|"$/g, '');
        const key = width === '.Fill' ? id : id + ':' + width;
        yield {native, owner, key, line: source.slice(0, token.index).split('\n').length};
      }
    }
    previous = word;
  }
}

test('shared button actions require a bounded width outside reviewed rows and selectors', () => {
  const allowed = [];
  for (const group of [reviewed, nativeRows]) {
    const helper = group === nativeRows ? 'button_box' : 'button';
    for (const entry of group) {
      const [file, owner, ...keys] = entry.split(' ');
      for (const key of keys) allowed.push([file, owner, helper, key].join(' '));
    }
  }
  const root = path.resolve(__dirname, '../src');
  const failures = [];
  for (const file of fs.readdirSync(root, {recursive: true})) {
    if (!file.endsWith('.blood') || file.endsWith('_tests.blood')) continue;
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    if (!/\bbutton(?:_box)?\b/.test(source)) continue;
    const name = file.split(path.sep).join('/').slice(0, -'.blood'.length);
    for (const {native, owner, key, line} of unboundedButtons(source)) {
      const helper = native ? 'button_box' : 'button';
      const index = allowed.indexOf([name, owner, helper, key].join(' '));
      if (index >= 0) allowed.splice(index, 1);
      else {
        failures.push('src/' + name + '.blood:' + line + ' ' + owner + ' ' + key);
      }
    }
  }
  assert.equal(failures.length, 0, 'Use .Hug or .Fixed for actions. Review intentional row fills individually:\n' + failures.join('\n'));
  assert.deepEqual(allowed, [], 'Remove obsolete button width exceptions');
});

test('shared button guard detects omitted and explicit Fill widths in multiline actions', () => {
  const source = [
    'priv fn actions() {',
    '  // button(pa, mut v, "comment", label, bg, fg, .Cancel)',
    '  button(pa, mut v, "save", "Save, then close (all)", bg, fg,',
    '    .Save(path.clone(), options[i]))',
    '  button(pa, mut v, "cancel", label, bg, fg, .Cancel, .Fill)',
    '  button(pa, mut v, "stretch", label, bg, fg, .Cancel, width)',
    '  v.button_box("undo", label, .Fill, .Fixed { pt: 32.0 }, style, .Undo)',
    '  v.button_box("redo", label, .Hug, .Fill, style, .Redo)',
    '  button(pa, mut v, "next", label, bg, fg, .Page(2), .Hug)',
    '  button(pa, mut v, "back", label, bg, fg, .Page(1), .Fixed { pt: 72.0 })',
    '}',
  ].join('\n');
  assert.deepEqual([...unboundedButtons(source)].map(call => call.key), ['save', 'cancel', 'stretch:width', 'undo']);
});
