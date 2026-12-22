// gleis/src/utils/wysiwygHeadingFolding.ts

import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

const FOLDABLE_HEADING_MAX_LEVEL = 3;
const FOLDABLE_HEADING_CONTAINERS = new Set(['doc', 'listItem']);
const LIST_CONTAINER_NODE_TYPES = new Set([
  'bulletList',
  'orderedList',
  'taskList',
]);
const CHEVRON_SVG_NS = 'http://www.w3.org/2000/svg';

export interface HeadingSectionNodeRange {
  pos: number;
  end: number;
}

export interface HeadingSection {
  /** heading ノード自体の開始位置 */
  headingPos: number;
  /** heading ノード自体の終了位置 (headingPos + node.nodeSize) */
  headingEnd: number;
  /** 見出しレベル (1..3) */
  level: number;
  /** 折りたたみ対象の開始位置（直後ブロックの先頭 = headingEnd） */
  hiddenStart: number;
  /** 折りたたみ対象の終了位置（セクション最後のブロック末尾） */
  sectionEnd: number;
  /** 折りたたみ対象となる直後の兄弟ノード範囲一覧 */
  hiddenNodes: HeadingSectionNodeRange[];
  /** 折りたたみバッジに表示する配下要素件数 */
  summaryCount: number;
}

export type HeadingFoldingAction =
  | { type: 'toggle'; pos: number }
  | { type: 'expand'; pos: number }
  | { type: 'setAll'; collapsed: boolean };

export interface HeadingFoldingState {
  collapsedPositions: ReadonlySet<number>;
  decorations: DecorationSet;
}

export const HEADING_FOLDING_PLUGIN_KEY = new PluginKey<HeadingFoldingState>(
  'headingFolding',
);

const isMeaningfulSectionNode = (node: ProseMirrorNode): boolean => {
  if (node.type.name !== 'paragraph') return true;
  if (node.textContent.trim().length > 0) return true;
  let hasNonTextInline = false;
  node.forEach((child) => {
    if (!child.isText && child.type.name !== 'hardBreak') {
      hasNonTextInline = true;
    }
  });
  return hasNonTextInline;
};

const getHeadingLevel = (node: ProseMirrorNode): number | null => {
  if (node.type.name !== 'heading') return null;
  const level = Number(node.attrs?.level);
  if (!Number.isInteger(level) || level < 1 || level > 6) return null;
  return level;
};

const collectSectionsInContainer = (
  container: ProseMirrorNode,
  contentStartPos: number,
  out: HeadingSection[],
): void => {
  const children: Array<{ node: ProseMirrorNode; pos: number; end: number }> =
    [];
  let offset = contentStartPos;
  for (let i = 0; i < container.childCount; i += 1) {
    const child = container.child(i);
    const end = offset + child.nodeSize;
    children.push({ node: child, pos: offset, end });
    offset = end;
  }

  for (let i = 0; i < children.length; i += 1) {
    const entry = children[i];
    const level = getHeadingLevel(entry.node);
    if (level === null || level > FOLDABLE_HEADING_MAX_LEVEL) continue;

    const hiddenNodes: HeadingSectionNodeRange[] = [];
    let hasMeaningfulContent = false;
    let summaryCount = 0;

    for (let j = i + 1; j < children.length; j += 1) {
      const sibling = children[j];
      const siblingHeadingLevel = getHeadingLevel(sibling.node);
      if (siblingHeadingLevel !== null && siblingHeadingLevel <= level) {
        break;
      }

      hiddenNodes.push({ pos: sibling.pos, end: sibling.end });
      if (isMeaningfulSectionNode(sibling.node)) {
        hasMeaningfulContent = true;
        if (LIST_CONTAINER_NODE_TYPES.has(sibling.node.type.name)) {
          summaryCount += sibling.node.childCount;
        } else {
          summaryCount += 1;
        }
      }
    }

    if (hiddenNodes.length > 0 && hasMeaningfulContent) {
      out.push({
        headingPos: entry.pos,
        headingEnd: entry.end,
        level,
        hiddenStart: entry.end,
        sectionEnd: hiddenNodes[hiddenNodes.length - 1].end,
        hiddenNodes,
        summaryCount: Math.max(1, summaryCount),
      });
    }
  }
};

