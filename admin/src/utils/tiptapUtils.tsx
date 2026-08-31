import { Extensions, JSONContent } from '@tiptap/core';
import { useEditor } from '@tiptap/react';
import { type InputProps } from '@strapi/strapi/admin';
import { useRef, useEffect } from 'react';

export type FieldValue = { value?: any; error?: string };

export type TiptapInputProps = InputProps & {
  labelAction?: React.ReactNode;
};

export function tiptapContent(text: string): JSONContent {
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: text }] }],
  };
}

function cleanContentNodes(node: any): any {
  if (!node || typeof node !== 'object') return node;

  const clone = { ...node };

  if (Array.isArray(clone.content)) {
    clone.content = clone.content
      .map((child: any) => cleanContentNodes(child))
      .filter((child: any) => {
        if (child.type === 'text') {
          return typeof child.text === 'string' && child.text.length > 0;
        }
        return true;
      });
  }
  return clone;
}

function parseJSONContent(value: string | JSONContent | null | undefined, defaultValue: string) {
  if (!value || value === 'null') {
    return tiptapContent(defaultValue);
  }
  try {
    const parsed =
      typeof value === 'string' ? JSON.parse(value) : JSON.parse(JSON.stringify(value));
    const cleaned = cleanContentNodes(parsed);
    return cleaned || tiptapContent(defaultValue);
  } catch (e) {
    console.error('[Tiptap Debug] Failed to parse JSON content:', e);
    return tiptapContent('Malformed content');
  }
}

// Accept value and onChange directly from props, bypassing context
export function useTiptapEditor(
  name: string,
  value: any,
  onChange: any,
  defaultValue: string = '',
  extensions: Extensions = []
) {
  const isMounted = useRef(false);

  const editor = useEditor({
    extensions: extensions,
    content: parseJSONContent(value, defaultValue),
  });

  // 1. Sync from Editor TO Strapi Form
  useEffect(() => {
    if (!editor) return;

    const handleUpdate = () => {
      if (!isMounted.current) return;
      const json = editor.getJSON();
      const stringified = JSON.stringify(json);

      if (typeof onChange === 'function') {
        // Strapi expects an event-like object for custom fields
        onChange({ target: { name, value: stringified, type: 'text' } });
      }
    };

    editor.on('update', handleUpdate);
    isMounted.current = true;

    return () => {
      editor.off('update', handleUpdate);
    };
  }, [editor, name, onChange]);

  // 2. Sync from Strapi Form TO Editor (Async Hydration)
  useEffect(() => {
    if (!editor || value === undefined) return;

    try {
      const currentEditorContent = JSON.stringify(editor.getJSON());
      const incomingContent = typeof value === 'string' ? value : JSON.stringify(value);

      if (incomingContent !== currentEditorContent) {
        setTimeout(() => {
          if (!editor.isDestroyed) {
            const parsed = parseJSONContent(value, defaultValue);
            editor.commands.setContent(parsed, false);
          }
        }, 0);
      }
    } catch (e) {
      console.error('[Tiptap Debug] Hydration failed:', e);
    }
  }, [value, editor, defaultValue]);

  return { editor };
}
