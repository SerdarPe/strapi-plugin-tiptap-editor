import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

const uploadToStrapi = async (file: File): Promise<string | null> => {
  const formData = new FormData();
  formData.append('files', file);

  const tokenStr = sessionStorage.getItem('jwtToken') ?? localStorage.getItem('jwtToken');
  const token = tokenStr ? JSON.parse(tokenStr) : '';

  try {
    // Cast window to any to resolve the TypeScript compilation error
    const response = await fetch(`${(window as any).strapi.backendURL ?? ''}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await response.json();
    return data?.[0]?.url ?? null;
  } catch {
    return null;
  }
};

export const DragAndPasteExtension = Extension.create({
  name: 'dragAndPaste',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('dragAndPaste'),
        props: {
          handlePaste(view, event) {
            const items = Array.from(event.clipboardData?.items ?? []);
            const hasImage = items.some((item) => item.type.startsWith('image/'));

            if (!hasImage) return false;

            items.forEach(async (item) => {
              if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (!file) return;

                const url = await uploadToStrapi(file);
                if (url) {
                  const node = view.state.schema.nodes.image.create({ src: url });
                  const transaction = view.state.tr.replaceSelectionWith(node);
                  view.dispatch(transaction);
                }
              }
            });
            return true;
          },
          handleDrop(view, event) {
            const files = Array.from(event.dataTransfer?.files ?? []);
            const images = files.filter((file) => file.type.startsWith('image/'));

            if (!images.length) return false;
            event.preventDefault();

            images.forEach(async (file) => {
              const url = await uploadToStrapi(file);
              if (url) {
                const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY });
                if (!coordinates) return;

                const node = view.state.schema.nodes.image.create({ src: url });
                const transaction = view.state.tr.insert(coordinates.pos, node);
                view.dispatch(transaction);
              }
            });
            return true;
          },
        },
      }),
    ];
  },
});