/**
 * ドキュメント内の H1〜H3 見出しのうち、直後に下位コンテンツが存在して
 * 折りたたみ対象となるセクション一覧を返す。
 * トップレベル (doc) と箇条書き配下 (listItem) の両方を対象とする。
 */
export const findFoldableHeadingSections = (
  doc: ProseMirrorNode,
): HeadingSection[] => {
  const sections: HeadingSection[] = [];
  collectSectionsInContainer(doc, 0, sections);

  doc.descendants((node, pos) => {
    if (node.type.name === 'listItem' && FOLDABLE_HEADING_CONTAINERS.has(node.type.name)) {
      collectSectionsInContainer(node, pos + 1, sections);
    }
    return true;
  });

  sections.sort((a, b) => a.headingPos - b.headingPos);
  return sections;
};

/** ドキュメント内に折りたたみ可能な H1〜H3 見出しが 1 つ以上存在するか判定する。 */
export const hasFoldableHeadings = (doc: ProseMirrorNode): boolean =>
  findFoldableHeadingSections(doc).length > 0;

/**
 * 選択範囲が見出しセクションの折りたたみ対象領域（見出し直後〜セクション末尾）と
 * 重なっているか判定する。
 */
export const isSelectionInsideHeadingSection = (
  selectionFrom: number,
  selectionTo: number,
  section: Pick<HeadingSection, 'hiddenStart' | 'sectionEnd'>,
): boolean => {
  if (section.hiddenStart >= section.sectionEnd) return false;
  if (selectionFrom === selectionTo) {
    return (
      selectionFrom >= section.hiddenStart &&
      selectionFrom < section.sectionEnd
    );
  }
  return (
    selectionFrom < section.sectionEnd && selectionTo > section.hiddenStart
  );
};

/**
 * 指定された選択範囲を包含する最上位（最も外側）の折りたたみ可能見出しセクションを返す。
 */
export const findOutermostHeadingSectionContainingSelection = (
  doc: ProseMirrorNode,
  selectionFrom: number,
  selectionTo: number,
): HeadingSection | null => {
  const sections = findFoldableHeadingSections(doc);
  let outermost: HeadingSection | null = null;
  for (const section of sections) {
    if (!isSelectionInsideHeadingSection(selectionFrom, selectionTo, section)) {
      continue;
    }
    if (!outermost || section.headingPos < outermost.headingPos) {
      outermost = section;
    }
  }
  return outermost;
};

const createHeadingChevronSvg = (ownerDoc: Document): SVGSVGElement => {
  const svg = ownerDoc.createElementNS(CHEVRON_SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('atlas-heading-toggle-icon');

  const path = ownerDoc.createElementNS(CHEVRON_SVG_NS, 'path');
  path.setAttribute('d', 'M4.25 2.5L7.75 6L4.25 9.5');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.7');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  svg.appendChild(path);
  return svg;
};

const dispatchHeadingToggle = (
  view: EditorView,
  headingPos: number,
): void => {
  const pluginState = HEADING_FOLDING_PLUGIN_KEY.getState(view.state);
  const isCurrentlyCollapsed =
    pluginState?.collapsedPositions.has(headingPos) ?? false;

  const tr = view.state.tr;
  if (!isCurrentlyCollapsed) {
    const section = findFoldableHeadingSections(view.state.doc).find(
      (item) => item.headingPos === headingPos,
    );
    if (
      section &&
      isSelectionInsideHeadingSection(
        view.state.selection.from,
        view.state.selection.to,
        section,
      )
    ) {
      tr.setSelection(
        TextSelection.near(view.state.doc.resolve(section.headingEnd - 1)),
      );
    }
  }

  tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
    type: 'toggle',
    pos: headingPos,
  } satisfies HeadingFoldingAction);
  view.dispatch(tr);
};

const dispatchHeadingExpand = (
  view: EditorView,
  headingPos: number,
): void => {
  const tr = view.state.tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
    type: 'expand',
    pos: headingPos,
  } satisfies HeadingFoldingAction);
  view.dispatch(tr);
};

