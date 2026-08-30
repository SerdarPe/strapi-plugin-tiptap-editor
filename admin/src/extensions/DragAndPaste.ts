import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

const uploadToStrapi = async (file: File): Promise<string | null> => {
  const formData = new FormData();
  formData.append('files', file);

  const tokenStr = sessionStorage.getItem('jwtToken') ?? localStorage.getItem('jwtToken');
  const token = tokenStr ? JSON.parse(tokenStr) : '';
  const backendUrl = (window as any).strapi?.backendURL ?? '';

  try {
    const response = await fetch(`${backendUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await response.json();
    return data?.[0]?.url ?? null;
  } catch (error) {
    console.error('[Tiptap Drag&Drop] Upload failed:', error);
    return null;
  }
};

export const DragAndPasteExtension = Extension.create({
  name: 'dragAndPaste',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('dragAndPaste'),
        // The view method allows us to access the underlying DOM element directly
        view(editorView) {
          const handleDragOver = (event: DragEvent) => {
            if (event.dataTransfer?.types?.includes('Files')) {
              event.preventDefault();
              //   event.stopPropagation();
              event.dataTransfer.dropEffect = 'copy';
            }
          };

          const handleDrop = (event: DragEvent) => {
            const files = event.dataTransfer?.files;
            if (!files || files.length === 0) return;

            const images = Array.from(files).filter((file) => file.type.startsWith('image/'));
            if (images.length === 0) return;

            // Stop the event before Strapi's Media Library wrapper can intercept it
            event.preventDefault();
            event.stopPropagation();

            const coordinates = editorView.posAtCoords({ left: event.clientX, top: event.clientY });
            const dropPos = coordinates ? coordinates.pos : editorView.state.selection.from;

            images.forEach(async (file) => {
              const url = await uploadToStrapi(file);
              if (url) {
                const node = editorView.state.schema.nodes.image.create({ src: url });
                const transaction = editorView.state.tr.insert(dropPos, node);
                editorView.dispatch(transaction);
              }
            });
          };

          const handlePaste = (event: ClipboardEvent) => {
            const items = Array.from(event.clipboardData?.items ?? []);
            const hasImage = items.some((item) => item.type.startsWith('image/'));

            if (!hasImage) return;

            let handled = false;
            items.forEach((item) => {
              if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (!file) return;

                handled = true;
                event.preventDefault();

                uploadToStrapi(file).then((url) => {
                  if (url) {
                    const node = editorView.state.schema.nodes.image.create({ src: url });
                    const transaction = editorView.state.tr.replaceSelectionWith(node);
                    editorView.dispatch(transaction);
                  }
                });
              }
            });

            if (handled) {
              event.stopPropagation();
            }
          };

          // Attach listeners strictly in the Capture Phase (true)
          editorView.dom.addEventListener('dragover', handleDragOver, true);
          editorView.dom.addEventListener('drop', handleDrop, true);
          editorView.dom.addEventListener('paste', handlePaste, true);

          return {
            destroy() {
              editorView.dom.removeEventListener('dragover', handleDragOver, true);
              editorView.dom.removeEventListener('drop', handleDrop, true);
              editorView.dom.removeEventListener('paste', handlePaste, true);
            },
          };
        },
      }),
    ];
  },
});
