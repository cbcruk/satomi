import { TextDecoder } from 'util'
import { BTreeNode, SearchSuggestion } from '../types'
import { DEFAULT_CONFIG } from '../constants/config'

export class BinaryParser {
  private static readonly BYTES_PER_INT32 = 4
  private static readonly BYTES_PER_INT64 = 8
  private static readonly MAX_KEY_SIZE = 32
  private static readonly MAX_SUGGESTIONS = 100
  private static readonly MAX_GALLERY_IDS = 10_000_000
  private static readonly UINT32_MAX = 2 ** 32
  private static readonly BIG_ENDIAN = false

  /**
   * .nozomi 파일을 파싱합니다. (4바이트 갤러리 ID 배열)
   *
   * @param buffer .nozomi 파일의 ArrayBuffer
   * @returns 갤러리 ID 배열
   */
  static parseNozomi(buffer: ArrayBuffer): number[] {
    const view = new DataView(buffer)
    const count = view.byteLength / BinaryParser.BYTES_PER_INT32

    const parseNozomiRecursive = (
      remaining: number,
      currentIndex: number,
      accumulated: number[]
    ): number[] => {
      if (remaining === 0) {
        return accumulated
      }

      const galleryId = view.getInt32(
        currentIndex * BinaryParser.BYTES_PER_INT32,
        BinaryParser.BIG_ENDIAN
      )

      accumulated.push(galleryId)

      return parseNozomiRecursive(remaining - 1, currentIndex + 1, accumulated)
    }

    return parseNozomiRecursive(count, 0, [])
  }

  /**
   * 인덱스 파일에서 B-트리 노드를 디코딩합니다.
   *
   * @param data .index 파일의 Uint8Array
   * @returns keys, datas, subnodeAddresses를 포함하는 BTreeNode
   */
  static decodeNode(data: Uint8Array): BTreeNode {
    const view = new DataView(data.buffer)

    const [keys, keysEndPos] = this.readKeys(view, data, 0)
    const [datas, datasEndPos] = this.readDatas(view, keysEndPos)
    const subnodeAddresses = this.readSubnodeAddresses(view, datasEndPos)

    return {
      keys,
      datas,
      subnodeAddresses,
    }
  }

  /**
   * B-트리 노드에서 단일 키를 읽습니다.
   *
   * @param view DataView 객체
   * @param data 원본 Uint8Array 데이터
   * @param startPos 읽기 시작 위치
   * @returns [키, 다음 읽기 위치]
   */
  private static readSingleKey(
    view: DataView,
    data: Uint8Array,
    startPos: number
  ): [Uint8Array, number] {
    const keySize = view.getInt32(startPos, BinaryParser.BIG_ENDIAN)

    if (!keySize || keySize > BinaryParser.MAX_KEY_SIZE) {
      throw new Error(`Invalid key size: ${keySize}`)
    }

    const keyDataPos = startPos + BinaryParser.BYTES_PER_INT32
    const key = data.slice(keyDataPos, keyDataPos + keySize)
    const nextPos = keyDataPos + keySize

    return [key, nextPos]
  }

  /**
   * B-트리 노드에서 키 배열을 읽습니다.
   *
   * @param view DataView 객체
   * @param data 원본 Uint8Array 데이터
   * @param startPos 읽기 시작 위치
   * @returns [키 배열, 다음 읽기 위치]
   */
  private static readKeys(
    view: DataView,
    data: Uint8Array,
    startPos: number
  ): [Uint8Array[], number] {
    const numberOfKeys = view.getInt32(startPos, BinaryParser.BIG_ENDIAN)
    const initialPos = startPos + BinaryParser.BYTES_PER_INT32

    const readKeysRecursive = (
      remaining: number,
      currentPos: number,
      accumulated: Uint8Array[]
    ): [Uint8Array[], number] => {
      if (remaining === 0) {
        return [accumulated, currentPos]
      }

      const [key, nextPos] = this.readSingleKey(view, data, currentPos)

      accumulated.push(key)

      return readKeysRecursive(remaining - 1, nextPos, accumulated)
    }

    return readKeysRecursive(numberOfKeys, initialPos, [])
  }

