import { describe, it, expect } from 'vitest'
import { HitomiCrawler } from './crawler'
import type { Gallery, GalleryFile, Tag } from './types'

/**
 * HitomiCrawler 단위 테스트
 *
 * 이 파일은 순수 함수(pure functions)에 대한 단위 테스트만 포함합니다.
 * 실제 API를 호출하는 통합 테스트는 crawler.integration.test.ts를 참조하세요.
 */
describe('HitomiCrawler 단위 테스트', () => {
  const crawler = new HitomiCrawler()

  const createMockGallery = (options: {
    id: number
    title?: string
    type?: string
    language?: string
    tags?: Tag[]
    files?: GalleryFile[]
  }): Gallery => ({
    id: options.id,
    title: options.title || `Test Gallery ${options.id}`,
    type: options.type || 'doujinshi',
    language: options.language || 'korean',
    tags: options.tags || [
      { tag: 'female:test1', ns: 'female' } as Tag,
      { tag: 'male:test2', ns: 'male' } as Tag,
    ],
    files: options.files || [
      {
        name: 'image1.jpg',
        hash: 'abc123def456',
        hasavif: 1,
        haswebp: 1,
        height: 1000,
        width: 800,
      },
      {
        name: 'image2.jpg',
        hash: 'def456ghi789',
        hasavif: 0,
        haswebp: 1,
        height: 1200,
        width: 900,
      },
      {
        name: 'image3.jpg',
        hash: 'ghi789jkl012',
        hasavif: 0,
        haswebp: 0,
        height: 1400,
        width: 1000,
      },
    ],
  })

  describe('getImageUrls', () => {
    it('갤러리 파일들의 이미지 URL을 생성', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const imageUrls = crawler.getImageUrls(mockGallery)

      expect(imageUrls).toBeDefined()
      expect(Array.isArray(imageUrls)).toBe(true)
      expect(imageUrls.length).toBe(mockGallery.files.length)
      expect(imageUrls.length).toBe(3)
    })

    it('모든 URL이 HTTPS 프로토콜을 사용', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const imageUrls = crawler.getImageUrls(mockGallery)

      imageUrls.forEach((url) => {
        expect(url).toMatch(/^https:\/\//)
      })
    })

    it('각 이미지의 해시가 URL에 포함', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const imageUrls = crawler.getImageUrls(mockGallery)

      mockGallery.files.forEach((file, index) => {
        expect(imageUrls[index]).toContain(file.hash)
      })
    })

    it('빈 파일 배열에 대해 빈 URL 배열을 반환', () => {
      const mockGallery = createMockGallery({
        id: 123456,
        files: [],
      })

      const imageUrls = crawler.getImageUrls(mockGallery)

      expect(imageUrls).toEqual([])
    })
  })

  describe('getThumbnailUrls', () => {
    it('갤러리 파일들의 썸네일 URL을 생성', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      expect(thumbnailUrls).toBeDefined()
      expect(Array.isArray(thumbnailUrls)).toBe(true)
      expect(thumbnailUrls.length).toBe(mockGallery.files.length)
      expect(thumbnailUrls.length).toBe(3)
    })

    it('모든 썸네일 URL이 HTTPS 프로토콜을 사용', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      thumbnailUrls.forEach((url) => {
        expect(url).toMatch(/^https:\/\//)
      })
    })

    it('각 썸네일의 해시가 URL에 포함', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      mockGallery.files.forEach((file, index) => {
        expect(thumbnailUrls[index]).toContain(file.hash)
      })
    })

    it('모든 썸네일 URL이 webpbigtn 디렉토리를 사용', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      thumbnailUrls.forEach((url) => {
        expect(url).toContain('webpbigtn')
      })
    })

    it('모든 썸네일 URL이 .webp 확장자를 사용', () => {
      const mockGallery = createMockGallery({ id: 123456 })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      thumbnailUrls.forEach((url) => {
        expect(url).toContain('.webp')
      })
    })

    it('빈 파일 배열에 대해 빈 URL 배열을 반환', () => {
      const mockGallery = createMockGallery({
        id: 123456,
        files: [],
      })

      const thumbnailUrls = crawler.getThumbnailUrls(mockGallery)

      expect(thumbnailUrls).toEqual([])
    })
  })
})
