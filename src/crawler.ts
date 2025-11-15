import { SearchEngine } from './core/search-engine'
import { GalleryFetcher } from './core/gallery-fetcher'
import { URLGenerator } from './utils/url-generator'
import { Gallery, SearchSuggestion, SearchState } from './types'

export class HitomiCrawler {
  private searchEngine: SearchEngine
  private galleryFetcher: GalleryFetcher
  private urlGenerator: URLGenerator

  private static readonly DEFAULT_PAGE = 1
  private static readonly DEFAULT_PER_PAGE = 25
  private static readonly DEFAULT_CONCURRENCY = 5

  private static readonly FIELD_GLOBAL = 'global'
  private static readonly LANGUAGE_ALL = 'all'
  private static readonly AREA_TAG = 'tag'
  private static readonly TAG_INDEX = 'index'
  private static readonly ORDERBY_POPULAR = 'popular'

  private static readonly GENDER_TAG_PREFIXES = ['female', 'male']

  constructor() {
    this.searchEngine = new SearchEngine()
    this.galleryFetcher = new GalleryFetcher()
    this.urlGenerator = new URLGenerator()
  }

  /**
   * 페이지네이션 결과 객체를 생성합니다.
   *
   * @param galleries 갤러리 배열
   * @param totalItems 전체 항목 수
   * @param perPage 페이지당 항목 수
   * @returns 페이지네이션 정보를 포함한 객체
   */
  private buildPaginatedResult(
    galleries: Gallery[],
    totalItems: number,
    perPage: number
  ): { galleries: Gallery[]; totalPages: number; totalItems: number } {
    return {
      galleries,
      totalPages: Math.ceil(totalItems / perPage),
      totalItems,
    }
  }

  /**
   * 태그 문자열에서 영역과 태그명을 파싱합니다.
   *
   * @param tag 태그 문자열 (예: 'female:glasses', 'artist:akira')
   * @returns 파싱된 영역과 태그명
   */
  private parseTagNamespace(tag: string): { area: string; tagName: string } {
    if (!tag.includes(':')) {
      return { area: HitomiCrawler.AREA_TAG, tagName: tag }
    }

    const [prefix, name] = tag.split(':')

    const area = HitomiCrawler.GENDER_TAG_PREFIXES.includes(prefix)
      ? HitomiCrawler.AREA_TAG
      : prefix

    return { area, tagName: name }
  }

  /**
   * 태그/작가/시리즈를 검색합니다.
   *
   * @param query 검색어
   * @param field 검색할 필드 (기본값: 'global')
   * @returns 검색 제안 배열
   * @example
   * ```ts
   * const results = await crawler.search('schoolgirl');
   * const artistResults = await crawler.search('artist:akira', 'artist');
   * ```
   */
  async search(
    query: string,
    field: string = HitomiCrawler.FIELD_GLOBAL
  ): Promise<SearchSuggestion[]> {
    return await this.searchEngine.getSuggestionsForQuery(query, field)
  }

  /**
   * 특정 태그에 대한 갤러리 ID를 가져옵니다.
   *
   * @param tag 태그 이름 (예: 'female:schoolgirl_uniform')
   * @returns 갤러리 ID 배열
   * @example
   * ```ts
   * const galleryIds = await crawler.getGalleryIdsByTag('female:glasses');
   * ```
   */
  async getGalleryIdsByTag(tag: string): Promise<number[]> {
    return await this.searchEngine.getGalleryIdsForTag(tag)
  }

  /**
   * ID로 갤러리 정보를 가져옵니다.
   *
   * @param galleryId 갤러리 ID
   * @returns 메타데이터를 포함한 갤러리 객체
   * @example
   * ```ts
   * const gallery = await crawler.getGallery(123456);
   * console.log(gallery.title, gallery.tags);
   * ```
   */
  async getGallery(galleryId: number): Promise<Gallery> {
    return await this.galleryFetcher.fetchGalleryInfo(galleryId)
  }

  /**
   * ID로 여러 갤러리를 가져옵니다.
   *
   * @param galleryIds 갤러리 ID 배열
   * @param concurrency 최대 동시 요청 수
   * @returns 갤러리 객체 배열
   * @example
   * ```ts
   * const galleries = await crawler.getGalleries([123, 456, 789], 10);
   * ```
   */
  async getGalleries(
    galleryIds: number[],
    concurrency: number = HitomiCrawler.DEFAULT_CONCURRENCY
  ): Promise<Gallery[]> {
    return await this.galleryFetcher.fetchMultipleGalleryInfos(
      galleryIds,
      concurrency
    )
  }