  /**
   * B-트리 노드에서 단일 데이터 엔트리를 읽습니다. (offset + length 쌍)
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @returns [[offset, length], 다음 읽기 위치]
   */
  private static readSingleData(
    view: DataView,
    startPos: number
  ): [[number, number], number] {
    const offset = this.getUint64(view, startPos, BinaryParser.BIG_ENDIAN)
    const lengthPos = startPos + BinaryParser.BYTES_PER_INT64

    const length = view.getInt32(lengthPos, BinaryParser.BIG_ENDIAN)
    const nextPos = lengthPos + BinaryParser.BYTES_PER_INT32

    return [[offset, length], nextPos]
  }

  /**
   * B-트리 노드에서 데이터 배열을 읽습니다. (offset + length 쌍)
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @returns [데이터 배열, 다음 읽기 위치]
   */
  private static readDatas(
    view: DataView,
    startPos: number
  ): [[number, number][], number] {
    const numberOfDatas = view.getInt32(startPos, BinaryParser.BIG_ENDIAN)
    const initialPos = startPos + BinaryParser.BYTES_PER_INT32

    const readDatasRecursive = (
      remaining: number,
      currentPos: number,
      accumulated: [number, number][]
    ): [[number, number][], number] => {
      if (remaining === 0) {
        return [accumulated, currentPos]
      }

      const [data, nextPos] = this.readSingleData(view, currentPos)

      accumulated.push(data)

      return readDatasRecursive(remaining - 1, nextPos, accumulated)
    }

    return readDatasRecursive(numberOfDatas, initialPos, [])
  }

  /**
   * B-트리 노드에서 서브노드 주소 배열을 읽습니다.
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @returns 서브노드 주소 배열
   */
  private static readSubnodeAddresses(
    view: DataView,
    startPos: number
  ): number[] {
    const B = DEFAULT_CONFIG.bTreeParameter
    const numberOfSubnodeAddresses = B + 1

    const readAddressesRecursive = (
      remaining: number,
      currentPos: number,
      accumulated: number[]
    ): number[] => {
      if (remaining === 0) {
        return accumulated
      }

      const subnodeAddress = this.getUint64(
        view,
        currentPos,
        BinaryParser.BIG_ENDIAN
      )

      accumulated.push(subnodeAddress)

      const nextPos = currentPos + BinaryParser.BYTES_PER_INT64

      return readAddressesRecursive(remaining - 1, nextPos, accumulated)
    }

    return readAddressesRecursive(numberOfSubnodeAddresses, startPos, [])
  }

  /**
   * DataView에서 64비트 부호 없는 정수를 가져옵니다.
   *
   * @param view DataView
   * @param byteOffset 바이트 오프셋
   * @param littleEndian 리틀 엔디안 사용 여부
   * @returns 64비트 부호 없는 정수
   */
  static getUint64(
    view: DataView,
    byteOffset: number,
    littleEndian: boolean
  ): number {
    const left = view.getUint32(byteOffset, littleEndian)
    const right = view.getUint32(
      byteOffset + BinaryParser.BYTES_PER_INT32,
      littleEndian
    )

    const combined = littleEndian
      ? left + BinaryParser.UINT32_MAX * right
      : BinaryParser.UINT32_MAX * left + right

    if (!Number.isSafeInteger(combined)) {
      console.warn(
        `${combined} exceeds MAX_SAFE_INTEGER. Precision may be lost`
      )
    }

    return combined
  }

  /**
   * 문자열 길이를 읽습니다.
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @returns [문자열 길이, 다음 읽기 위치]
   */
  private static readStringLength(
    view: DataView,
    startPos: number
  ): [number, number] {
    const length = view.getInt32(startPos, BinaryParser.BIG_ENDIAN)
    const nextPos = startPos + BinaryParser.BYTES_PER_INT32

    return [length, nextPos]
  }

  /**
   * ASCII 문자열을 읽습니다.
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @returns [문자열, 다음 읽기 위치]
   */
  private static readAsciiString(
    view: DataView,
    startPos: number
  ): [string, number] {
    const [length, dataPos] = this.readStringLength(view, startPos)

    let str = ''
    let pos = dataPos

    for (let i = 0; i < length; i++) {
      str += String.fromCharCode(view.getUint8(pos))
      pos += 1
    }

    return [str, pos]
  }

