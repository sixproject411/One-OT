import { serialNumberSchema } from "@/features/apar-management/model/schema"
import { normalizeQrPrintSettings } from "@/features/apar-management/model/qr-print-settings"
import type { QrPrintSettings } from "@/features/apar-management/model/qr-print-settings"

function normalizeSerial(serialNumber: string): string {
  return serialNumber.trim().toUpperCase()
}

export function isSerialNumber(value: string): boolean {
  return serialNumberSchema.safeParse(normalizeSerial(value)).success
}

export function buildAparQrUrl(serialNumber: string, origin: string): string {
  return new URL(`/apar/${encodeURIComponent(normalizeSerial(serialNumber))}`, origin).toString()
}

export const getAparPublicUrl = buildAparQrUrl
export const getAparQrValue = buildAparQrUrl

export function getAparPublicPath(serialNumber: string): string {
  return `/apar/${encodeURIComponent(normalizeSerial(serialNumber))}`
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")
}

function escapeHtml(value: string): string {
  return escapeXml(value)
}

// Minimal QR generation based on qrcode.react / Nayuki qrcodegen (MIT)
// Copied and adapted for local SVG generation without React.

type Ecc = { ordinal: number; formatBits: number }

const qrcodegen = (() => {
  function appendBits(val: number, len: number, bb: number[]): void {
    if (len < 0 || len > 31 || (val >>> len) !== 0) throw new RangeError("Value out of range")
    for (let i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1)
  }

  function getBit(x: number, i: number): boolean {
    return ((x >>> i) & 1) !== 0
  }

  const Ecc = (() => {
    class EccInternal {
      ordinal: number
      formatBits: number
      constructor(ordinal: number, formatBits: number) {
        this.ordinal = ordinal
        this.formatBits = formatBits
      }
      static LOW = new EccInternal(0, 1)
      static MEDIUM = new EccInternal(1, 0)
      static QUARTILE = new EccInternal(2, 3)
      static HIGH = new EccInternal(3, 2)
    }
    return EccInternal
  })()

  const QrSegment = (() => {
    class QrSegmentInternal {
      static NUMERIC_REGEX = /^[0-9]*$/
      static ALPHANUMERIC_REGEX = /^[A-Z0-9 $%*+./:-]*$/
      static ALPHANUMERIC_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
      mode: { modeBits: number; numCharCountBits: (ver: number) => number }
      numChars: number
      bitData: number[]

      constructor(mode: { modeBits: number; numCharCountBits: (ver: number) => number }, numChars: number, bitData: number[]) {
        this.mode = mode
        this.numChars = numChars
        this.bitData = bitData.slice()
        if (numChars < 0) throw new RangeError("Invalid argument")
      }

      static makeBytes(data: number[]): QrSegmentInternal {
        const bb: number[] = []
        for (const b of data) appendBits(b, 8, bb)
        return new QrSegmentInternal(QrSegmentInternal.Mode.BYTE, data.length, bb)
      }

      static makeNumeric(digits: string): QrSegmentInternal {
        if (!QrSegmentInternal.isNumeric(digits)) throw new RangeError("String contains non-numeric characters")
        const bb: number[] = []
        for (let i = 0; i < digits.length; ) {
          const n = Math.min(digits.length - i, 3)
          appendBits(parseInt(digits.substring(i, i + n), 10), n * 3 + 1, bb)
          i += n
        }
        return new QrSegmentInternal(QrSegmentInternal.Mode.NUMERIC, digits.length, bb)
      }

      static makeAlphanumeric(text: string): QrSegmentInternal {
        if (!QrSegmentInternal.isAlphanumeric(text)) throw new RangeError("String contains unencodable characters in alphanumeric mode")
        const bb: number[] = []
        let i = 0
        for (i = 0; i + 2 <= text.length; i += 2) {
          let temp = QrSegmentInternal.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)) * 45
          temp += QrSegmentInternal.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i + 1))
          appendBits(temp, 11, bb)
        }
        if (i < text.length) appendBits(QrSegmentInternal.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)), 6, bb)
        return new QrSegmentInternal(QrSegmentInternal.Mode.ALPHANUMERIC, text.length, bb)
      }

      static makeSegments(text: string): QrSegmentInternal[] {
        if (text === "") return []
        if (QrSegmentInternal.isNumeric(text)) return [QrSegmentInternal.makeNumeric(text)]
        if (QrSegmentInternal.isAlphanumeric(text)) return [QrSegmentInternal.makeAlphanumeric(text)]
        return [QrSegmentInternal.makeBytes(QrSegmentInternal.toUtf8ByteArray(text))]
      }

      static makeEci(assignVal: number): QrSegmentInternal {
        const bb: number[] = []
        if (assignVal < 0) throw new RangeError("ECI assignment value out of range")
        else if (assignVal < 1 << 7) appendBits(assignVal, 8, bb)
        else if (assignVal < 1 << 14) {
          appendBits(2, 2, bb)
          appendBits(assignVal, 14, bb)
        } else if (assignVal < 1e6) {
          appendBits(6, 3, bb)
          appendBits(assignVal, 21, bb)
        } else throw new RangeError("ECI assignment value out of range")
        return new QrSegmentInternal(QrSegmentInternal.Mode.ECI, 0, bb)
      }

      static isNumeric(text: string): boolean {
        return QrSegmentInternal.NUMERIC_REGEX.test(text)
      }

      static isAlphanumeric(text: string): boolean {
        return QrSegmentInternal.ALPHANUMERIC_REGEX.test(text)
      }

      getData(): number[] {
        return this.bitData.slice()
      }

      static getTotalBits(segs: QrSegmentInternal[], version: number): number {
        let result = 0
        for (const seg of segs) {
          const ccbits = seg.mode.numCharCountBits(version)
          if (seg.numChars >= 1 << ccbits) return Infinity
          result += 4 + ccbits + seg.bitData.length
        }
        return result
      }

      static toUtf8ByteArray(str: string): number[] {
        const enc = encodeURI(str)
        const result: number[] = []
        for (let i = 0; i < enc.length; i++) {
          if (enc.charAt(i) !== "%") result.push(enc.charCodeAt(i))
          else {
            result.push(parseInt(enc.substring(i + 1, i + 3), 16))
            i += 2
          }
        }
        return result
      }

      static Mode = {
        NUMERIC: { modeBits: 1, numCharCountBits: (ver: number) => [10, 12, 14][Math.floor((ver + 7) / 17)] },
        ALPHANUMERIC: { modeBits: 2, numCharCountBits: (ver: number) => [9, 11, 13][Math.floor((ver + 7) / 17)] },
        BYTE: { modeBits: 4, numCharCountBits: (ver: number) => [8, 16, 16][Math.floor((ver + 7) / 17)] },
        KANJI: { modeBits: 8, numCharCountBits: (ver: number) => [8, 10, 12][Math.floor((ver + 7) / 17)] },
        ECI: { modeBits: 7, numCharCountBits: () => 0 },
      }
    }
    return QrSegmentInternal
  })()

  const QrCode = (() => {
    class QrCodeInternal {
      static MIN_VERSION = 1
      static MAX_VERSION = 40
      static PENALTY_N1 = 3
      static PENALTY_N2 = 3
      static PENALTY_N3 = 40
      static PENALTY_N4 = 10
      static ECC_CODEWORDS_PER_BLOCK = [
        [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
        [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      ]
      static NUM_ERROR_CORRECTION_BLOCKS = [
        [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
        [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
        [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
        [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
      ]
      version: number
      errorCorrectionLevel: Ecc
      size: number
      modules: boolean[][]
      isFunction: boolean[][]
      mask: number

      constructor(version: number, errorCorrectionLevel: Ecc, dataCodewords: number[], msk: number) {
        this.version = version
        this.errorCorrectionLevel = errorCorrectionLevel
        this.modules = []
        this.isFunction = []
        if (version < QrCodeInternal.MIN_VERSION || version > QrCodeInternal.MAX_VERSION) throw new RangeError("Version value out of range")
        if (msk < -1 || msk > 7) throw new RangeError("Mask value out of range")
        this.size = version * 4 + 17
        const row: boolean[] = []
        for (let i = 0; i < this.size; i++) row.push(false)
        for (let i = 0; i < this.size; i++) {
          this.modules.push(row.slice())
          this.isFunction.push(row.slice())
        }
        this.drawFunctionPatterns()
        const allCodewords = this.addEccAndInterleave(dataCodewords)
        this.drawCodewords(allCodewords)
        if (msk === -1) {
          let minPenalty = 1e9
          for (let i = 0; i < 8; i++) {
            this.applyMask(i)
            this.drawFormatBits(i)
            const penalty = this.getPenaltyScore()
            if (penalty < minPenalty) {
              msk = i
              minPenalty = penalty
            }
            this.applyMask(i)
          }
        }
        if (msk < 0 || msk > 7) throw new Error("Unreachable")
        this.mask = msk
        this.applyMask(msk)
        this.drawFormatBits(msk)
        this.isFunction = []
      }

      static encodeText(text: string, ecl: Ecc): QrCodeInternal {
        const segs = QrSegment.makeSegments(text)
        return QrCodeInternal.encodeSegments(segs, ecl)
      }

      static encodeSegments(segs: InstanceType<typeof QrSegment>[], ecl: Ecc, minVersion = 1, maxVersion = 40, mask = -1, boostEcl = true): QrCodeInternal {
        if (!(QrCodeInternal.MIN_VERSION <= minVersion && minVersion <= maxVersion && maxVersion <= QrCodeInternal.MAX_VERSION) || mask < -1 || mask > 7)
          throw new RangeError("Invalid value")
        let version: number
        let dataUsedBits = 0
        for (version = minVersion; ; version++) {
          const dataCapacityBits2 = QrCodeInternal.getNumDataCodewords(version, ecl) * 8
          const usedBits = QrSegment.getTotalBits(segs as unknown as never[], version)
          if (usedBits <= dataCapacityBits2) {
            dataUsedBits = usedBits
            break
          }
          if (version >= maxVersion) throw new RangeError("Data too long")
        }
        for (const newEcl of [Ecc.MEDIUM, Ecc.QUARTILE, Ecc.HIGH]) {
          if (boostEcl && dataUsedBits <= QrCodeInternal.getNumDataCodewords(version, newEcl) * 8) ecl = newEcl
        }
        const bb: number[] = []
        for (const seg of segs) {
          appendBits(seg.mode.modeBits, 4, bb)
          appendBits(seg.numChars, seg.mode.numCharCountBits(version), bb)
          for (const b of seg.getData()) bb.push(b)
        }
        if (bb.length !== dataUsedBits) throw new Error("Assertion error")
        const dataCapacityBits = QrCodeInternal.getNumDataCodewords(version, ecl) * 8
        if (bb.length > dataCapacityBits) throw new Error("Assertion error")
        appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb)
        appendBits(0, (8 - (bb.length % 8)) % 8, bb)
        if (bb.length % 8 !== 0) throw new Error("Assertion error")
        for (let padByte = 236; bb.length < dataCapacityBits; padByte ^= 236 ^ 17) appendBits(padByte, 8, bb)
        const dataCodewords: number[] = []
        while (dataCodewords.length * 8 < bb.length) dataCodewords.push(0)
        bb.forEach((b, i) => {
          dataCodewords[i >>> 3] |= b << (7 - (i & 7))
        })
        return new QrCodeInternal(version, ecl, dataCodewords, mask)
      }

      getModule(x: number, y: number): boolean {
        return 0 <= x && x < this.size && 0 <= y && y < this.size && this.modules[y][x]
      }

      getModules(): boolean[][] {
        return this.modules
      }

      drawFunctionPatterns(): void {
        for (let i = 0; i < this.size; i++) {
          this.setFunctionModule(6, i, i % 2 === 0)
          this.setFunctionModule(i, 6, i % 2 === 0)
        }
        this.drawFinderPattern(3, 3)
        this.drawFinderPattern(this.size - 4, 3)
        this.drawFinderPattern(3, this.size - 4)
        const alignPatPos = this.getAlignmentPatternPositions()
        const numAlign = alignPatPos.length
        for (let i = 0; i < numAlign; i++) {
          for (let j = 0; j < numAlign; j++) {
            if (!(i === 0 && j === 0) && !(i === 0 && j === numAlign - 1) && !(i === numAlign - 1 && j === 0))
              this.drawAlignmentPattern(alignPatPos[i], alignPatPos[j])
          }
        }
        this.drawFormatBits(0)
        this.drawVersion()
      }

      drawFormatBits(mask: number): void {
        const data = (this.errorCorrectionLevel.formatBits << 3) | mask
        let rem = data
        for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 1335)
        const bits = ((data << 10) | rem) ^ 21522
        for (let i = 0; i <= 5; i++) this.setFunctionModule(8, i, getBit(bits, i))
        this.setFunctionModule(8, 7, getBit(bits, 6))
        this.setFunctionModule(8, 8, getBit(bits, 7))
        this.setFunctionModule(7, 8, getBit(bits, 8))
        for (let i = 9; i < 15; i++) this.setFunctionModule(14 - i, 8, getBit(bits, i))
        for (let i = 0; i < 8; i++) this.setFunctionModule(this.size - 1 - i, 8, getBit(bits, i))
        for (let i = 8; i < 15; i++) this.setFunctionModule(8, this.size - 15 + i, getBit(bits, i))
        this.setFunctionModule(8, this.size - 8, true)
      }

      drawVersion(): void {
        if (this.version < 7) return
        let rem = this.version
        for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 7973)
        const bits = (this.version << 12) | rem
        for (let i = 0; i < 18; i++) {
          const color = getBit(bits, i)
          const a = this.size - 11 + (i % 3)
          const b = Math.floor(i / 3)
          this.setFunctionModule(a, b, color)
          this.setFunctionModule(b, a, color)
        }
      }

      drawFinderPattern(x: number, y: number): void {
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const dist = Math.max(Math.abs(dx), Math.abs(dy))
            const xx = x + dx
            const yy = y + dy
            if (0 <= xx && xx < this.size && 0 <= yy && yy < this.size) this.setFunctionModule(xx, yy, dist !== 2 && dist !== 4)
          }
        }
      }

      drawAlignmentPattern(x: number, y: number): void {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) this.setFunctionModule(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
        }
      }

      setFunctionModule(x: number, y: number, isDark: boolean): void {
        this.modules[y][x] = isDark
        this.isFunction[y][x] = true
      }

      addEccAndInterleave(data: number[]): number[] {
        const ver = this.version
        const ecl = this.errorCorrectionLevel
        if (data.length !== QrCodeInternal.getNumDataCodewords(ver, ecl)) throw new RangeError("Invalid argument")
        const numBlocks = QrCodeInternal.NUM_ERROR_CORRECTION_BLOCKS[ecl.ordinal][ver]
        const blockEccLen = QrCodeInternal.ECC_CODEWORDS_PER_BLOCK[ecl.ordinal][ver]
        const rawCodewords = Math.floor(QrCodeInternal.getNumRawDataModules(ver) / 8)
        const numShortBlocks = numBlocks - (rawCodewords % numBlocks)
        const shortBlockLen = Math.floor(rawCodewords / numBlocks)
        const blocks: number[][] = []
        const rsDiv = QrCodeInternal.reedSolomonComputeDivisor(blockEccLen)
        for (let i = 0, k = 0; i < numBlocks; i++) {
          const dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1))
          k += dat.length
          const ecc = QrCodeInternal.reedSolomonComputeRemainder(dat, rsDiv)
          if (i < numShortBlocks) dat.push(0)
          blocks.push(dat.concat(ecc))
        }
        const result: number[] = []
        for (let i = 0; i < blocks[0].length; i++) {
          blocks.forEach((block, j) => {
            if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(block[i])
          })
        }
        return result
      }

      drawCodewords(data: number[]): void {
        if (data.length !== Math.floor(QrCodeInternal.getNumRawDataModules(this.version) / 8)) throw new RangeError("Invalid argument")
        let i = 0
        for (let right = this.size - 1; right >= 1; right -= 2) {
          if (right === 6) right = 5
          for (let vert = 0; vert < this.size; vert++) {
            for (let j = 0; j < 2; j++) {
              const x = right - j
              const upward = ((right + 1) & 2) === 0
              const y = upward ? this.size - 1 - vert : vert
              if (!this.isFunction[y][x] && i < data.length * 8) {
                this.modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7))
                i++
              }
            }
          }
        }
      }

      applyMask(mask: number): void {
        if (mask < 0 || mask > 7) throw new RangeError("Mask value out of range")
        for (let y = 0; y < this.size; y++) {
          for (let x = 0; x < this.size; x++) {
            let invert = false
            switch (mask) {
              case 0: invert = (x + y) % 2 === 0; break
              case 1: invert = y % 2 === 0; break
              case 2: invert = x % 3 === 0; break
              case 3: invert = (x + y) % 3 === 0; break
              case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break
              case 5: invert = ((x * y) % 2) + (x * y) % 3 === 0; break
              case 6: invert = ((x * y) % 2 + (x * y) % 3) % 2 === 0; break
              case 7: invert = (((x + y) % 2) + (x * y) % 3) % 2 === 0; break
            }
            if (!this.isFunction[y][x] && invert) this.modules[y][x] = !this.modules[y][x]
          }
        }
      }

      getPenaltyScore(): number {
        let result = 0
        for (let y = 0; y < this.size; y++) {
          let runColor = false
          let runX = 0
          const runHistory = [0, 0, 0, 0, 0, 0, 0]
          for (let x = 0; x < this.size; x++) {
            if (this.modules[y][x] === runColor) {
              runX++
              if (runX === 5) result += QrCodeInternal.PENALTY_N1
              else if (runX > 5) result++
            } else {
              this.finderPenaltyAddHistory(runX, runHistory)
              if (!runColor) result += this.finderPenaltyCountPatterns(runHistory) * QrCodeInternal.PENALTY_N3
              runColor = this.modules[y][x]
              runX = 1
            }
          }
          result += this.finderPenaltyTerminateAndCount(runColor, runX, runHistory) * QrCodeInternal.PENALTY_N3
        }
        for (let x = 0; x < this.size; x++) {
          let runColor = false
          let runY = 0
          const runHistory = [0, 0, 0, 0, 0, 0, 0]
          for (let y = 0; y < this.size; y++) {
            if (this.modules[y][x] === runColor) {
              runY++
              if (runY === 5) result += QrCodeInternal.PENALTY_N1
              else if (runY > 5) result++
            } else {
              this.finderPenaltyAddHistory(runY, runHistory)
              if (!runColor) result += this.finderPenaltyCountPatterns(runHistory) * QrCodeInternal.PENALTY_N3
              runColor = this.modules[y][x]
              runY = 1
            }
          }
          result += this.finderPenaltyTerminateAndCount(runColor, runY, runHistory) * QrCodeInternal.PENALTY_N3
        }
        for (let y = 0; y < this.size - 1; y++) {
          for (let x = 0; x < this.size - 1; x++) {
            const color = this.modules[y][x]
            if (color === this.modules[y][x + 1] && color === this.modules[y + 1][x] && color === this.modules[y + 1][x + 1]) result += QrCodeInternal.PENALTY_N2
          }
        }
        let dark = 0
        for (const row of this.modules) dark = row.reduce((sum, c) => sum + (c ? 1 : 0), dark)
        const total = this.size * this.size
        const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1
        result += k * QrCodeInternal.PENALTY_N4
        return result
      }

      getAlignmentPatternPositions(): number[] {
        if (this.version === 1) return []
        const numAlign = Math.floor(this.version / 7) + 2
        const step = this.version === 32 ? 26 : Math.ceil((this.version * 4 + 4) / (numAlign * 2 - 2)) * 2
        const result = [6]
        for (let pos = this.size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos)
        return result
      }

      static getNumRawDataModules(ver: number): number {
        if (ver < QrCodeInternal.MIN_VERSION || ver > QrCodeInternal.MAX_VERSION) throw new RangeError("Version number out of range")
        let result = (16 * ver + 128) * ver + 64
        if (ver >= 2) {
          const numAlign = Math.floor(ver / 7) + 2
          result -= (25 * numAlign - 10) * numAlign - 55
          if (ver >= 7) result -= 36
        }
        return result
      }

      static getNumDataCodewords(ver: number, ecl: Ecc): number {
        return Math.floor(QrCodeInternal.getNumRawDataModules(ver) / 8) - QrCodeInternal.ECC_CODEWORDS_PER_BLOCK[ecl.ordinal][ver] * QrCodeInternal.NUM_ERROR_CORRECTION_BLOCKS[ecl.ordinal][ver]
      }

      static reedSolomonComputeDivisor(degree: number): number[] {
        if (degree < 1 || degree > 255) throw new RangeError("Degree out of range")
        const result: number[] = []
        for (let i = 0; i < degree - 1; i++) result.push(0)
        result.push(1)
        let root = 1
        for (let i = 0; i < degree; i++) {
          for (let j = 0; j < result.length; j++) {
            result[j] = QrCodeInternal.reedSolomonMultiply(result[j], root)
            if (j + 1 < result.length) result[j] ^= result[j + 1]
          }
          root = QrCodeInternal.reedSolomonMultiply(root, 2)
        }
        return result
      }

      static reedSolomonComputeRemainder(data: number[], divisor: number[]): number[] {
        const result = divisor.map(() => 0)
        for (const b of data) {
          const factor = b ^ (result.shift() as number)
          result.push(0)
          divisor.forEach((coef, i) => {
            result[i] ^= QrCodeInternal.reedSolomonMultiply(coef, factor)
          })
        }
        return result
      }

      static reedSolomonMultiply(x: number, y: number): number {
        let z = 0
        for (let i = 7; i >= 0; i--) {
          z = (z << 1) ^ ((z >>> 7) * 285)
          z ^= ((y >>> i) & 1) * x
        }
        return z & 0xff
      }

      finderPenaltyCountPatterns(runHistory: number[]): number {
        const n = runHistory[1]
        const core = n > 0 && runHistory[2] === n && runHistory[3] === n * 3 && runHistory[4] === n && runHistory[5] === n
        return (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) + (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0)
      }

      finderPenaltyTerminateAndCount(currentRunColor: boolean, currentRunLength: number, runHistory: number[]): number {
        if (currentRunColor) {
          this.finderPenaltyAddHistory(currentRunLength, runHistory)
          currentRunLength = 0
        }
        currentRunLength += this.size
        this.finderPenaltyAddHistory(currentRunLength, runHistory)
        return this.finderPenaltyCountPatterns(runHistory)
      }

      finderPenaltyAddHistory(currentRunLength: number, runHistory: number[]): void {
        if (runHistory[0] === 0) currentRunLength += this.size
        runHistory.pop()
        runHistory.unshift(currentRunLength)
      }
    }
    return QrCodeInternal
  })()

  return { QrCode, QrSegment, Ecc, appendBits, getBit }
})()

