export interface Gallery {
  id: number
  title: string
  type: string
  language: string
  tags: Tag[]
  files: GalleryFile[]
  languageLocalName?: string
  date?: string
}

export interface GalleryFile {
  hash: string
  hasavif?: number
  haswebp?: number
  height: number
  name: string
  width: number
}

export interface Tag {
  tag: string
  female?: string
  male?: string
  url?: string
}

export interface SearchSuggestion {
  ns: string // 네임스페이스 (예: 'tag', 'artist', 'series')
  tag: string // 태그 이름
  count: number // 갤러리 수
  url?: string // 태그 페이지 URL
}

export interface SearchState {
  area?: string // 'tag', 'artist', 'series' 등
  tag: string // 태그 이름 또는 'index'
  language: string // 언어 코드 또는 'all'
  orderby?: string // 'date' 또는 'popular'
  orderbykey?: string // 'today', 'week', 'month', 'year', 'published'
  page?: number // 페이지 번호
}

export interface BTreeNode {
  keys: Uint8Array[]
  datas: [number, number][] // [offset, length] 쌍
  subnodeAddresses: number[]
}

export interface IndexData {
  offset: number
  length: number
}

export interface LanguageMap {
  [key: string]: string
}

export interface LanguageCodeMap {
  [bitnumber: string]: string
}

export interface HitomiConfig {
  domain: string
  domain2: string
  tagIndexDomain: string
  maxNodeSize: number
  bTreeParameter: number
}