  /**
   * 모든 갤러리를 가져옵니다 (최신순).
   *
   * @param page 페이지 번호 (1부터 시작)
   * @param perPage 페이지당 갤러리 수
   * @param language 언어 필터 (기본값: 'all', 한국 갤러리는 'korean' 사용)
   * @returns 갤러리와 페이지네이션 정보를 포함한 객체
   * @example
   * ```ts
   * const result = await crawler.getAllGalleries(1, 25);
   * const koreanResult = await crawler.getAllGalleries(1, 25, 'korean');
   * ```
   */
  async getAllGalleries(
    page: number = HitomiCrawler.DEFAULT_PAGE,
    perPage: number = HitomiCrawler.DEFAULT_PER_PAGE,
    language: string = HitomiCrawler.LANGUAGE_ALL
  ): Promise<{ galleries: Gallery[]; totalPages: number; totalItems: number }> {
    const state: SearchState = {
      tag: HitomiCrawler.TAG_INDEX,
      language,
      page,
    }

    const { galleryIds, totalItems } =
      await this.galleryFetcher.fetchGalleryIdsPaginated(state, page, perPage)

    const galleries = await this.galleryFetcher.fetchMultipleGalleryInfos(
      galleryIds
    )

    return this.buildPaginatedResult(galleries, totalItems, perPage)
  }

  /**
   * 태그로 갤러리를 페이지네이션하여 가져옵니다.
   *
   * @param tag 태그 이름
   * @param page 페이지 번호
   * @param perPage 페이지당 갤러리 수
   * @param language 언어 필터 (기본값: 'all')
   * @returns 갤러리와 페이지네이션 정보를 포함한 객체
   * @example
   * ```ts
   * const result = await crawler.getGalleriesByTag('female:glasses', 1, 25, 'korean');
   * ```
   */
  async getGalleriesByTag(
    tag: string,
    page: number = HitomiCrawler.DEFAULT_PAGE,
    perPage: number = HitomiCrawler.DEFAULT_PER_PAGE,
    language: string = HitomiCrawler.LANGUAGE_ALL
  ): Promise<{ galleries: Gallery[]; totalPages: number; totalItems: number }> {
    const { area, tagName } = this.parseTagNamespace(tag)

    const state: SearchState = {
      area,
      tag: tagName,
      language,
      page,
    }

    const { galleryIds, totalItems } =
      await this.galleryFetcher.fetchGalleryIdsPaginated(state, page, perPage)

    const galleries = await this.galleryFetcher.fetchMultipleGalleryInfos(
      galleryIds
    )

    return this.buildPaginatedResult(galleries, totalItems, perPage)
  }

  /**
   * 인기 갤러리를 가져옵니다.
   *
   * @param timeframe 'today', 'week', 'month', 또는 'year'
   * @param page 페이지 번호
   * @param perPage 페이지당 갤러리 수
   * @returns 갤러리와 페이지네이션 정보를 포함한 객체
   * @example
   * ```ts
   * const popular = await crawler.getPopularGalleries('week');
   * ```
   */
  async getPopularGalleries(
    timeframe: 'today' | 'week' | 'month' | 'year' = 'week',
    page: number = HitomiCrawler.DEFAULT_PAGE,
    perPage: number = HitomiCrawler.DEFAULT_PER_PAGE
  ): Promise<{ galleries: Gallery[]; totalPages: number; totalItems: number }> {
    const state: SearchState = {
      tag: timeframe,
      language: HitomiCrawler.LANGUAGE_ALL,
      orderby: HitomiCrawler.ORDERBY_POPULAR,
      orderbykey: timeframe,
      page,
    }

    const { galleryIds, totalItems } =
      await this.galleryFetcher.fetchGalleryIdsPaginated(state, page, perPage)

    const galleries = await this.galleryFetcher.fetchMultipleGalleryInfos(
      galleryIds
    )

    return this.buildPaginatedResult(galleries, totalItems, perPage)
  }

  /**
   * 갤러리의 이미지 URL을 가져옵니다.
   *
   * @param gallery 갤러리 객체
   * @returns 이미지 URL 배열
   * @example
   * ```ts
   * const gallery = await crawler.getGallery(123456);
   * const imageUrls = crawler.getImageUrls(gallery);
   * ```
   */
  getImageUrls(gallery: Gallery): string[] {
    return gallery.files.map((file) =>
      this.urlGenerator.getImageUrl(gallery.id, file)
    )
  }

  /**
   * 갤러리의 썸네일 URL을 가져옵니다.
   *
   * @param gallery 갤러리 객체
   * @returns 썸네일 URL 배열
   * @example
   * ```ts
   * const gallery = await crawler.getGallery(123456);
   * const thumbnailUrls = crawler.getThumbnailUrls(gallery);
   * ```
   */
  getThumbnailUrls(gallery: Gallery): string[] {
    return gallery.files.map((file) =>
      this.urlGenerator.getThumbnailUrl(gallery.id, file)
    )
  }
}
