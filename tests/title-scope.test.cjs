'use strict';

const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const { RepoLensController } = require('../src/controller');
const { buildTree } = require('../src/tree');
const { collectRepositories } = require('../src/changes');
const { createWorkflows } = require('../src/workflows');
const { setLanguage } = require('../src/i18n');
const { menus, commands } = require('../package.json').contributes;
const labels = require('../package.nls.json');

beforeEach(() => setLanguage('en'));

function menuCommand(location, title, group) {
  const entries = menus[location].filter(entry => {
    const declaration = commands.find(command => command.command === entry.command);
    const label = declaration?.title?.replace(/^%(.+)%$/, (key, name) => labels[name] || key);
    return title.test(label) && (!group || group.test(entry.group));
  });
  assert.equal(entries.length, 1, `${location} should contain one ${title} command in ${group || 'any group'}`);
  return entries[0].command;
}

const selectedCommit = /^Commit (?:Selected|Checked) Files\b/;
const selectedStash = /^Stash (?:Selected|Checked) Files\b/;
const stagedCommit = /^Commit Staged\b/;
const navigation = /^navigation(?:@|$)/;
const overflow = /^(?!navigation(?:@|$))/;
const titleMenu = 'view/title';
const contextMenu = 'view/item/context';
const rootA = '/workspace/a/repo';
const rootB = '/workspace/b/repo';
const cleanRoot = '/workspace/clean/repo';
const checkedA = `${rootA}/nested/checked.txt`;
const uncheckedA = `${rootA}/nested/unchecked.txt`;
const checkedB = `${rootB}/checked.txt`;
const uncheckedB = `${rootB}/unchecked.txt`;
const uri = fsPath => ({ scheme: 'file', fsPath, toString: () => `file://${fsPath}` });
const change = (file, status) => ({ uri: uri(file), status });

function fixture(options = {}) {
  const calls = {
    picks: [], prepared: [], inputs: [], warnings: [], info: [], errors: [],
    selected: [], staged: [], native: [], moved: [],
  };
  const makeRepo = (root, branch, working = []) => ({
    rootUri: uri(root),
    state: {
      HEAD: { name: branch, commit: 'baseline', type: 0 },
      indexChanges: (options.staged || [rootA, rootB]).includes(root) ? [change(`${root}/staged.txt`, 0)] : [],
      workingTreeChanges: working.map(file => change(file, 5)),
      untrackedChanges: [], mergeChanges: [], submodules: [],
    },
    async status() {},
    async commit(message, ...args) { calls.staged.push({ root, message, args }); },
  });
  const repositories = [
    makeRepo(rootA, 'feature/a', [checkedA, uncheckedA]),
    makeRepo(rootB, 'feature/b', [checkedB, uncheckedB]),
    makeRepo(cleanRoot, 'main'),
  ];
  const model = buildTree(collectRepositories(repositories));
  const registered = new Map();
  const vscode = {
    TreeItemCheckboxState: { Checked: 1, Unchecked: 0 },
    workspace: { textDocuments: [] },
    commands: {
      registerCommand(id, handler) { registered.set(id, handler); },
      async executeCommand(id, target) { calls.native.push({ id, root: target.fsPath }); },
    },
    window: {
      async showQuickPick(items) {
        const repoOptions = items.filter(item => item.repoKey);
        if (repoOptions.length) {
          calls.picks.push(repoOptions.map(item => ({ repoKey: item.repoKey, branch: item.description })));
          return repoOptions.find(item => item.repoKey === uri(options.pickRoot || rootB).toString()) || repoOptions[0];
        }
        return items[0];
      },
      async showInputBox(input) { calls.inputs.push(input); return 'fixture commit message'; },
      async showWarningMessage(message, detail, action) { calls.warnings.push({ message, detail }); return action; },
      async showInformationMessage(message) { calls.info.push(message); },
      async showErrorMessage(message) { calls.errors.push(message); },
    },
  };
  const controller = Object.assign(Object.create(RepoLensController.prototype), {
    vscode, model, selection: new Set(), disposables: [], changeEmitter: { fire() {} },
    changelists: {
      lists: [{ id: 'task', name: 'A task' }],
      async move(files, listId) { calls.moved.push({ files: files.map(file => file.uri.fsPath), listId }); },
    },
    setGrouping: async () => {},
  });
  const selectedWrite = operation => async ({ files, root, expected }) => {
    calls.selected.push({ operation, files, root, expected });
  };
  controller.workflows = createWorkflows({
    vscode,
    getGit: () => ({ repositories }),
    getSelectedNodes: () => controller.selectedNodes(),
    getNodeFiles: node => controller.nodeFiles(node),
    refresh: async () => {},
    selectedGit: {
      async prepareSelection({ files, root }) { calls.prepared.push({ files, root }); return 'snapshot'; },
      commitSelected: selectedWrite('commit'),
      stashSelected: selectedWrite('stash'),
    },
  });
  controller.registerCommands();
  const category = model.roots.find(node => node.type === 'category' && node.label === 'Changes');
  const file = filePath => model.files.find(node => node.uri.fsPath === filePath);
  const repo = root => category.children.find(node => node.repoKey === uri(root).toString());
  const check = (...files) => controller.changeChecks({ items: files.map(filePath => [file(filePath), 1]) });
  const run = (id, focusedNode) => {
    assert.equal(typeof registered.get(id), 'function', `Manifest command ${id} must be registered`);
    return registered.get(id)(focusedNode, focusedNode ? [focusedNode] : []);
  };
  return { calls, category, file, repo, check, run };
}

