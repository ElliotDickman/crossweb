import regular from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url'
import bold from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url'
import italic from '@fontsource/noto-sans/files/noto-sans-latin-400-italic.woff?url'
import both from '@fontsource/noto-sans/files/noto-sans-latin-700-italic.woff?url'
import { render } from './pdf'
import { t } from './text'
self.onmessage = async ({ data: { project, options } }) => {
  try {
    const fonts = await Promise.all(
      [regular, bold, italic, both].map(
        async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer()),
      ),
    )
    const result = await render(project, options, fonts)
    postMessage(result)
  } catch (error) {
    postMessage({
      error:
        error instanceof Error && error.message.startsWith(t.glyph + ' · ') ? error.message : t.pdfError,
    })
  }
}
