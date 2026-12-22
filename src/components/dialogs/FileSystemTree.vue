<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide" :maximized="$q.screen.lt.sm">
    <q-card class="q-dialog-plugin column" style="width: 720px; max-width: 95vw; min-height: 400px; height: 100%;">
      <q-card-section class="row items-center justify-between">
        <div class="text-h6">{{ t('dialog.filesystem_tree.title', { name: mapName }) }}</div>
        <div class="row q-gutter-sm">
          <q-btn dense flat icon="create_new_folder" @click="createFolder" />
          <q-btn dense flat icon="note_add" :title="t('dialog.filesystem_tree.mbtiles.title')" @click="createMBTiles" />
          <q-btn dense flat icon="drive_file_rename_outline" @click="renameFolder" />
        </div>
      </q-card-section>

      <div class="col q-pa-none" style="overflow-y: auto; min-height: 200px;">
        <q-card-section class="q-pa-none">
          <q-tree
            v-model:selected="selectedKey"
            v-model:expanded="expandedKeys"
            :nodes="treeNodes"
            node-key="key"
            selected-color="primary"
            @lazy-load="onLazyLoad"
          >
            <template #default-header="prop">
              <div class="row items-center no-wrap full-width">
                <q-icon :name="prop.node.isFolder ? 'folder' : 'layers'" size="18px" class="q-mr-sm" />
                <span class="ellipsis">{{ prop.node.label }}</span>
              </div>
            </template>
          </q-tree>
        </q-card-section>
      </div>

      <q-card-actions align="right">
        <q-btn flat :label="t('dialog.actions.cancel')" color="primary" @click="onDialogCancel" />
        <q-btn flat :label="t('dialog.actions.ok')" color="primary" :disable="okDisabled" @click="submit" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Dialog, useDialogPluginComponent } from 'quasar';
import request from 'src/API/ajax';
import Alerts from 'src/alerts';
import { t } from 'src/i18n';

interface FsListItem {
  name: string;
  path: string;
  type: 'file' | 'folder';
}

interface FsTreeNode {
  key: string;
  label: string;
  path: string;
  isFolder: boolean;
  lazy?: boolean;
  children?: FsTreeNode[];
}

const props = defineProps<{
  mapID: string;
  mapName: string;
  currentPath?: string;
}>();

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

// Synthetic root: the server lists it as available drives on Windows (no
// single filesystem root there) or "/" on POSIX platforms.
const ROOT_KEY = '';

const selectedKey = ref('');
const expandedKeys = ref<string[]>([]);
const treeNodes = ref<FsTreeNode[]>([
  {
    key: ROOT_KEY,
    label: t('dialog.filesystem_tree.root'),
    path: ROOT_KEY,
    isFolder: true,
    lazy: true,
    children: [],
  },
]);

const selectedNode = computed(() => findNodeByKey(treeNodes.value, selectedKey.value));
// A folder or an MBTiles file: the server lists nothing else.
const okDisabled = computed(() => !selectedNode.value || selectedNode.value.key === ROOT_KEY);

// Paths are kept exactly as the server returns them (native separators,
// drive letters, etc.) — no POSIX-style normalization is applied, since the
// server is the only side that knows the platform's real path format.
function normalizePath(targetPath: string) {
  return (targetPath || ROOT_KEY).trim();
}

// Strip a trailing path separator so labels like "C:\" compare equal to a
// bare path segment like "C:" when matching expandPath() segments.
function stripTrailingSep(value: string) {
  return value.replace(/[\\/]+$/, '');
}

function findNodeByKey(nodes: FsTreeNode[], key: string): FsTreeNode | null {
  for (const node of nodes) {
    if (node.key === key) return node;
    if (node.children?.length) {
      const child = findNodeByKey(node.children, key);
      if (child) return child;
    }
  }
  return null;
}

// Finds the node whose children contain `key`, walking from `node` down —
// used instead of string-splitting a path, since the client can't safely
// guess whether the server's path separators are POSIX or Windows.
function findParentNode(node: FsTreeNode, key: string): FsTreeNode | null {
  for (const child of node.children ?? []) {
    if (child.key === key) return node;
    const found = findParentNode(child, key);
    if (found) return found;
  }
  return null;
}

async function loadFolder(folderPath: string): Promise<FsTreeNode[] | null> {
  const path = normalizePath(folderPath);
  const data = (await request<FsListItem[]>('fs.list', { path }, 'post')) as false | FsListItem[];
  if (!data) {
    Alerts.error('dialog.filesystem_tree.errors.read_folder');
    return null;
  }

  // A map's storage is a folder or an MBTiles file; the server lists only those.
  return data.map((item) => {
    const isFolder = item.type === 'folder';
    const node: FsTreeNode = {
      key: normalizePath(item.path),
      label: item.name,
      path: normalizePath(item.path),
      isFolder,
    };
    if (isFolder) {
      node.lazy = true;
      node.children = [];
    }
    return node;
  });
}

