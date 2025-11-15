import { describe, it, expect, beforeAll } from 'vitest'
import { HitomiCrawler } from './crawler'

describe('HitomiCrawler 통합 테스트', () => {
  let crawler: HitomiCrawler

  beforeAll(() => {
    crawler = new HitomiCrawler()
  })

  describe('search', () => {
    it('인기 태그를 검색하고 결과를 반환', async () => {
      const results = await crawler.search('female')

      expect(results).toBeDefined()
      expect(Array.isArray(results)).toBe(true)

      if (results.length > 0) {
        expect(results[0]).toHaveProperty('tag')
        expect(results[0]).toHaveProperty('count')
        expect(results[0]).toHaveProperty('ns')
        expect(typeof results[0].count).toBe('number')
      }
    })

    it('존재하지 않는 태그는 빈 배열을 반환', async () => {
      const results = await crawler.search('nonexistenttag123456')

      expect(results).toEqual([])
    })
  })

  describe('getGalleryIdsByTag', () => {
    it('인기 태그 "doujinshi"의 갤러리 ID를 가져온다', async () => {
      const ids = await crawler.getGalleryIdsByTag('doujinshi')

      expect(ids).toBeDefined()
      expect(Array.isArray(ids)).toBe(true)
      expect(ids.length).toBeGreaterThan(0)
      expect(typeof ids[0]).toBe('number')
    })

    it('존재하지 않는 태그는 빈 배열을 반환', async () => {
      const ids = await crawler.getGalleryIdsByTag('nonexistenttag123456')

      expect(ids).toEqual([])
    })
  })

  describe('getAllGalleries', () => {
    it('모든 갤러리를 가져온다 (첫 페이지)', async () => {
      const result = await crawler.getAllGalleries(1, 3)

      expect(result).toBeDefined()
      expect(result).toHaveProperty('galleries')
      expect(result).toHaveProperty('totalPages')
      expect(result).toHaveProperty('totalItems')
      expect(Array.isArray(result.galleries)).toBe(true)
      expect(result.totalItems).toBeGreaterThan(0)
      expect(result.totalPages).toBeGreaterThan(0)

      if (result.galleries.length > 0) {
        const gallery = result.galleries[0]

        expect(gallery).toHaveProperty('id')
        expect(gallery).toHaveProperty('title')
        expect(gallery).toHaveProperty('type')
        expect(gallery).toHaveProperty('language')
        expect(gallery).toHaveProperty('tags')
        expect(gallery).toHaveProperty('files')
      }
    })

    it('한국어 갤러리만 가져온다', async () => {
      const result = await crawler.getAllGalleries(1, 3, 'korean')

      expect(result).toBeDefined()
      expect(result.totalItems).toBeGreaterThan(0)
      expect(Array.isArray(result.galleries)).toBe(true)

      result.galleries.forEach((gallery) => {
        expect(gallery.language).toBe('korean')
      })
    })
  })

  describe('getGalleriesByTag', () => {
    it('태그별 갤러리를 가져온다', async () => {
      const result = await crawler.getGalleriesByTag('doujinshi', 1, 3)

      expect(result).toBeDefined()
      expect(result).toHaveProperty('galleries')
      expect(result).toHaveProperty('totalPages')
      expect(result).toHaveProperty('totalItems')
      expect(Array.isArray(result.galleries)).toBe(true)

      if (result.galleries.length > 0) {
        const gallery = result.galleries[0]

        expect(gallery).toHaveProperty('id')
        expect(gallery).toHaveProperty('title')
        expect(gallery).toHaveProperty('type')
        expect(gallery.type).toBe('doujinshi')
      }
    })

    // 참고: 일부 태그+언어 조합은 nozomi 파일이 없을 수 있음
    // 환경에 따라 달라지므로 이 테스트는 건너뜀
    it.skip('태그와 언어 필터로 갤러리를 가져온다', async () => {
      const result = await crawler.getGalleriesByTag(
        'doujinshi',
        1,
        3,
        'korean'
      )

      expect(result).toBeDefined()
      expect(Array.isArray(result.galleries)).toBe(true)

      result.galleries.forEach((gallery) => {
        expect(gallery.language).toBe('korean')
        expect(gallery.type).toBe('doujinshi')
      })
    })
  })

  describe('getGallery', () => {
    it('ID로 특정 갤러리를 가져온다', async () => {
      const galleryId = 2998774
      const gallery = await crawler.getGallery(galleryId)

      expect(gallery).toBeDefined()
      // 참고: API는 id를 문자열 또는 숫자로 반환하므로 비교를 위해 정규화
      expect(String(gallery.id)).toBe(String(galleryId))
      expect(gallery).toHaveProperty('title')
      expect(gallery).toHaveProperty('type')
      expect(gallery).toHaveProperty('language')
      expect(gallery).toHaveProperty('tags')
      expect(gallery).toHaveProperty('files')
      expect(Array.isArray(gallery.tags)).toBe(true)
      expect(Array.isArray(gallery.files)).toBe(true)
    })
  })

  describe('getImageUrls', () => {
    it('갤러리의 이미지 URL을 생성', async () => {
      const galleryId = 2998774
      const gallery = await crawler.getGallery(galleryId)

      const imageUrls = crawler.getImageUrls(gallery)

      expect(imageUrls).toBeDefined()
      expect(Array.isArray(imageUrls)).toBe(true)
      expect(imageUrls.length).toBe(gallery.files.length)

      if (imageUrls.length > 0) {
        expect(imageUrls[0]).toMatch(/^https?:\/\//)
      }
    })
  })

  describe('getThumbnailUrls', () => {
    it('갤러리의 썸네일 URL을 생성', async () => {
      const galleryId = 2998774
      const gallery = await crawler.getGallery(galleryId)

      const thumbnailUrls = crawler.getThumbnailUrls(gallery)

      expect(thumbnailUrls).toBeDefined()
      expect(Array.isArray(thumbnailUrls)).toBe(true)
      expect(thumbnailUrls.length).toBe(gallery.files.length)

      if (thumbnailUrls.length > 0) {
        expect(thumbnailUrls[0]).toMatch(/^https?:\/\//)
      }
    })
  })

  describe('getPopularGalleries', () => {
    // 참고: 인기 갤러리 엔드포인트는 항상 nozomi 파일을 사용할 수 없을 수 있음
    // 환경에 따라 달라지므로 이 테스트들은 건너뜀
    it.skip('이번 주 인기 갤러리를 가져온다', async () => {
      const result = await crawler.getPopularGalleries('week', 1, 3)

      expect(result).toBeDefined()
      expect(result).toHaveProperty('galleries')
      expect(result).toHaveProperty('totalPages')
      expect(result).toHaveProperty('totalItems')
      expect(Array.isArray(result.galleries)).toBe(true)
    })

    it.skip('오늘의 인기 갤러리를 가져온다', async () => {
      const result = await crawler.getPopularGalleries('today', 1, 3)

      expect(result).toBeDefined()
      expect(Array.isArray(result.galleries)).toBe(true)
    })
  })
})
