import { describe, it, expect } from 'vitest'
import { HashUtil } from './hash'

describe('HashUtil', () => {
  describe('hashTerm', () => {
    it('동일한 문자열은 동일한 해시를 생성', () => {
      const term = 'test-term'
      const hash1 = HashUtil.hashTerm(term)
      const hash2 = HashUtil.hashTerm(term)

      expect(hash1).toEqual(hash2)
    })

    it('다른 문자열은 다른 해시를 생성', () => {
      const hash1 = HashUtil.hashTerm('term1')
      const hash2 = HashUtil.hashTerm('term2')

      expect(hash1).not.toEqual(hash2)
    })

    it('4바이트 Uint8Array를 반환', () => {
      const hash = HashUtil.hashTerm('test')

      expect(hash).toBeInstanceOf(Uint8Array)
      expect(hash.byteLength).toBe(4)
    })

    it('빈 문자열도 해시를 생성', () => {
      const hash = HashUtil.hashTerm('')

      expect(hash).toBeInstanceOf(Uint8Array)
      expect(hash.byteLength).toBe(4)
    })

    it('유니코드 문자열을 올바르게 해시', () => {
      const hash1 = HashUtil.hashTerm('한글')
      const hash2 = HashUtil.hashTerm('日本語')
      const hash3 = HashUtil.hashTerm('中文')

      expect(hash1).toBeInstanceOf(Uint8Array)
      expect(hash2).toBeInstanceOf(Uint8Array)
      expect(hash3).toBeInstanceOf(Uint8Array)

      expect(hash1).not.toEqual(hash2)
      expect(hash2).not.toEqual(hash3)
      expect(hash1).not.toEqual(hash3)
    })
  })

  describe('compareArrayBuffers', () => {
    it('동일한 배열은 0을 반환', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4])
      const arr2 = new Uint8Array([1, 2, 3, 4])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(0)
    })

    it('첫 번째 배열이 작으면 -1을 반환', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4])
      const arr2 = new Uint8Array([1, 2, 4, 4])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(-1)
    })

    it('첫 번째 배열이 크면 1을 반환', () => {
      const arr1 = new Uint8Array([1, 2, 4, 4])
      const arr2 = new Uint8Array([1, 2, 3, 4])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(1)
    })

    it('첫 번째 바이트부터 비교', () => {
      const arr1 = new Uint8Array([1, 0, 0, 0])
      const arr2 = new Uint8Array([2, 0, 0, 0])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(-1)
    })

    it('중간 바이트에서 차이를 감지', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4])
      const arr2 = new Uint8Array([1, 2, 5, 4])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(-1)
    })

    it('빈 배열은 동일하다고 판단', () => {
      const arr1 = new Uint8Array([])
      const arr2 = new Uint8Array([])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(0)
    })

    it('길이가 다른 배열을 비교할 때 짧은 길이까지만 비교', () => {
      const arr1 = new Uint8Array([1, 2, 3])
      const arr2 = new Uint8Array([1, 2, 3, 4, 5])

      expect(HashUtil.compareArrayBuffers(arr1, arr2)).toBe(0)
    })

    it('사전순 정렬을 지원', () => {
      const arrays = [
        new Uint8Array([3, 0, 0, 0]),
        new Uint8Array([1, 0, 0, 0]),
        new Uint8Array([2, 0, 0, 0]),
      ]

      const sorted = arrays.sort((a, b) => HashUtil.compareArrayBuffers(a, b))

      expect(sorted[0][0]).toBe(1)
      expect(sorted[1][0]).toBe(2)
      expect(sorted[2][0]).toBe(3)
    })
  })

  describe('통합 테스트', () => {
    it('해시된 용어들을 사전순으로 정렬', () => {
      const terms = ['zebra', 'apple', 'banana', 'cherry']
      const hashes = terms.map((term) => ({
        term,
        hash: HashUtil.hashTerm(term),
      }))

      const sorted = hashes.sort((a, b) =>
        HashUtil.compareArrayBuffers(a.hash, b.hash)
      )

      expect(sorted).toHaveLength(4)
      sorted.forEach((item) => {
        expect(terms).toContain(item.term)
      })
    })
  })
})