function generatePath(modules: boolean[][], margin: number): string {
  const ops: string[] = []
  modules.forEach((row, y) => {
    let start: number | null = null
    row.forEach((cell, x) => {
      if (!cell && start !== null) {
        ops.push(`M${start + margin} ${y + margin}h${x - start}v1H${start + margin}z`)
        start = null
        return
      }
      if (x === row.length - 1) {
        if (!cell) return
        if (start === null) ops.push(`M${x + margin},${y + margin} h1v1H${x + margin}z`)
        else ops.push(`M${start + margin},${y + margin} h${x + 1 - start}v1H${start + margin}z`)
        return
      }
      if (cell && start === null) start = x
    })
  })
  return ops.join("")
}

const ERROR_LEVEL_MAP: Record<string, Ecc> = {
  L: qrcodegen.Ecc.LOW as unknown as Ecc,
  M: qrcodegen.Ecc.MEDIUM as unknown as Ecc,
  Q: qrcodegen.Ecc.QUARTILE as unknown as Ecc,
  H: qrcodegen.Ecc.HIGH as unknown as Ecc,
}

export function generateQrSvgString(value: string, title: string, size = 200): string {
  const margin = 4
  const ecc = ERROR_LEVEL_MAP["Q"]
  const segments = qrcodegen.QrSegment.makeSegments(value)
  const qr = qrcodegen.QrCode.encodeSegments(segments, ecc as unknown as never, 1, 40, -1, true) as unknown as { getModules(): boolean[][] }
  const cells = qr.getModules()
  const numCells = cells.length + margin * 2
  const fgPath = generatePath(cells, margin)
  const safeTitle = escapeXml(title)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${numCells} ${numCells}" role="img"><title>${safeTitle}</title><path fill="#FFFFFF" d="M0,0 h${numCells}v${numCells}H0z" shape-rendering="crispEdges"/><path fill="#000000" d="${fgPath}" shape-rendering="crispEdges"/></svg>`
}

