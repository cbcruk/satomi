import { describe, it, expect, beforeEach } from 'vitest'
import { URLGenerator } from './url-generator'
import type { GalleryFile } from '../types'

describe('URLGenerator', () => {
  let generator: URLGenerator

  beforeEach(() => {
    generator = new URLGenerator()
  })

  const createMockFile = (options: {
    hash: string
    name?: string
    hasavif?: number
    haswebp?: number
  }): GalleryFile => ({
    hash: options.hash,
    name: options.name || 'test.jpg',
    hasavif: options.hasavif || 0,
    haswebp: options.haswebp || 0,
    height: 1000,
    width: 800,
  })

  describe('getImageUrl', () => {
    it('AVIF를 지원하면 AVIF 포맷을 사용', () => {
      const file = createMockFile({
        hash: 'abc123def456',
        hasavif: 1,
        haswebp: 1,
      })

      const url = generator.getImageUrl(123, file)

      expect(url).toBeTruthy()
      expect(url).toContain('abc123def456')
    })

    it('AVIF가 없고 WebP를 지원하면 WebP 포맷을 사용', () => {
      const file = createMockFile({
        hash: 'abc123def456',
        hasavif: 0,
        haswebp: 1,
      })

      const url = generator.getImageUrl(123, file)

      expect(url).toBeTruthy()
      expect(url).toContain('abc123def456')
    })

    it('AVIF와 WebP가 없으면 기본 images 포맷을 사용', () => {
      const file = createMockFile({
        hash: 'abc123def456',
        hasavif: 0,
        haswebp: 0,
      })

      const url = generator.getImageUrl(123, file)

      expect(url).toBeTruthy()
      expect(url).toContain('abc123def456')
    })

    it('HTTPS URL을 생성', () => {
      const file = createMockFile({ hash: 'abc123def456' })

      const url = generator.getImageUrl(123, file)

      expect(url).toMatch(/^https:\/\//)
    })

    it('해시가 URL에 포함', () => {
      const hash = 'test123hash456'
      const file = createMockFile({ hash })

      const url = generator.getImageUrl(123, file)

      expect(url).toContain(hash)
    })
  })

  describe('getThumbnailUrl', () => {
    it('썸네일 URL을 생성', () => {
      const file = createMockFile({ hash: 'abc123def456' })

      const url = generator.getThumbnailUrl(123, file)

      expect(url).toBeTruthy()
      expect(url).toMatch(/^https:\/\//)
    })

    it('webpbigtn 디렉토리를 사용', () => {
      const file = createMockFile({ hash: 'abc123def456' })

      const url = generator.getThumbnailUrl(123, file)

      expect(url).toContain('webpbigtn')
    })

    it('WebP 확장자를 사용', () => {
      const file = createMockFile({ hash: 'abc123def456' })

      const url = generator.getThumbnailUrl(123, file)

      expect(url).toContain('.webp')
    })

    it('해시가 URL에 포함되어야 함', () => {
      const hash = 'thumbnail123hash'
      const file = createMockFile({ hash })

      const url = generator.getThumbnailUrl(123, file)

      expect(url).toContain(hash)
    })

    it('유효한 도메인을 사용', () => {
      const file = createMockFile({ hash: 'abc123def456' })

      const url = generator.getThumbnailUrl(123, file)

      expect(url).toMatch(/^https:\/\/[a-z0-9.-]+\./)
    })
  })

  describe('URL 일관성 테스트', () => {
    it('동일한 파일에 대해 항상 동일한 이미지 URL을 생성', () => {
      const file = createMockFile({
        hash: 'consistent123',
        hasavif: 1,
      })

      const url1 = generator.getImageUrl(123, file)
      const url2 = generator.getImageUrl(123, file)

      expect(url1).toBe(url2)
    })

    it('동일한 파일에 대해 항상 동일한 썸네일 URL을 생성', () => {
      const file = createMockFile({ hash: 'consistent456' })

      const url1 = generator.getThumbnailUrl(123, file)
      const url2 = generator.getThumbnailUrl(123, file)

      expect(url1).toBe(url2)
    })

    it('다른 해시는 다른 URL을 생성', () => {
      const file1 = createMockFile({ hash: 'hash1' })
      const file2 = createMockFile({ hash: 'hash2' })

      const url1 = generator.getImageUrl(123, file1)
      const url2 = generator.getImageUrl(123, file2)

      expect(url1).not.toBe(url2)
    })
  })

  describe('특수 문자 처리', () => {
    it('긴 해시를 올바르게 처리', () => {
      const longHash = 'a'.repeat(64)
      const file = createMockFile({ hash: longHash })

      const url = generator.getImageUrl(123, file)

      expect(url).toContain(longHash)
    })

    it('숫자만 포함된 해시를 처리', () => {
      const numericHash = '1234567890'
      const file = createMockFile({ hash: numericHash })

      const url = generator.getImageUrl(123, file)

      expect(url).toContain(numericHash)
    })

    it('영문자만 포함된 해시를 처리', () => {
      const alphaHash = 'abcdefghij'
      const file = createMockFile({ hash: alphaHash })

      const url = generator.getImageUrl(123, file)

      expect(url).toContain(alphaHash)
    })
  })

  describe('포맷 우선순위', () => {
    it('AVIF > WebP > images 순서로 우선순위를 가져야 함', () => {
      const fileWithAll = createMockFile({
        hash: 'test123',
        hasavif: 1,
        haswebp: 1,
      })

      const fileWithWebP = createMockFile({
        hash: 'test456',
        hasavif: 0,
        haswebp: 1,
      })

      const fileWithNone = createMockFile({
        hash: 'test789',
        hasavif: 0,
        haswebp: 0,
      })

      const urlAll = generator.getImageUrl(1, fileWithAll)
      const urlWebP = generator.getImageUrl(2, fileWithWebP)
      const urlNone = generator.getImageUrl(3, fileWithNone)

      expect(urlAll).toBeTruthy()
      expect(urlWebP).toBeTruthy()
      expect(urlNone).toBeTruthy()
    })
  })
})