async function reloadFolder(folderPath: string) {
  const node = findNodeByKey(treeNodes.value, normalizePath(folderPath));
  if (!node || !node.isFolder) return;
  const children = await loadFolder(node.path);
  if (!children) return;
  node.children = children;
  node.lazy = false;
}

async function onLazyLoad({ node, done, fail }: { node: FsTreeNode; done: (children: FsTreeNode[]) => void; fail: () => void }) {
  const children = await loadFolder(node.path);
  if (!children) {
    fail();
    return;
  }
  done(children);
}

// Walks down the tree to `fullPath` by matching path segments against the
// children the server actually returns at each level, rather than
// reconstructing paths client-side — the client doesn't know whether the
// server's separators/drive-letter format is POSIX or Windows.
async function expandPath(fullPath: string): Promise<FsTreeNode | null> {
  const normalizedPath = normalizePath(fullPath);
  const segments = normalizedPath.split(/[\\/]+/).filter(Boolean);

  if (!expandedKeys.value.includes(ROOT_KEY)) expandedKeys.value.push(ROOT_KEY);
  await reloadFolder(ROOT_KEY);

  let node = findNodeByKey(treeNodes.value, ROOT_KEY);
  for (const segment of segments) {
    const child = node?.children?.find(
      (item) => stripTrailingSep(item.label).toLowerCase() === segment.toLowerCase(),
    );
    if (!child) return null; // path doesn't fully exist on disk (anymore)

    if (!expandedKeys.value.includes(child.key)) expandedKeys.value.push(child.key);
    await reloadFolder(child.key);
    node = findNodeByKey(treeNodes.value, child.key);
  }

  return node ?? null;
}

async function handleCreateFolder(name: string, targetPath: string) {
  const result = await request('fs.create', { path: targetPath, name }, 'post');
  if (!result) {
    Alerts.error('dialog.filesystem_tree.errors.create_folder');
    return;
  }
  await reloadFolder(targetPath);
}

function createFolder() {
  const targetPath = selectedNode.value?.isFolder ? selectedNode.value.path : ROOT_KEY;

  Dialog.create({
    title: t('dialog.filesystem_tree.create.title'),
    message: t('dialog.filesystem_tree.create.message'),
    prompt: {
      model: '',
      type: 'text',
    },
    cancel: true,
    persistent: true,
  }).onOk((name: string) => {
    void handleCreateFolder(name, targetPath);
  });
}

async function handleCreateMBTiles(name: string, targetPath: string) {
  const result = (await request<{ path: string }>('fs.mbtiles', { path: targetPath, name }, 'post')) as
    | false
    | { path: string };
  if (!result) {
    Alerts.error('dialog.filesystem_tree.errors.create_mbtiles');
    return;
  }
  await reloadFolder(targetPath);
  selectedKey.value = normalizePath(result.path);
}

function createMBTiles() {
  const targetPath = selectedNode.value?.isFolder ? selectedNode.value.path : ROOT_KEY;

  Dialog.create({
    title: t('dialog.filesystem_tree.mbtiles.title'),
    message: t('dialog.filesystem_tree.mbtiles.message'),
    prompt: {
      model: props.mapID,
      type: 'text',
    },
    cancel: true,
    persistent: true,
  }).onOk((name: string) => {
    void handleCreateMBTiles(name, targetPath);
  });
}

async function handleRenameFolder(sourcePath: string, newName: string) {
  const root = treeNodes.value[0];
  const parentNode = root ? findParentNode(root, sourcePath) : null;

  const result = await request('fs.rename', { path: sourcePath, newName }, 'post');
  if (!result) {
    Alerts.error('dialog.filesystem_tree.errors.rename_folder');
    return;
  }

  await reloadFolder(parentNode ? parentNode.key : ROOT_KEY);
  selectedKey.value = '';
}

function renameFolder() {
  if (!selectedNode.value || !selectedNode.value.isFolder || selectedNode.value.key === ROOT_KEY) {
    Alerts.warning('dialog.filesystem_tree.errors.select_folder_to_rename');
    return;
  }

  Dialog.create({
    title: t('dialog.filesystem_tree.rename.title'),
    message: t('dialog.filesystem_tree.rename.message'),
    prompt: {
      model: selectedNode.value.label,
      type: 'text',
    },
    cancel: true,
    persistent: true,
  }).onOk((newName: string) => {
    const sourcePath = selectedNode.value?.path;
    if (!sourcePath) return;

    void handleRenameFolder(sourcePath, newName);
  });
}

function submit() {
  if (okDisabled.value || !selectedNode.value) return;
  // useDialogs() hands `data` back to the caller.
  onDialogOK({ data: selectedNode.value.path });
}

onMounted(async () => {
  const current = (await request<{ path: string }>('fs.current', {}, 'get')) as false | { path: string };
  if (!current) {
    Alerts.error('dialog.filesystem_tree.errors.read_server_folder');
    return;
  }

  if (props.currentPath) {
    const currentNode = await expandPath(props.currentPath);
    if (currentNode) {
      selectedKey.value = currentNode.key;
      return;
    }
  }

  const homeNode = await expandPath(current.path);
  if (homeNode) selectedKey.value = homeNode.key;
});
</script>