for (const [title, group, operation] of [
  [selectedCommit, navigation, 'commit'],
  [selectedCommit, overflow, 'commit'],
  [selectedStash, overflow, 'stash'],
]) {
  test(`title ${operation} in ${group} only uses checked files with any tree focus`, async () => {
    const id = menuCommand(titleMenu, title, group);
    for (const focus of [f => f.category, f => f.repo(rootB), f => f.file(uncheckedA)]) {
      const f = fixture();
      f.check(checkedA);
      await f.run(id, focus(f));
      assert.deepEqual(f.calls.picks, []);
      assert.deepEqual(f.calls.selected, [{ operation, root: rootA, files: [checkedA], expected: 'snapshot' }]);
      assert.deepEqual(f.calls.staged, []);
      assert.deepEqual(f.calls.native, []);
      assert.deepEqual(f.calls.errors, []);
    }
  });

  test(`title ${operation} in ${group} only uses checked files from the chosen repository`, async () => {
    const f = fixture();
    f.check(checkedA, checkedB);
    await f.run(menuCommand(titleMenu, title, group), f.repo(rootA));
    assert.deepEqual(f.calls.picks, [[
      { repoKey: uri(rootA).toString(), branch: 'feature/a' },
      { repoKey: uri(rootB).toString(), branch: 'feature/b' },
    ]]);
    assert.deepEqual(f.calls.selected, [{ operation, root: rootB, files: [checkedB], expected: 'snapshot' }]);
  });

  test(`title ${operation} in ${group} has no fallback scope without checked files`, async () => {
    const f = fixture();
    await f.run(menuCommand(titleMenu, title, group), f.category);
    assert.deepEqual(f.calls.prepared, []);
    assert.deepEqual(f.calls.inputs, []);
    assert.deepEqual(f.calls.picks, []);
    assert.deepEqual(f.calls.warnings, []);
    assert.deepEqual(f.calls.staged, []);
    assert.deepEqual(f.calls.selected, []);
    assert.deepEqual(f.calls.native, []);
    assert.equal(f.calls.info.length, 1);
  });
}

test('title staged commit prompts for a staged repository even when a different tree node has focus', async () => {
  const id = menuCommand(titleMenu, stagedCommit, overflow);
  for (const focus of [f => f.category, f => f.repo(rootA), f => f.file(checkedA)]) {
    const f = fixture();
    f.check(checkedA);
    await f.run(id, focus(f));
    assert.deepEqual(f.calls.picks[0].map(item => item.repoKey), [uri(rootA).toString(), uri(rootB).toString()]);
    assert.deepEqual(f.calls.staged, [{ root: rootB, message: 'fixture commit message', args: [] }]);
    assert.deepEqual(f.calls.prepared, []);
    assert.match(f.calls.warnings[0].detail.detail, /feature\/b/);
  }
});

