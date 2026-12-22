// gleis/src/utils/wysiwygListNesting.ts

import { Extension, InputRule } from '@tiptap/core';
import type { Node as ProseMirrorNode, Schema } from '@tiptap/pm/model';
import {
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';

type DispatchFn = ((tr: Transaction) => void) | undefined;

const COLLAPSIBLE_PARENT_LIST_TYPES = new Set(['bulletList', 'orderedList']);
const LIST_CONTAINER_TYPES = new Set([
  'bulletList',
  'orderedList',
  'taskList',
]);

const isInsideTable = (state: EditorState): boolean => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d -= 1) {
    const name = $from.node(d).type.name;
    if (name === 'table' || name === 'tableCell' || name === 'tableHeader') {
      return true;
    }
  }
  return false;
};

/**
 * 直前の bulletList / orderedList 末尾の listItem の中へ、
 * 現在の taskItem または通常ブロック（heading / paragraph / blockquote / codeBlock 等）をネストする。
 * Tab キーのフォールバック（通常の sinkListItem が効かない場合）として利用する。
 */
export const indentBlockIntoPrecedingListItem = (
  state: EditorState,
  dispatch?: DispatchFn,
): boolean => {
  if (!state.selection.empty || isInsideTable(state)) return false;

  const { $from } = state.selection;

  // Case 1: taskList の先頭 taskItem の直前に bulletList / orderedList がある場合
  for (let d = $from.depth; d >= 2; d -= 1) {
    if ($from.node(d).type.name !== 'taskItem') continue;

    const taskListDepth = d - 1;
    if ($from.node(taskListDepth).type.name !== 'taskList') break;
    if ($from.index(taskListDepth) !== 0) break;

    const parentDepth = taskListDepth - 1;
    const listIndex = $from.index(parentDepth);
    if (listIndex === 0) break;

    const parentNode = $from.node(parentDepth);
    const prevSibling = parentNode.child(listIndex - 1);
    if (
      !COLLAPSIBLE_PARENT_LIST_TYPES.has(prevSibling.type.name) ||
      prevSibling.lastChild?.type.name !== 'listItem'
    ) {
      break;
    }

    const taskItemNode = $from.node(d);
    const taskListNode = $from.node(taskListDepth);
    const targetListItem = prevSibling.lastChild;
    const relOffset = $from.pos - $from.start(d);
    const prevListEnd = $from.before(taskListDepth);

    if (!dispatch) return true;

    const tr = state.tr;
    if (taskListNode.childCount === 1) {
      tr.delete($from.before(taskListDepth), $from.after(taskListDepth));
    } else {
      tr.delete($from.before(d), $from.after(d));
    }

    let newCursorPos: number;
    if (targetListItem.lastChild?.type.name === 'taskList') {
      // 既存のネスト taskList の末尾へ追加
      const insertPos = prevListEnd - 3;
      tr.insert(insertPos, taskItemNode);
      newCursorPos = insertPos + 1 + relOffset;
    } else {
      // 新しい taskList で包んで targetListItem 末尾へ追加
      const wrappedTaskList = state.schema.nodes.taskList.create(
        null,
        taskItemNode,
      );
      const insertPos = prevListEnd - 2;
      tr.insert(insertPos, wrappedTaskList);
      newCursorPos = insertPos + 2 + relOffset;
    }

    tr.setSelection(TextSelection.near(tr.doc.resolve(newCursorPos)));
    dispatch(tr.scrollIntoView());
    return true;
  }

  // Case 2: doc または listItem 直下の非リストブロック（heading / paragraph / blockquote / codeBlock 等）
  for (let d = $from.depth; d >= 1; d -= 1) {
    const node = $from.node(d);
    if (
      LIST_CONTAINER_TYPES.has(node.type.name) ||
      node.type.name === 'listItem' ||
      node.type.name === 'taskItem'
    ) {
      return false;
    }

    const parentDepth = d - 1;
    const parentNode = $from.node(parentDepth);
    if (
      parentNode.type.name !== 'doc' &&
      parentNode.type.name !== 'listItem'
    ) {
      continue;
    }

    const blockIndex = $from.index(parentDepth);
    if (blockIndex === 0) return false;

    const prevSibling = parentNode.child(blockIndex - 1);
    if (
      !COLLAPSIBLE_PARENT_LIST_TYPES.has(prevSibling.type.name) ||
      prevSibling.lastChild?.type.name !== 'listItem'
    ) {
      return false;
    }

    const relOffset = $from.pos - $from.start(d);
    const blockStart = $from.before(d);
    const blockEnd = $from.after(d);
    const insertPos = blockStart - 2;

    if (!dispatch) return true;

    const tr = state.tr;
    tr.delete(blockStart, blockEnd);
    tr.insert(insertPos, node);
    const newCursorPos = insertPos + 1 + relOffset;
    tr.setSelection(TextSelection.near(tr.doc.resolve(newCursorPos)));
    dispatch(tr.scrollIntoView());
    return true;
  }

  return false;
};

