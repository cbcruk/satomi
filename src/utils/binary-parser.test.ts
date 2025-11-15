import { describe, it, expect } from 'vitest'
import { BinaryParser } from './binary-parser'

describe('BinaryParser', () => {
  describe('parseNozomi', () => {
    it('갤러리 ID가 포함된 .nozomi 파일을 파싱', () => {
      const buffer = new ArrayBuffer(12)
      const view = new DataView(buffer)

      view.setInt32(0, 3618438, false)
      view.setInt32(4, 3618405, false)
      view.setInt32(8, 3618336, false)

      const result = BinaryParser.parseNozomi(buffer)

      expect(result).toEqual([3618438, 3618405, 3618336])
    })

    it('빈 버퍼를 처리', () => {
      const buffer = new ArrayBuffer(0)
      const result = BinaryParser.parseNozomi(buffer)

      expect(result).toEqual([])
    })

    it('단일 갤러리 ID를 처리', () => {
      const buffer = new ArrayBuffer(4)
      const view = new DataView(buffer)

      view.setInt32(0, 1234567, false)

      const result = BinaryParser.parseNozomi(buffer)

      expect(result).toEqual([1234567])
    })
  })

  describe('getUint64', () => {
    it('64비트 부호 없는 정수를 읽음 (빅 엔디안)', () => {
      const buffer = new ArrayBuffer(8)
      const view = new DataView(buffer)

      // 64비트 값 설정: 0x0000000100000002 = 4294967298
      view.setUint32(0, 1, false) // 상위 32비트
      view.setUint32(4, 2, false) // 하위 32비트

      const result = BinaryParser.getUint64(view, 0, false)

      expect(result).toBe(4294967298)
    })

    it('64비트 부호 없는 정수를 읽음 (리틀 엔디안)', () => {
      const buffer = new ArrayBuffer(8)
      const view = new DataView(buffer)

      view.setUint32(0, 2, true) // 하위 32비트
      view.setUint32(4, 1, true) // 상위 32비트

      const result = BinaryParser.getUint64(view, 0, true)

      expect(result).toBe(4294967298)
    })
  })

  describe('parseGalleryIdsData', () => {
    it('데이터 파일에서 갤러리 ID를 파싱', () => {
      // 포맷: [개수 (4바이트)][id1 (4바이트)][id2 (4바이트)]...
      const buffer = new ArrayBuffer(16)
      const view = new DataView(buffer)

      view.setInt32(0, 3, false) // 개수 = 3
      view.setInt32(4, 100, false)
      view.setInt32(8, 200, false)
      view.setInt32(12, 300, false)

      const result = BinaryParser.parseGalleryIdsData(buffer)

      expect(result).toEqual([100, 200, 300])
    })

    it('잘못된 개수에 대해 오류를 발생', () => {
      const buffer = new ArrayBuffer(8)
      const view = new DataView(buffer)

      view.setInt32(0, 0, false) // 잘못된 개수

      expect(() => BinaryParser.parseGalleryIdsData(buffer)).toThrow(
        'Invalid number of gallery IDs'
      )
    })

    it('버퍼 길이 불일치에 대해 오류를 발생', () => {
      const buffer = new ArrayBuffer(12)
      const view = new DataView(buffer)

      view.setInt32(0, 3, false) // 3개의 ID를 지정했지만 버퍼는 2개만 저장할 공간

      expect(() => BinaryParser.parseGalleryIdsData(buffer)).toThrow(
        'Buffer length mismatch'
      )
    })
  })

  describe('parseSuggestionsData', () => {
    it('제안 데이터를 파싱', () => {
      /**
       * 제안 데이터 바이너리 포맷:
       * [제안 개수 (4바이트)]
       * [제안1: 네임스페이스 길이 (4바이트)][네임스페이스 문자열][태그 길이 (4바이트)][태그 문자열][카운트 (4바이트)]]
       * [제안2: ...]
       * ...
       *
       * 이 테스트는 "tag:test" (42개 항목)라는 하나의 제안을 포함하는 바이너리 데이터를 생성하고 파싱합니다.
       */
      const buffer = new ArrayBuffer(100)
      const view = new DataView(buffer)

      let pos = 0

      // 1. 전체 제안 개수 작성 (4바이트)
      // 이 버퍼에는 1개의 제안이 포함됨
      view.setInt32(pos, 1, false)
      pos += 4

      // 2. 첫 번째 제안의 네임스페이스 작성
      // 2-1. 네임스페이스 길이 작성 (4바이트)
      view.setInt32(pos, 3, false) // "tag"는 3글자
      pos += 4
      // 2-2. 네임스페이스 문자열 작성 (3바이트)
      view.setUint8(pos++, 't'.charCodeAt(0))
      view.setUint8(pos++, 'a'.charCodeAt(0))
      view.setUint8(pos++, 'g'.charCodeAt(0))

      // 3. 첫 번째 제안의 태그 작성
      // 3-1. 태그 길이 작성 (4바이트)
      view.setInt32(pos, 4, false) // "test"는 4글자
      pos += 4
      // 3-2. 태그 문자열 작성 (4바이트)
      view.setUint8(pos++, 't'.charCodeAt(0))
      view.setUint8(pos++, 'e'.charCodeAt(0))
      view.setUint8(pos++, 's'.charCodeAt(0))
      view.setUint8(pos++, 't'.charCodeAt(0))

      // 4. 첫 번째 제안의 카운트 작성 (4바이트)
      // 이 태그가 42개의 갤러리에서 사용됨을 의미
      view.setInt32(pos, 42, false)

      // 5. 파싱 실행
      const result = BinaryParser.parseSuggestionsData(buffer)

      // 6. 검증: 바이너리 데이터가 올바르게 파싱되어 객체 배열로 반환되는지 확인
      // 예상 결과: [{ ns: 'tag', tag: 'test', count: 42 }]
      expect(result).toEqual([
        {
          ns: 'tag',
          tag: 'test',
          count: 42,
        },
      ])
    })

    it('잘못된 제안 개수에 대해 오류를 발생', () => {
      const buffer = new ArrayBuffer(4)
      const view = new DataView(buffer)
      view.setInt32(0, 0, false) // 잘못된 개수

      expect(() => BinaryParser.parseSuggestionsData(buffer)).toThrow(
        'Invalid number of suggestions'
      )
    })
  })
})