const buildHeadingFoldingDecorations = (
  doc: ProseMirrorNode,
  sections: HeadingSection[],
  collapsedPositions: ReadonlySet<number>,
): DecorationSet => {
  if (sections.length === 0) {
    return DecorationSet.empty;
  }

  const decorations: Decoration[] = [];
  const hiddenNodeKeys = new Set<string>();
  const collapsedSections: HeadingSection[] = [];

  for (const section of sections) {
    if (collapsedPositions.has(section.headingPos)) {
      collapsedSections.push(section);
    }
  }

  const isHeadingHiddenByOuterSection = (headingPos: number): boolean =>
    collapsedSections.some(
      (outer) =>
        outer.headingPos !== headingPos &&
        headingPos >= outer.hiddenStart &&
        headingPos < outer.sectionEnd,
    );

  for (const section of sections) {
    const isCollapsed = collapsedPositions.has(section.headingPos);
    const hiddenByOuter = isHeadingHiddenByOuterSection(section.headingPos);

    decorations.push(
      Decoration.node(section.headingPos, section.headingEnd, {
        class: 'atlas-collapsible-heading',
        'data-has-children': 'true',
        'data-collapsed': isCollapsed ? 'true' : 'false',
      }),
    );

    decorations.push(
      Decoration.widget(
        section.headingPos + 1,
        (view, getPos) => {
          const ownerDoc = view.dom.ownerDocument ?? document;
          const button = ownerDoc.createElement('button');
          button.type = 'button';
          button.className = 'atlas-heading-toggle';
          button.contentEditable = 'false';
          button.tabIndex = -1;
          button.setAttribute('aria-expanded', String(!isCollapsed));
          button.setAttribute(
            'aria-label',
            isCollapsed ? '見出し配下を展開' : '見出し配下を折りたたむ',
          );
          button.title = isCollapsed ? '展開する' : '折りたたむ';
          button.appendChild(createHeadingChevronSvg(ownerDoc));

          button.addEventListener('mousedown', (event) => {
            event.preventDefault();
            event.stopPropagation();
          });
          button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            const livePos = getPos();
            const targetPos =
              typeof livePos === 'number' ? livePos - 1 : section.headingPos;
            dispatchHeadingToggle(view, targetPos);
          });

          return button;
        },
        {
          side: -1,
          marks: [],
          ignoreSelection: true,
          stopEvent: () => true,
          key: `heading-toggle:${section.headingPos}:${isCollapsed ? 1 : 0}`,
        },
      ),
    );

    if (isCollapsed) {
      for (const hiddenNode of section.hiddenNodes) {
        const key = `${hiddenNode.pos}:${hiddenNode.end}`;
        if (hiddenNodeKeys.has(key)) continue;
        hiddenNodeKeys.add(key);
        decorations.push(
          Decoration.node(hiddenNode.pos, hiddenNode.end, {
            class: 'atlas-heading-folded-child',
          }),
        );
      }

      if (!hiddenByOuter) {
        decorations.push(
          Decoration.widget(
            section.headingEnd,
            (view) => {
              const ownerDoc = view.dom.ownerDocument ?? document;
              const row = ownerDoc.createElement('div');
              row.className = 'atlas-heading-collapsed-row';
              row.contentEditable = 'false';

              const badge = ownerDoc.createElement('button');
              badge.type = 'button';
              badge.className = 'atlas-heading-collapsed-badge';
              badge.contentEditable = 'false';
              badge.tabIndex = -1;
              badge.textContent = `${section.summaryCount}件を展開`;
              badge.setAttribute(
                'aria-label',
                `折りたたまれた${section.summaryCount}件を展開`,
              );

              badge.addEventListener('mousedown', (event) => {
                event.preventDefault();
                event.stopPropagation();
              });
              badge.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                dispatchHeadingExpand(view, section.headingPos);
              });

              row.appendChild(badge);
              return row;
            },
            {
              side: -1,
              marks: [],
              ignoreSelection: true,
              stopEvent: () => true,
              key: `heading-badge:${section.headingPos}:${section.summaryCount}`,
            },
          ),
        );
      }
    }
  }

  return DecorationSet.create(doc, decorations);
};

const setsEqual = (a: ReadonlySet<number>, b: ReadonlySet<number>): boolean => {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
};

/**
 * H1〜H3 見出しの直下にコンテンツがある場合にトグル折りたたみを提供する
 * ビューワー専用の ProseMirror プラグインを生成する。
 */
