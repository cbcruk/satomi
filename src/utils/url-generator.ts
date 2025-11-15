import { GalleryFile } from '../types'
import { DEFAULT_CONFIG } from '../constants/config'
import { gg } from './gg'

export class URLGenerator {
  private domain2: string

  private static readonly HEX_RADIX = 16
  private static readonly HASH_PATTERN_LENGTH = 61
  private static readonly ASCII_CHAR_CODE_A = 97

  private static readonly FORMAT_WEBP = 'webp'
  private static readonly FORMAT_AVIF = 'avif'
  private static readonly FORMAT_IMAGES = 'images'
  private static readonly DIR_WEBPBIGTN = 'webpbigtn'
  private static readonly BASE_THUMBNAIL = 'tn'

  private static readonly SUBDOMAIN_PREFIX_WEBP = 'w'
  private static readonly SUBDOMAIN_PREFIX_AVIF = 'a'

  constructor() {
    this.domain2 = DEFAULT_CONFIG.domain2
  }

  /**
   * 디렉토리 타입에서 서브도메인 접두사를 가져옵니다.
   *
   * @param dir 디렉토리 타입
   * @returns 서브도메인 접두사 ('w', 'a', 또는 빈 문자열)
   */
  private getSubdomainPrefixFromDir(dir?: string): string {
    if (dir === URLGenerator.FORMAT_WEBP) {
      return URLGenerator.SUBDOMAIN_PREFIX_WEBP
    }

    if (dir === URLGenerator.FORMAT_AVIF) {
      return URLGenerator.SUBDOMAIN_PREFIX_AVIF
    }

    return ''
  }

  /**
   * URL 해시에서 서브도메인을 가져옵니다.
   *
   * @param url 이미지 URL
   * @param base 기본 서브도메인 (예: 썸네일의 경우 'tn')
   * @param dir 디렉토리 타입 (예: 'webp', 'avif')
   * @returns 서브도메인 문자열
   */
  private subdomainFromUrl(url: string, base?: string, dir?: string): string {
    const prefix = base ? '' : this.getSubdomainPrefixFromDir(dir)

    const hashPattern = new RegExp(
      `/[0-9a-f]{${URLGenerator.HASH_PATTERN_LENGTH}}([0-9a-f]{2})([0-9a-f])`
    )
    const match = hashPattern.exec(url)

    if (!match) {
      return prefix
    }

    const hashValue = parseInt(match[2] + match[1], URLGenerator.HEX_RADIX)

    if (isNaN(hashValue)) {
      return prefix
    }

    if (base) {
      return (
        String.fromCharCode(URLGenerator.ASCII_CHAR_CODE_A + gg.m(hashValue)) +
        base
      )
    }

    return prefix + (1 + gg.m(hashValue))
  }

  /**
   * 올바른 서브도메인으로 URL을 재작성합니다.
   *
   * @param url 원본 URL
   * @param base 기본 서브도메인
   * @param dir 디렉토리 타입
   * @returns 재작성된 URL
   */
  private urlFromUrl(url: string, base?: string, dir?: string): string {
    const subdomain = this.subdomainFromUrl(url, base, dir)

    return url.replace(
      /\/\/..?\.(?:gold-usergeneratedcontent\.net|hitomi\.la)\//,
      `//${subdomain}.${this.domain2}/`
    )
  }

  /**
   * 해시에서 전체 경로를 가져옵니다.
   *
   * @param hash 이미지 해시
   * @returns 전체 경로 문자열
   */
  private fullPathFromHash(hash: string): string {
    return gg.b + gg.s(hash) + '/' + hash
  }

  /**
   * 해시에서 실제 전체 경로를 가져옵니다 (대체 방법).
   *
   * @param hash 이미지 해시
   * @returns 전체 경로 문자열
   */
  private realFullPathFromHash(hash: string): string {
    return hash.replace(/^.*(..)(.)$/, '$2/$1/' + hash)
  }

  /**
   * 디렉토리가 특수 포맷인지 확인합니다 (webp, avif는 경로에 포함되지 않음).
   *
   * @param dir 디렉토리
   * @returns 특수 포맷이면 true
   */
  private isSpecialFormat(dir?: string): boolean {
    return dir === URLGenerator.FORMAT_WEBP || dir === URLGenerator.FORMAT_AVIF
  }

  /**
   * 이미지 해시에서 URL을 생성합니다.
   *
   * @param galleryId 갤러리 ID
   * @param image 갤러리 파일 객체
   * @param dir 디렉토리 (선택사항)
   * @param ext 확장자 (선택사항)
   * @returns 이미지 URL
   */
  urlFromHash(
    _galleryId: number,
    image: GalleryFile,
    dir?: string,
    ext?: string
  ): string {
    const extension = ext || dir || image.name.split('.').pop()
    const dirPath = this.isSpecialFormat(dir) || !dir ? '' : dir + '/'

    return `https://a.${this.domain2}/${dirPath}${this.fullPathFromHash(
      image.hash
    )}.${extension}`
  }

  /**
   * 올바른 서브도메인으로 URL을 생성합니다.
   *
   * @param galleryId 갤러리 ID
   * @param image 갤러리 파일 객체
   * @param dir 디렉토리 (선택사항)
   * @param ext 확장자 (선택사항)
   * @param base 기본 서브도메인 (선택사항)
   * @returns 올바른 서브도메인을 포함한 이미지 URL
   */
  urlFromUrlFromHash(
    galleryId: number,
    image: GalleryFile,
    dir?: string,
    ext?: string,
    base?: string
  ): string {
    if (base === URLGenerator.BASE_THUMBNAIL) {
      const url = `https://a.${this.domain2}/${dir}/${this.realFullPathFromHash(
        image.hash
      )}.${ext}`

      return this.urlFromUrl(url, base)
    }

    const url = this.urlFromHash(galleryId, image, dir, ext)

    return this.urlFromUrl(url, base, dir)
  }

  /**
   * 이미지 파일의 선호 포맷을 결정합니다.
   *
   * @param image 갤러리 파일 객체
   * @returns 포맷 문자열 ('avif', 'webp', 또는 'images')
   */
  private getPreferredImageFormat(image: GalleryFile): string {
    if (image.hasavif) {
      return URLGenerator.FORMAT_AVIF
    }

    if (image.haswebp) {
      return URLGenerator.FORMAT_WEBP
    }

    return URLGenerator.FORMAT_IMAGES
  }

  /**
   * 썸네일 URL을 생성합니다.
   *
   * @param galleryId 갤러리 ID
   * @param image 갤러리 파일 객체
   * @returns 썸네일 URL
   */
  getThumbnailUrl(galleryId: number, image: GalleryFile): string {
    return this.urlFromUrlFromHash(
      galleryId,
      image,
      URLGenerator.DIR_WEBPBIGTN,
      URLGenerator.FORMAT_WEBP,
      URLGenerator.BASE_THUMBNAIL
    )
  }

  /**
   * 전체 이미지 URL을 생성합니다.
   *
   * @param galleryId 갤러리 ID
   * @param image 갤러리 파일 객체
   * @returns 전체 이미지 URL
   */
  getImageUrl(galleryId: number, image: GalleryFile): string {
    const format = this.getPreferredImageFormat(image)

    return this.urlFromUrlFromHash(galleryId, image, format)
  }
}