const replaceOuterListWithExtractedBlock = (
  state: EditorState,
  outerListDepth: number,
  parentItemIndex: number,
  updatedParentItem: ProseMirrorNode,
  extractedBlock: ProseMirrorNode,
  cursorOffsetInsideExtracted: number,
): Transaction => {
  const { $from } = state.selection;
  const outerList = $from.node(outerListDepth);
  const outerListStart = $from.before(outerListDepth);
  const outerListEnd = $from.after(outerListDepth);

  const itemsBefore: ProseMirrorNode[] = [];
  for (let i = 0; i < parentItemIndex; i += 1) {
    itemsBefore.push(outerList.child(i));
  }
  itemsBefore.push(updatedParentItem);

  const itemsAfter: ProseMirrorNode[] = [];
  for (let i = parentItemIndex + 1; i < outerList.childCount; i += 1) {
    itemsAfter.push(outerList.child(i));
  }

  const listBefore = outerList.type.create(outerList.attrs, itemsBefore);
  const replacement: ProseMirrorNode[] = [listBefore, extractedBlock];
  if (itemsAfter.length > 0) {
    replacement.push(outerList.type.create(outerList.attrs, itemsAfter));
  }

  const tr = state.tr;
  tr.replaceWith(outerListStart, outerListEnd, replacement);
  const extractedStart = outerListStart + listBefore.nodeSize;
  const newCursorPos = extractedStart + cursorOffsetInsideExtracted;
  tr.setSelection(TextSelection.near(tr.doc.resolve(newCursorPos)));
  return tr.scrollIntoView();
};

/**
 * listItem 内の子要素（index >= 1 の通常ブロック、または listItem 直下の taskList 内 taskItem）を
 * Shift+Tab で親 listItem の外側（直後）へアウトデントする。
 */
export const outdentBlockFromListItem = (
  state: EditorState,
  dispatch?: DispatchFn,
): boolean => {
  if (!state.selection.empty || isInsideTable(state)) return false;

  const { $from } = state.selection;

  // Case 1: listItem 直下に置かれた taskList 内の先頭レベル taskItem をチェックボックスのまま外へ出す
  for (let d = $from.depth; d >= 3; d -= 1) {
    if ($from.node(d).type.name !== 'taskItem') continue;

    const taskListDepth = d - 1;
    const parentListItemDepth = d - 2;
    const outerListDepth = d - 3;

    if (
      $from.node(taskListDepth).type.name !== 'taskList' ||
      $from.node(parentListItemDepth).type.name !== 'listItem' ||
      !COLLAPSIBLE_PARENT_LIST_TYPES.has($from.node(outerListDepth).type.name)
    ) {
      break;
    }

    const taskListNode = $from.node(taskListDepth);
    const taskItemIndex = $from.index(taskListDepth);
    const taskItemNode = $from.node(d);
    const parentListItem = $from.node(parentListItemDepth);
    const taskListIndexInParent = $from.index(parentListItemDepth);
    const parentItemIndex = $from.index(outerListDepth);
    const relOffset = $from.pos - $from.start(d);

    const remainingTaskItems: ProseMirrorNode[] = [];
    for (let i = 0; i < taskListNode.childCount; i += 1) {
      if (i !== taskItemIndex) remainingTaskItems.push(taskListNode.child(i));
    }

    const updatedParentChildren: ProseMirrorNode[] = [];
    for (let i = 0; i < parentListItem.childCount; i += 1) {
      if (i === taskListIndexInParent) {
        if (remainingTaskItems.length > 0) {
          updatedParentChildren.push(
            taskListNode.type.create(taskListNode.attrs, remainingTaskItems),
          );
        }
      } else {
        updatedParentChildren.push(parentListItem.child(i));
      }
    }

    if (!dispatch) return true;

    const updatedParentItem = parentListItem.type.create(
      parentListItem.attrs,
      updatedParentChildren,
    );
    const extractedTaskList = state.schema.nodes.taskList.create(
      null,
      taskItemNode,
    );

    // +1 enter taskList, +1 enter taskItem, + relOffset
    const tr = replaceOuterListWithExtractedBlock(
      state,
      outerListDepth,
      parentItemIndex,
      updatedParentItem,
      extractedTaskList,
      2 + relOffset,
    );
    dispatch(tr);
    return true;
  }

  // Case 2: listItem 内の index >= 1 の非リスト子ブロック（heading / paragraph / blockquote / codeBlock 等）
  for (let d = $from.depth; d >= 2; d -= 1) {
    const childNode = $from.node(d);
    const parentListItemDepth = d - 1;
    const parentListItem = $from.node(parentListItemDepth);

    if (parentListItem.type.name !== 'listItem') continue;

    const childIndex = $from.index(parentListItemDepth);
    if (childIndex === 0 || LIST_CONTAINER_TYPES.has(childNode.type.name)) {
      return false;
    }

    const outerListDepth = parentListItemDepth - 1;
    if (
      outerListDepth < 1 ||
      !COLLAPSIBLE_PARENT_LIST_TYPES.has($from.node(outerListDepth).type.name)
    ) {
      return false;
    }

    const parentItemIndex = $from.index(outerListDepth);
    const relOffset = $from.pos - $from.start(d);

    const updatedParentChildren: ProseMirrorNode[] = [];
    for (let i = 0; i < parentListItem.childCount; i += 1) {
      if (i !== childIndex) {
        updatedParentChildren.push(parentListItem.child(i));
      }
    }

    if (!dispatch) return true;

    const updatedParentItem = parentListItem.type.create(
      parentListItem.attrs,
      updatedParentChildren,
    );

    const tr = replaceOuterListWithExtractedBlock(
      state,
      outerListDepth,
      parentItemIndex,
      updatedParentItem,
      childNode,
      1 + relOffset,
    );
    dispatch(tr);
    return true;
  }

  return false;
};

