import fetch from 'node-fetch'
import { BinaryParser } from '../utils/binary-parser'
import { HashUtil } from '../utils/hash'
import { BTreeNode, SearchSuggestion, IndexData } from '../types'
import { DEFAULT_CONFIG } from '../constants/config'

export class SearchEngine {
  private tagIndexDomain: string
  private domain2: string
  private maxNodeSize: number

  private static readonly HTTP_PARTIAL_CONTENT = 206
  private static readonly MAX_SEARCH_SUGGESTIONS = 100
  private static readonly BTREE_ROOT_ADDRESS = 0
  private static readonly FIELD_GALLERIES = 'galleries'
  private static readonly INDEX_TYPE_GALLERIES = 'galleriesindex'
  private static readonly INDEX_TYPE_TAG = 'tagindex'

  constructor() {
    this.tagIndexDomain = DEFAULT_CONFIG.tagIndexDomain
    this.domain2 = DEFAULT_CONFIG.domain2
    this.maxNodeSize = DEFAULT_CONFIG.maxNodeSize
  }

  /**
   * 필드 타입에 따라 적절한 도메인을 반환합니다.
   *
   * @param field 필드 이름 또는 인덱스 타입
   * @returns 도메인 문자열
   */
  private getDomainForField(field: string): string {
    return field === SearchEngine.FIELD_GALLERIES ||
      field === SearchEngine.INDEX_TYPE_GALLERIES
      ? this.domain2
      : this.tagIndexDomain
  }

  /**
   * 필드 타입에 따라 인덱스 타입을 반환합니다.
   *
   * @param field 필드 이름
   * @returns 인덱스 타입 ('galleriesindex' 또는 'tagindex')
   */
  private getIndexTypeForField(field: string): string {
    return field === SearchEngine.FIELD_GALLERIES
      ? SearchEngine.INDEX_TYPE_GALLERIES
      : SearchEngine.INDEX_TYPE_TAG
  }

  /**
   * 검색어를 정규화합니다 (언더스코어를 공백으로, 소문자 변환).
   *
   * @param query 원본 검색어
   * @returns 정규화된 검색어
   */
  private normalizeQuery(query: string): string {
    return query.replace(/_/g, ' ').toLowerCase()
  }

  /**
   * URL에서 바이트 범위를 가져옵니다.
   *
   * @param url 가져올 URL
   * @param start 시작 바이트 (포함)
   * @param end 종료 바이트 (포함)
   * @returns 요청된 범위의 `ArrayBuffer`
   */
  private async fetchRange(
    url: string,
    start: number,
    end: number
  ): Promise<ArrayBuffer> {
    const response = await fetch(url, {
      headers: {
        Range: `bytes=${start}-${end}`,
        'Accept-Encoding': 'identity', // 바이너리 데이터에 대한 압축 비활성화
      },
    })

    if (!response.ok && response.status !== SearchEngine.HTTP_PARTIAL_CONTENT) {
      throw new Error(
        `Failed to fetch ${url}: ${response.status} ${response.statusText}`
      )
    }

    return await response.arrayBuffer()
  }

  /**
   * 인덱스 파일의 특정 주소에서 B-트리 노드를 가져옵니다.
   *
   * @param field 필드 이름 (예: 'global', 'tag', 'galleries')
   * @param address 인덱스 파일의 바이트 주소
   * @param version 인덱스 버전 문자열
   * @returns 디코딩된 BTreeNode 또는 null
   */
  private async getNodeAtAddress(
    field: string,
    address: number,
    version: string
  ): Promise<BTreeNode | null> {
    const domain = this.getDomainForField(field)
    const indexType = this.getIndexTypeForField(field)
    const url = `https://${domain}/${indexType}/${field}.${version}.index`

    try {
      const buffer = await this.fetchRange(
        url,
        address,
        address + this.maxNodeSize - 1
      )
      const nodeData = new Uint8Array(buffer)

      return BinaryParser.decodeNode(nodeData)
    } catch (error) {
      console.error(`Failed to get node at address ${address}:`, error)
      return null
    }
  }

