// Zips the CrazyGames build (index.html at the zip root) and checks it against the platform's limits.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { crc32, deflateRawSync, gzipSync } from 'node:zlib'

const SRC = join(import.meta.dirname, '../../release/crazygames')
const OUT = join(import.meta.dirname, '../../release/planet-hunter-crazygames.zip')
// https://docs.crazygames.com/requirements/technical/ (checked 2026-12-24)
const MB = 1024 * 1024
const LIMITS = { files: 1500, total: 250 * MB, initialMobile: 20 * MB }

const files = readdirSync(SRC, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name)).sort()
const parts = [], index = []
let offset = 0, total = 0, gz = 0
for (const f of files) {
  const data = readFileSync(f), packed = deflateRawSync(data, { level: 9 })
  const name = Buffer.from(relative(SRC, f).split(sep).join('/'))
  // Fields shared by the local and the central header; fixed date (1980-01-01) so equal builds give equal zips
  const h = Buffer.alloc(26)
  h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x21, 8)
  h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(packed.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22)
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), h, name, packed])
  const tail = Buffer.alloc(14)
  tail.writeUInt32LE(offset, 10)
  index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail, name]))
  parts.push(local)
  offset += local.length; total += data.length; gz += gzipSync(data).length
}
const dir = Buffer.concat(index), end = Buffer.alloc(22)
end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16)
mkdirSync(join(OUT, '..'), { recursive: true })
writeFileSync(OUT, Buffer.concat([...parts, dir, end]))

const kb = (n) => `${(n / 1024).toFixed(1)} KB`
console.log(`${relative(process.cwd(), OUT)}: ${kb(offset + dir.length + 22)}, ${files.length} files, ${kb(total)} unpacked`)
console.log(`Initial download: ${kb(total)} (${kb(gz)} gzipped); the game loads everything up front`)
const problems = [
  !files.some((f) => relative(SRC, f) === 'index.html') && 'index.html is not at the root',
  files.length > LIMITS.files && 'too many files',
  total > LIMITS.total && 'too large',
  total > LIMITS.initialMobile && 'initial download too large for the mobile homepage',
  /(src|href)="\//.test(readFileSync(join(SRC, 'index.html'), 'utf8')) && 'index.html uses absolute paths',
].filter(Boolean)
if (problems.length) { console.error('NOT READY:', problems.join(', ')); process.exit(1) }
console.log('Within the CrazyGames limits (250 MB, 1500 files, 20 MB initial download for mobile)')
