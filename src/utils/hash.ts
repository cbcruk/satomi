import { createHash } from 'crypto'

export class HashUtil {
  private static readonly HASH_ALGORITHM = 'sha256'
  private static readonly HASH_BYTE_LENGTH = 4

  private static readonly COMPARE_LESS_THAN = -1
  private static readonly COMPARE_EQUAL = 0
  private static readonly COMPARE_GREATER_THAN = 1

  /**
   * SHA-256을 사용하여 검색어를 해시하고 첫 4바이트를 반환합니다.
   *
   * @param term 해시할 검색어
   * @returns SHA-256 해시의 첫 4바이트를 담은 Uint8Array
   */
  static hashTerm(term: string): Uint8Array {
    const hash = createHash(HashUtil.HASH_ALGORITHM).update(term).digest()

    return new Uint8Array(hash.slice(0, HashUtil.HASH_BYTE_LENGTH))
  }

  /**
   * 두 Uint8Array를 사전순으로 비교합니다.
   *
   * @param a 첫 번째 배열
   * @param b 두 번째 배열
   * @returns a < b이면 -1, 같으면 0, a > b이면 1
   */
  static compareArrayBuffers(a: Uint8Array, b: Uint8Array): number {
    const minLength = Math.min(a.byteLength, b.byteLength)

    for (let i = 0; i < minLength; i++) {
      if (a[i] < b[i]) {
        return HashUtil.COMPARE_LESS_THAN
      }

      if (a[i] > b[i]) {
        return HashUtil.COMPARE_GREATER_THAN
      }
    }

    return HashUtil.COMPARE_EQUAL
  }
}