  /**
   * B-트리에서 키를 검색합니다.
   *
   * @param field 필드 이름
   * @param key 검색할 키 (해시된 용어)
   * @param node 현재 노드
   * @param version 인덱스 버전
   * @returns `IndexData [offset, length]` 또는 찾지 못한 경우 `null`
   */
  private async bTreeSearch(
    field: string,
    key: Uint8Array,
    node: BTreeNode | null,
    version: string
  ): Promise<IndexData | null> {
    if (!node || node.keys.length === 0) {
      return null
    }

    const [found, index] = this.locateKey(key, node)

    if (found) {
      const [offset, length] = node.datas[index]

      return {
        offset,
        length,
      }
    }

    if (this.isLeaf(node)) {
      return null
    }

    if (node.subnodeAddresses[index] === 0) {
      console.error('Non-root node address is 0')
      return null
    }

    const subnode = await this.getNodeAtAddress(
      field,
      node.subnodeAddresses[index],
      version
    )

    return await this.bTreeSearch(field, key, subnode, version)
  }

  /**
   * B-트리 노드에서 키를 찾습니다.
   *
   * @param key 찾을 키
   * @param node 검색할 노드
   * @returns `[found, index]` found는 정확히 일치하면 true, index는 위치
   */
  private locateKey(key: Uint8Array, node: BTreeNode): [boolean, number] {
    const locateKeyRecursive = (
      index: number,
      lastCmpResult: number
    ): [boolean, number] => {
      if (index >= node.keys.length) {
        return [lastCmpResult === 0, index]
      }

      const cmpResult = HashUtil.compareArrayBuffers(key, node.keys[index])

      if (cmpResult <= 0) {
        return [cmpResult === 0, index]
      }

      return locateKeyRecursive(index + 1, cmpResult)
    }

    return locateKeyRecursive(0, -1)
  }

  /**
   * 노드가 리프 노드인지 확인합니다. (자식이 없음)
   *
   * @param node 확인할 노드
   * @returns 리프이면 `true`, 그렇지 않으면 `false`
   */
  private isLeaf(node: BTreeNode): boolean {
    for (const addr of node.subnodeAddresses) {
      if (addr !== 0) {
        return false
      }
    }

    return true
  }

  /**
   * 서버에서 인덱스 버전을 가져옵니다.
   *
   * @param indexName 인덱스 이름 (예: 'tagindex', 'galleriesindex')
   * @returns 버전 문자열
   */
  private async getIndexVersion(indexName: string): Promise<string> {
    const domain = this.getDomainForField(indexName)
    const url = `https://${domain}/${indexName}/version?_=${Date.now()}`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Failed to get index version: ${response.status}`)
    }

    return await response.text()
  }

  /**
   * 검색어에 대한 검색 제안을 가져옵니다.
   *
   * @param query 검색어
   * @param field 검색할 필드 (기본값: 'global')
   * @returns 검색 제안 배열
   */
  async getSuggestionsForQuery(
    query: string,
    field: string = 'global'
  ): Promise<SearchSuggestion[]> {
    const normalizedQuery = this.normalizeQuery(query)
    const url = `https://${this.tagIndexDomain}/${field}.json`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Failed to fetch suggestions: ${response.status}`)
    }

    const data = (await response.json()) as [string, number, string][]

    return data
      .filter(([tag]) => tag.toLowerCase().includes(normalizedQuery))
      .map(([tag, count, ns]) => ({
        tag,
        count,
        ns,
      }))
      .slice(0, SearchEngine.MAX_SEARCH_SUGGESTIONS)
  }

  /**
   * 태그 검색어에 대한 갤러리 ID를 가져옵니다.
   *
   * @param query 태그 검색어
   * @returns 갤러리 ID 배열
   */
  async getGalleryIdsForTag(query: string): Promise<number[]> {
    const normalizedQuery = this.normalizeQuery(query)

    const version = await this.getIndexVersion(
      SearchEngine.INDEX_TYPE_GALLERIES
    )
    const key = HashUtil.hashTerm(normalizedQuery)

    const rootNode = await this.getNodeAtAddress(
      SearchEngine.FIELD_GALLERIES,
      SearchEngine.BTREE_ROOT_ADDRESS,
      version
    )

    if (!rootNode) {
      return []
    }

    const data = await this.bTreeSearch(
      SearchEngine.FIELD_GALLERIES,
      key,
      rootNode,
      version
    )

    if (!data) {
      return []
    }

    const url = `https://${this.domain2}/${SearchEngine.INDEX_TYPE_GALLERIES}/${SearchEngine.FIELD_GALLERIES}.${version}.data`
    const buffer = await this.fetchRange(
      url,
      data.offset,
      data.offset + data.length - 1
    )

    return BinaryParser.parseGalleryIdsData(buffer)
  }
}
