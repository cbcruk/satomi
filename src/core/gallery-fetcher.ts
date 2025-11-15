import fetch from 'node-fetch'
import { BinaryParser } from '../utils/binary-parser'
import { Gallery, SearchState } from '../types'
import { DEFAULT_CONFIG } from '../constants/config'

export class GalleryFetcher {
  private domain: string
  private static readonly BYTES_PER_GALLERY_ID = 4
  private static readonly DEFAULT_GALLERIES_PER_PAGE = 25
  private static readonly DEFAULT_CONCURRENCY = 5

  constructor() {
    this.domain = DEFAULT_CONFIG.domain2
  }

  /**
   * galleryblock HTML에서 갤러리 정보를 가져옵니다.
   *
   * @param galleryId 갤러리 ID
   * @returns 갤러리 HTML 블록
   */
  async fetchGalleryBlock(galleryId: number): Promise<string> {
    const url = `https://${this.domain}/galleryblock/${galleryId}.html`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(
        `Failed to fetch gallery block ${galleryId}: ${response.status}`
      )
    }

    return await response.text()
  }

  /**
   * 갤러리 JSON 데이터를 가져옵니다.
   *
   * @param galleryId 갤러리 ID
   * @returns 갤러리 객체
   */
  async fetchGalleryInfo(galleryId: number): Promise<Gallery> {
    const url = `https://${this.domain}/galleries/${galleryId}.js`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(
        `Failed to fetch gallery info ${galleryId}: ${response.status}`
      )
    }

    const jsText = await response.text()

    const match = /var\s+galleryinfo\s*=\s*({.*?});?\s*$/s.exec(jsText)

    if (!match) {
      throw new Error(`Failed to parse gallery info for ${galleryId}`)
    }

    return JSON.parse(match[1]) as Gallery
  }

  /**
   * .nozomi 파일에서 갤러리 ID를 가져옵니다.
   *
   * @param state 검색 상태를 정의하는 검색 조건
   * @returns 갤러리 ID 배열
   */
  async fetchGalleryIds(state: SearchState): Promise<number[]> {
    const nozomiUrl = this.buildNozomiUrl(state)
    const response = await fetch(nozomiUrl)

    if (!response.ok) {
      throw new Error(`Failed to fetch nozomi file: ${response.status}`)
    }

    const buffer = await response.arrayBuffer()

    return BinaryParser.parseNozomi(buffer)
  }

  /**
   * .nozomi 파일에서 페이지네이션된 갤러리 ID를 가져옵니다.
   *
   * @param state 검색 상태
   * @param page 페이지 번호 (1부터 시작)
   * @param galleriesPerPage 페이지당 갤러리 수
   * @returns 갤러리 ID와 전체 개수를 포함한 객체
   */
  async fetchGalleryIdsPaginated(
    state: SearchState,
    page: number = 1,
    galleriesPerPage: number = GalleryFetcher.DEFAULT_GALLERIES_PER_PAGE
  ): Promise<{ galleryIds: number[]; totalItems: number }> {
    const nozomiUrl = this.buildNozomiUrl(state)

    const startByte =
      (page - 1) * galleriesPerPage * GalleryFetcher.BYTES_PER_GALLERY_ID
    const endByte =
      startByte + galleriesPerPage * GalleryFetcher.BYTES_PER_GALLERY_ID - 1

    const response = await fetch(nozomiUrl, {
      headers: {
        Range: `bytes=${startByte}-${endByte}`,
        'Accept-Encoding': 'identity', // 바이너리 데이터에 대한 압축 비활성화
      },
    })

    if (!response.ok && response.status !== 206) {
      throw new Error(`Failed to fetch nozomi file: ${response.status}`)
    }

    const buffer = await response.arrayBuffer()
    const galleryIds = BinaryParser.parseNozomi(buffer)

    const contentRange = response.headers.get('Content-Range')
    const totalItems = this.parseTotalItemsFromContentRange(contentRange)

    return {
      galleryIds,
      totalItems,
    }
  }

  /**
   * Content-Range 헤더에서 전체 갤러리 개수를 계산합니다.
   *
   * @param contentRange Content-Range 헤더 값 (예: "bytes 0-99/1234")
   * @returns 전체 갤러리 개수
   */
  private parseTotalItemsFromContentRange(contentRange: string | null): number {
    const totalBytes = contentRange?.match(/bytes \d+-\d+\/(\d+)/)?.[1]

    return totalBytes
      ? parseInt(totalBytes, 10) / GalleryFetcher.BYTES_PER_GALLERY_ID
      : 0
  }

  /**
   * 검색 상태로부터 .nozomi 파일 URL을 생성합니다.
   *
   * @param state 검색 상태
   * @returns Nozomi 파일 URL
   */
  private buildNozomiUrl(state: SearchState): string {
    const baseUrl = `https://${this.domain}/n`
    const pathParts = this.getNozomiPathParts(state)
    const path = pathParts.filter((p) => p).join('/')

    return `${baseUrl}/${path}.nozomi`
  }

  /**
   * 검색 상태에 따른 URL 경로 파트를 생성합니다.
   *
   * @param state 검색 상태
   * @returns URL 경로 파트 배열
   */
  private getNozomiPathParts(state: SearchState): string[] {
    const { area, tag, language, orderby, orderbykey } = state

    const isOrdered = orderby && orderby !== 'date'

    if (isOrdered) {
      return this.getOrderedPathParts(area, tag, language, orderby, orderbykey)
    }

    return this.getDefaultPathParts(area, tag, language)
  }

  /**
   * 정렬된 검색을 위한 경로 파트를 생성합니다.
   * 예: /popular/year-all.nozomi 또는 /tag/popular/week/female:sole_female-czech.nozomi
   *
   * @returns URL 경로 파트 배열
   */
  private getOrderedPathParts(
    area: string | undefined,
    tag: string,
    language: string,
    orderby: string,
    orderbykey: string | undefined
  ): string[] {
    if (area === 'all') {
      return [orderby, `${orderbykey}-${language}`]
    }

    return [area ?? '', orderby, orderbykey || '', `${tag}-${language}`]
  }

  /**
   * 기본 검색을 위한 경로 파트를 생성합니다.
   * 예: /tag/female:glasses-korean.nozomi 또는 /index-all.nozomi
   *
   * @returns URL 경로 파트 배열
   */
  private getDefaultPathParts(
    area: string | undefined,
    tag: string,
    language: string
  ): string[] {
    const parts: string[] = []

    if (area && area !== 'all') {
      parts.push(area)
    }

    parts.push(`${tag}-${language}`)

    return parts
  }

  /**
   * 여러 갤러리 정보를 병렬로 가져옵니다.
   *
   * @param galleryIds 갤러리 ID 배열
   * @param concurrency 최대 동시 요청 수
   * @returns 갤러리 객체 배열
   */
  async fetchMultipleGalleryInfos(
    galleryIds: number[],
    concurrency: number = GalleryFetcher.DEFAULT_CONCURRENCY
  ): Promise<Gallery[]> {
    const fetchBatchesRecursive = async (
      remainingIds: number[],
      accumulated: Gallery[]
    ): Promise<Gallery[]> => {
      if (remainingIds.length === 0) {
        return accumulated
      }

      const batch = remainingIds.slice(0, concurrency)
      const nextBatch = remainingIds.slice(concurrency)

      const batchResults = await Promise.all(
        batch.map((id) =>
          this.fetchGalleryInfo(id).catch((err) => {
            console.error(`Failed to fetch gallery ${id}:`, err)
            return null
          })
        )
      )

      const successfulResults = batchResults.filter(
        (g): g is Gallery => g !== null
      )

      return fetchBatchesRecursive(nextBatch, [
        ...accumulated,
        ...successfulResults,
      ])
    }

    return fetchBatchesRecursive(galleryIds, [])
  }
}