/**
 * 親 listItem 配下のネストされた listItem（例: Enter + Tab 直後の子バレット）を解除し、
 * 親 listItem 直下の子ブロック（heading 等）へ直接変換する。
 */
export const convertNestedListItemToChildBlock = (
  state: EditorState,
  dispatch: DispatchFn,
  createReplacement: (
    schema: Schema,
    paragraphNode: ProseMirrorNode,
  ) => ProseMirrorNode | null,
): boolean => {
  const { $from } = state.selection;
  if ($from.parent.type.name !== 'paragraph') return false;

  const innerItemDepth = $from.depth - 1;
  const innerListDepth = $from.depth - 2;
  const outerItemDepth = $from.depth - 3;

  if (outerItemDepth < 1) return false;
  if ($from.node(innerItemDepth).type.name !== 'listItem') return false;
  if (!COLLAPSIBLE_PARENT_LIST_TYPES.has($from.node(innerListDepth).type.name)) {
    return false;
  }
  if ($from.node(outerItemDepth).type.name !== 'listItem') return false;

  const innerItem = $from.node(innerItemDepth);
  if (innerItem.childCount !== 1) return false;

  const replacement = createReplacement(state.schema, $from.parent);
  if (!replacement) return false;

  if (!dispatch) return true;

  const innerList = $from.node(innerListDepth);
  const innerItemIndex = $from.index(innerListDepth);
  const innerListStart = $from.before(innerListDepth);
  const innerListEnd = $from.after(innerListDepth);

  const beforeItems: ProseMirrorNode[] = [];
  for (let i = 0; i < innerItemIndex; i += 1) {
    beforeItems.push(innerList.child(i));
  }
  const afterItems: ProseMirrorNode[] = [];
  for (let i = innerItemIndex + 1; i < innerList.childCount; i += 1) {
    afterItems.push(innerList.child(i));
  }

  const nodes: ProseMirrorNode[] = [];
  let replacementOffset = 0;
  if (beforeItems.length > 0) {
    const beforeList = innerList.type.create(innerList.attrs, beforeItems);
    nodes.push(beforeList);
    replacementOffset += beforeList.nodeSize;
  }
  nodes.push(replacement);
  if (afterItems.length > 0) {
    nodes.push(innerList.type.create(innerList.attrs, afterItems));
  }

  const relOffset = Math.min($from.parentOffset, replacement.content.size);
  const tr = state.tr;
  tr.replaceWith(innerListStart, innerListEnd, nodes);
  const cursorPos = innerListStart + replacementOffset + 1 + relOffset;
  tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
  dispatch(tr.scrollIntoView());
  return true;
};

/**
 * ネストされたバレット/番号リスト内で任意ブロック（見出し・引用・コード・区切り線）を適用するヘルパー。
 * 親 listItem 配下の子リスト行にカーソルがある場合は、子リストのマーカーを外して
 * 親 listItem 直下の子ブロックとして挿入する。
 */
