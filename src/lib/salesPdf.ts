import pdfMake from 'pdfmake/build/pdfmake'
import type { TDocumentDefinitions } from 'pdfmake/interfaces'
import { quoteIssuer } from './quoteDocument'

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

export function wrapLongWords(text: string, width = 12) {
  return text.replace(/\S+/gu, (word) => {
    if (word.length <= width) return word
    const characters = graphemes ? Array.from(graphemes.segment(word), ({ segment }) => segment) : Array.from(word)
    return characters.map((character, index) => index > 0 && index % width === 0 ? `\u200b${character}` : character).join('')
  })
}

pdfMake.addFonts({
  Quote: {
    normal: new URL('/fonts/NotoSansDevanagari-Regular.ttf', window.location.origin).href,
    bold: new URL('/fonts/NotoSansDevanagari-Bold.ttf', window.location.origin).href,
  },
})

export async function createSalesPdf(document: TDocumentDefinitions, number: string) {
  const pdf = await pdfMake.createPdf({ ...document, images: { logo: new URL(quoteIssuer.logo, window.location.origin).href } }).getBlob()
  return new File([pdf], `Slick-Pick-${number}.pdf`, { type: 'application/pdf' })
}