test('title staged commit with an empty index explains the next step without a stale-state error', async () => {
  const f = fixture({ staged: [] });
  f.check(checkedA);
  await f.run(menuCommand(titleMenu, stagedCommit, overflow), f.category);
  assert.match(f.calls.info.join('\n'), /\bno staged (?:changes|files)\b/i);
  assert.doesNotMatch(f.calls.info.join('\n'), /refresh and try again/i);
  assert.deepEqual(f.calls.inputs, []);
  assert.deepEqual(f.calls.staged, []);
  assert.deepEqual(f.calls.prepared, []);
});

for (const [title, expected, root] of [
  [/^Create Stash\b/, 'git.stash', rootB],
  [/^Apply Stash\b/, 'git.stashApply', cleanRoot],
  [/^Fetch\b/, 'git.fetch', rootB],
  [/^Pull\b/, 'git.pull', rootB],
  [/^Push\b/, 'git.push', rootB],
  [/^Switch Branch\b/, 'git.checkout', rootB],
]) {
  test(`title ${expected} applies to the chosen repository and ignores tree focus`, async () => {
    const f = fixture({ pickRoot: root });
    await f.run(menuCommand(titleMenu, title, overflow), f.repo(rootA));
    assert.deepEqual(f.calls.native, [{ id: expected, root }]);
    assert.deepEqual(f.calls.errors, []);
  });
}

test('right-click commit and stash use the explicit file instead of the checked files', async () => {
  for (const [title, operation] of [[selectedCommit, 'commit'], [selectedStash, 'stash']]) {
    const f = fixture();
    f.check(checkedB);
    await f.run(menuCommand(contextMenu, title), f.file(uncheckedA));
    assert.deepEqual(f.calls.selected, [{ operation, root: rootA, files: [uncheckedA], expected: 'snapshot' }]);
    assert.deepEqual(f.calls.picks, []);
  }
});

test('right-click commit supports an explicit folder scope independently of checked files', async () => {
  const f = fixture();
  f.check(checkedB);
  const folder = f.repo(rootA).children.flatMap(node => node.type === 'stage' ? node.children : [node])
    .find(node => node.type === 'folder');
  assert.ok(folder, 'fixture needs a visible folder');
  await f.run(menuCommand(contextMenu, selectedCommit), folder);
  assert.deepEqual(f.calls.selected, [{ operation: 'commit', root: rootA, files: [checkedA, uncheckedA], expected: 'snapshot' }]);
});

test('title moves only checked files across repositories while right-click moves the explicit node', async () => {
  const title = /^Move (?:Checked Files )?to Changelist\b/i;
  const fromTitle = fixture();
  fromTitle.check(checkedA, checkedB);
  await fromTitle.run(menuCommand(titleMenu, title, overflow), fromTitle.category);
  assert.deepEqual(fromTitle.calls.moved, [{ files: [checkedA, checkedB], listId: 'task' }]);

  const fromNode = fixture();
  fromNode.check(checkedB);
  await fromNode.run(menuCommand(contextMenu, title), fromNode.file(uncheckedA));
  assert.deepEqual(fromNode.calls.moved, [{ files: [uncheckedA], listId: 'task' }]);
});

test('right-click and inline staged commit retain the explicit repository scope', async () => {
  for (const group of [/^inline/, /^(?!inline)/]) {
    const f = fixture();
    f.check(checkedB);
    await f.run(menuCommand(contextMenu, stagedCommit, group), f.repo(rootA));
    assert.deepEqual(f.calls.staged, [{ root: rootA, message: 'fixture commit message', args: [] }]);
    assert.deepEqual(f.calls.picks, []);
    assert.deepEqual(f.calls.prepared, []);
  }
});