export const applyHeadingInWysiwyg = (
  editor: {
    state: EditorState;
    view: { dispatch: (tr: Transaction) => void };
    chain: () => {
      focus: () => {
        toggleHeading: (attrs: { level: 1 | 2 | 3 }) => { run: () => boolean };
        liftListItem: (type: string) => {
          setHeading: (attrs: { level: 1 | 2 | 3 }) => { run: () => boolean };
        };
      };
    };
  },
  level: 1 | 2 | 3,
): boolean => {
  const converted = convertNestedListItemToChildBlock(
    editor.state,
    (tr) => editor.view.dispatch(tr),
    (schema, paragraphNode) =>
      schema.nodes.heading?.create({ level }, paragraphNode.content) ?? null,
  );
  if (converted) return true;

  if (editor.chain().focus().toggleHeading({ level }).run()) {
    return true;
  }

  return editor
    .chain()
    .focus()
    .liftListItem('listItem')
    .setHeading({ level })
    .run();
};

const isInsideListItem = (state: EditorState): boolean => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d -= 1) {
    const name = $from.node(d).type.name;
    if (name === 'listItem' || name === 'taskItem') {
      return true;
    }
  }
  return false;
};

/**
 * Tab / Shift+Tab による任意ブロックの listItem 配下へのネスト・アウトデントと、
 * ネスト箇条書き内での `# ` / `## ` / `### ` 入力による子見出し変換を提供する拡張。
 */
export const ListBlockNesting = Extension.create({
  name: 'listBlockNesting',
  priority: 120,

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (isInsideTable(this.editor.state)) return false;
        if (this.editor.commands.sinkListItem('listItem')) return true;
        if (this.editor.commands.sinkListItem('taskItem')) return true;
        if (
          indentBlockIntoPrecedingListItem(this.editor.state, (tr) =>
            this.editor.view.dispatch(tr),
          )
        ) {
          return true;
        }
        // リスト行（特に taskItem）内で境界に達している場合、チェックボックス等へのフォーカス移動を防ぐ
        return isInsideListItem(this.editor.state);
      },
      'Shift-Tab': () => {
        if (isInsideTable(this.editor.state)) return false;
        if (
          outdentBlockFromListItem(this.editor.state, (tr) =>
            this.editor.view.dispatch(tr),
          )
        ) {
          return true;
        }
        if (this.editor.commands.liftListItem('listItem')) return true;
        if (this.editor.commands.liftListItem('taskItem')) return true;
        return isInsideListItem(this.editor.state);
      },
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^(#{1,3})\s$/,
        handler: ({ state, range, match }) => {
          const level = match[1].length as 1 | 2 | 3;
          const { $from } = state.selection;
          if ($from.parent.type.name !== 'paragraph') return null;

          // 親 listItem 配下のネスト子 listItem でのみ発動（通常行は Heading 標準の InputRule に委ねる）
          const innerItemDepth = $from.depth - 1;
          const innerListDepth = $from.depth - 2;
          const outerItemDepth = $from.depth - 3;
          if (
            outerItemDepth < 1 ||
            $from.node(innerItemDepth).type.name !== 'listItem' ||
            !COLLAPSIBLE_PARENT_LIST_TYPES.has(
              $from.node(innerListDepth).type.name,
            ) ||
            $from.node(outerItemDepth).type.name !== 'listItem' ||
            $from.node(innerItemDepth).childCount !== 1
          ) {
            return null;
          }

          const headingType = state.schema.nodes.heading;
          if (!headingType) return null;

          const innerList = $from.node(innerListDepth);
          const innerItemIndex = $from.index(innerListDepth);
          const innerListStart = $from.before(innerListDepth);
          const innerListEnd = $from.after(innerListDepth);

          const textWithoutTrigger = $from.parent.textContent.slice(
            range.to - $from.start(),
          );
          const content = textWithoutTrigger
            ? state.schema.text(textWithoutTrigger)
            : undefined;
          const replacement = headingType.create({ level }, content);

          const beforeItems: ProseMirrorNode[] = [];
          for (let i = 0; i < innerItemIndex; i += 1) {
            beforeItems.push(innerList.child(i));
          }
          const afterItems: ProseMirrorNode[] = [];
          for (let i = innerItemIndex + 1; i < innerList.childCount; i += 1) {
            afterItems.push(innerList.child(i));
          }

          const nodes: ProseMirrorNode[] = [];
          let replacementOffset = 0;
          if (beforeItems.length > 0) {
            const beforeList = innerList.type.create(
              innerList.attrs,
              beforeItems,
            );
            nodes.push(beforeList);
            replacementOffset += beforeList.nodeSize;
          }
          nodes.push(replacement);
          if (afterItems.length > 0) {
            nodes.push(innerList.type.create(innerList.attrs, afterItems));
          }

          const { tr } = state;
          tr.replaceWith(innerListStart, innerListEnd, nodes);
          tr.setSelection(
            TextSelection.near(
              tr.doc.resolve(innerListStart + replacementOffset + 1),
            ),
          );
        },
      }),
    ];
  },
});