  /**
   * UTF-8 문자열을 읽습니다.
   *
   * @param view DataView 객체
   * @param startPos 읽기 시작 위치
   * @param decoder TextDecoder 객체
   * @returns [문자열, 다음 읽기 위치]
   */
  private static readUtf8String(
    view: DataView,
    startPos: number,
    decoder: TextDecoder
  ): [string, number] {
    const [length, dataPos] = this.readStringLength(view, startPos)

    let buffer = new Uint8Array(length)
    let pos = dataPos

    for (let i = 0; i < length; i++) {
      buffer[i] = view.getUint8(pos)
      pos += 1
    }

    return [decoder.decode(buffer.buffer), pos]
  }

  /**
   * .data 파일에서 검색 제안 데이터를 파싱합니다.
   *
   * @param buffer .data 파일의 ArrayBuffer
   * @returns 검색 제안 배열
   */
  static parseSuggestionsData(buffer: ArrayBuffer): SearchSuggestion[] {
    const view = new DataView(buffer)
    const decoder = new TextDecoder('utf-8')

    const numberOfSuggestions = view.getInt32(0, BinaryParser.BIG_ENDIAN)
    const initialPos = BinaryParser.BYTES_PER_INT32

    if (
      numberOfSuggestions > BinaryParser.MAX_SUGGESTIONS ||
      numberOfSuggestions <= 0
    ) {
      throw new Error(`Invalid number of suggestions: ${numberOfSuggestions}`)
    }

    const parseSuggestionsRecursive = (
      remaining: number,
      currentPos: number,
      accumulated: SearchSuggestion[]
    ): SearchSuggestion[] => {
      if (remaining === 0) {
        return accumulated
      }

      const [ns, nsEndPos] = this.readAsciiString(view, currentPos)
      const [tag, tagEndPos] = this.readUtf8String(view, nsEndPos, decoder)

      const count = view.getInt32(tagEndPos, BinaryParser.BIG_ENDIAN)
      const nextPos = tagEndPos + BinaryParser.BYTES_PER_INT32

      accumulated.push({
        ns,
        tag,
        count,
      })

      return parseSuggestionsRecursive(remaining - 1, nextPos, accumulated)
    }

    return parseSuggestionsRecursive(numberOfSuggestions, initialPos, [])
  }

  /**
   * galleries.*.data 파일에서 갤러리 ID를 파싱합니다.
   *
   * @param buffer galleries.*.data 파일의 ArrayBuffer
   * @returns 갤러리 ID 배열
   */
  static parseGalleryIdsData(buffer: ArrayBuffer): number[] {
    const view = new DataView(buffer)

    const numberOfGalleryIds = view.getInt32(0, BinaryParser.BIG_ENDIAN)
    const initialPos = BinaryParser.BYTES_PER_INT32

    const expectedLength =
      numberOfGalleryIds * BinaryParser.BYTES_PER_INT32 +
      BinaryParser.BYTES_PER_INT32

    if (
      numberOfGalleryIds > BinaryParser.MAX_GALLERY_IDS ||
      numberOfGalleryIds <= 0
    ) {
      throw new Error(`Invalid number of gallery IDs: ${numberOfGalleryIds}`)
    }

    if (buffer.byteLength !== expectedLength) {
      throw new Error(
        `Buffer length mismatch: ${buffer.byteLength} !== ${expectedLength}`
      )
    }

    const parseIdsRecursive = (
      remaining: number,
      currentPos: number,
      accumulated: number[]
    ): number[] => {
      if (remaining === 0) {
        return accumulated
      }

      const galleryId = view.getInt32(currentPos, BinaryParser.BIG_ENDIAN)

      accumulated.push(galleryId)

      const nextPos = currentPos + BinaryParser.BYTES_PER_INT32

      return parseIdsRecursive(remaining - 1, nextPos, accumulated)
    }

    return parseIdsRecursive(numberOfGalleryIds, initialPos, [])
  }
}