export const createHeadingFoldingPlugin = (): Plugin<HeadingFoldingState> =>
  new Plugin<HeadingFoldingState>({
    key: HEADING_FOLDING_PLUGIN_KEY,
    state: {
      init(_config, instance) {
        const sections = findFoldableHeadingSections(instance.doc);
        const collapsedPositions = new Set<number>();
        return {
          collapsedPositions,
          decorations: buildHeadingFoldingDecorations(
            instance.doc,
            sections,
            collapsedPositions,
          ),
        };
      },
      apply(tr, value, _oldState, newState) {
        const meta = tr.getMeta(HEADING_FOLDING_PLUGIN_KEY) as
          | HeadingFoldingAction
          | undefined;

        if (!meta && !tr.docChanged && !tr.selectionSet) {
          return value;
        }

        if (!meta && !tr.docChanged && value.collapsedPositions.size === 0) {
          return value;
        }

        const sections = findFoldableHeadingSections(newState.doc);
        const sectionByPos = new Map<number, HeadingSection>();
        for (const section of sections) {
          sectionByPos.set(section.headingPos, section);
        }

        const nextCollapsed = new Set<number>();
        if (tr.docChanged) {
          for (const oldPos of value.collapsedPositions) {
            const mapped = tr.mapping.mapResult(oldPos, 1);
            if (!mapped.deleted && sectionByPos.has(mapped.pos)) {
              nextCollapsed.add(mapped.pos);
            }
          }
        } else {
          for (const pos of value.collapsedPositions) {
            if (sectionByPos.has(pos)) {
              nextCollapsed.add(pos);
            }
          }
        }

        if (meta?.type === 'toggle') {
          if (nextCollapsed.has(meta.pos)) {
            nextCollapsed.delete(meta.pos);
          } else if (sectionByPos.has(meta.pos)) {
            nextCollapsed.add(meta.pos);
          }
        } else if (meta?.type === 'expand') {
          nextCollapsed.delete(meta.pos);
        } else if (meta?.type === 'setAll') {
          nextCollapsed.clear();
          if (meta.collapsed) {
            for (const section of sections) {
              nextCollapsed.add(section.headingPos);
            }
          }
        }

        if (nextCollapsed.size > 0) {
          const { from, to } = newState.selection;
          for (const pos of Array.from(nextCollapsed)) {
            const section = sectionByPos.get(pos);
            if (
              !section ||
              isSelectionInsideHeadingSection(from, to, section)
            ) {
              nextCollapsed.delete(pos);
            }
          }
        }

        if (
          !tr.docChanged &&
          setsEqual(value.collapsedPositions, nextCollapsed)
        ) {
          return value;
        }

        return {
          collapsedPositions: nextCollapsed,
          decorations: buildHeadingFoldingDecorations(
            newState.doc,
            sections,
            nextCollapsed,
          ),
        };
      },
    },
    props: {
      decorations(state) {
        return (
          HEADING_FOLDING_PLUGIN_KEY.getState(state)?.decorations ??
          DecorationSet.empty
        );
      },
    },
  });

/**
 * エディタ内のすべての折りたたみ可能 H1〜H3 見出しを一括展開 / 一括折りたたみする。
 */
export const setAllHeadingsCollapsed = (
  editor: {
    state: EditorState;
    view: { dispatch: (tr: Transaction) => void };
  },
  collapsed: boolean,
): void => {
  const tr = editor.state.tr;
  if (collapsed) {
    const outermost = findOutermostHeadingSectionContainingSelection(
      editor.state.doc,
      editor.state.selection.from,
      editor.state.selection.to,
    );
    if (outermost) {
      tr.setSelection(
        TextSelection.near(editor.state.doc.resolve(outermost.headingEnd - 1)),
      );
    }
  }
  tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
    type: 'setAll',
    collapsed,
  } satisfies HeadingFoldingAction);
  editor.view.dispatch(tr);
};

/**
 * H1〜H3 見出しの直後に下位要素がある場合にビューワー専用のトグル折りたたみを提供する拡張。
 * Markdown 本文は一切変更せず、Decoration のみで表示を制御する。
 */
export const HeadingFolding = Extension.create({
  name: 'headingFolding',

  addProseMirrorPlugins() {
    return [createHeadingFoldingPlugin()];
  },
});