export function downloadQrSvg(svgElement: SVGSVGElement, serialNumber: string): void {
  const clone = svgElement.cloneNode(true) as SVGSVGElement
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  const svgText = new XMLSerializer().serializeToString(clone)
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `${normalizeSerial(serialNumber)}-qr.svg`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size))
  return result
}

type QrPrintAsset = {
  serialNumber: string
  locationId?: string
  currentLocation?: string
  location?: string
}

function renderQrPrintLabel(asset: QrPrintAsset, origin: string): string {
  const serialNumber = normalizeSerial(asset.serialNumber)
  const primaryLabel = asset.locationId?.trim() || serialNumber
  const locationText = (asset.currentLocation ?? asset.location ?? "").trim()
  const url = buildAparQrUrl(serialNumber, origin)
  const svg = generateQrSvgString(url, `QR ${primaryLabel}`, 220)
  return `<div class="label"><div class="qr">${svg}</div><div class="aparId">${escapeHtml(primaryLabel)}</div>${locationText ? `<div class="location">${escapeHtml(locationText)}</div>` : ""}<div class="hint">Scan untuk inspeksi / cara pakai APAR</div></div>`
}

function buildQrPrintDocument(labelPages: string[], settings?: Partial<QrPrintSettings>): string {
  const { qrSizeMm, aparIdSizePt, serialSizePt, hintSizePt } = normalizeQrPrintSettings(settings)
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"/><title>Cetak QR APAR</title><style>
  @page{size:Letter portrait;margin:12mm}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#fff;color:#000}
   .labels{width:191.9mm;height:255.4mm;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:51.08mm;align-content:start;break-after:page;page-break-after:always}
   .labels:last-child{break-after:auto;page-break-after:auto}
   .label{height:51.08mm;padding:2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;break-inside:avoid;page-break-inside:avoid;border:0.25mm dashed #9ca3af}
   .qr{width:${qrSizeMm}mm;height:${qrSizeMm}mm;display:flex;align-items:center;justify-content:center}
   .qr svg{width:100%;height:100%}
   .aparId{margin-top:1mm;font-family:ui-monospace,Menlo,monospace;font-weight:700;font-size:${aparIdSizePt}pt;letter-spacing:0.02em}
    .location{margin-top:0.4mm;font-weight:600;font-size:${serialSizePt}pt;color:#111827;line-height:1.15;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .serial{margin-top:0.35mm;font-family:ui-monospace,Menlo,monospace;font-size:${hintSizePt}pt;color:#4b5563}
    .hint{margin-top:0.5mm;font-size:${hintSizePt}pt;color:#374151}
   @media print{body{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
   </style></head><body><main>${labelPages.map((labels) => `<section class="labels">${labels}</section>`).join("")}</main><script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script></body></html>`
}

export function buildQrPrintHtml(assets: QrPrintAsset[], origin: string, settings?: Partial<QrPrintSettings>): string {
  return buildQrPrintDocument(chunkArray(assets, 15).map((page) => page.map((asset) => renderQrPrintLabel(asset, origin)).join("")), settings)
}

export async function buildQrPrintHtmlChunked(assets: QrPrintAsset[], origin: string, settings?: Partial<QrPrintSettings>): Promise<string> {
  const chunks = chunkArray(assets, 30)
  const labels: string[] = []
  for (const chunk of chunks) {
    labels.push(...chunk.map((asset) => renderQrPrintLabel(asset, origin)))
    // Yield to main thread to avoid blocking rendering of large selections
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
  return buildQrPrintDocument(chunkArray(labels, 15).map((page) => page.join("")), settings)
}

export function openBulkQrPrint(
  assets: Array<{ serialNumber: string; locationId?: string; currentLocation?: string; assetStatus: string }>,
  origin: string
): void {
  const active = assets.filter((asset) => asset.assetStatus === "active")
  if (active.length === 0) return
  // Open synchronously inside the click gesture so popup blockers allow it.
  const win = window.open("", "_blank")
  if (!win) return
  win.document.open()
  win.document.write("<p>Menyiapkan label cetak...</p>")
  win.document.close()
  // Avoid blocking main thread for large selections by chunking async generation
  void (async () => {
    const html = await buildQrPrintHtmlChunked(active, origin)
    win.document.open()
    win.document.write(html)
    win.document.close()
  })()
}
