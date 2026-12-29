/**
 * אורז את dist/ לקובץ אחד שאפליקציית האנדרואיד מורידה כשהאתר מתעדכן (dist/app/).
 * רץ בסוף כל npm run build, גם ב-Vercel. minNative: להעלות כשהאתר צריך יכולת חדשה מהאפליקציה עצמה.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

const DIST = 'dist'
const MIN_NATIVE = 2
rmSync(join(DIST, 'app'), { recursive: true, force: true })
rmSync(join(DIST, 'version.json'), { force: true })

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
const files = walk(DIST).map((p) => [relative(DIST, p).replaceAll('\\', '/'), p])
  .filter(([n]) => !n.startsWith('.well-known/') && n !== 'sw.js').sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([name, p]) => ({ name, data: readFileSync(p) }))

const h = createHash('sha256')
for (const f of files) h.update(f.name).update('\0').update(f.data).update('\0')
const version = h.digest('hex').slice(0, 16)
const versionJson = Buffer.from(JSON.stringify({ version }))
writeFileSync(join(DIST, 'version.json'), versionJson)
files.push({ name: 'version.json', data: versionJson })

// ZIP פשוט, בלי ספרייה חיצונית
const local = [], central = []
let offset = 0
for (const { name, data } of files) {
  const n = Buffer.from(name), z = deflateRawSync(data, { level: 9 }), meta = Buffer.alloc(26)
  meta.writeUInt16LE(20, 0); meta.writeUInt16LE(0x800, 2); meta.writeUInt16LE(8, 4); meta.writeUInt16LE(0, 6); meta.writeUInt16LE(0x21, 8)
  meta.writeUInt32LE(crc32(data), 10); meta.writeUInt32LE(z.length, 14); meta.writeUInt32LE(data.length, 18); meta.writeUInt16LE(n.length, 22)
  const l = Buffer.concat([Buffer.from('PK\x03\x04'), meta, n, z])
  const tail = Buffer.alloc(14)
  tail.writeUInt32LE(offset, 10)
  central.push(Buffer.concat([Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), meta, tail, n]))
  local.push(l); offset += l.length
}
const cd = Buffer.concat(central), end = Buffer.alloc(22)
end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
const zip = Buffer.concat([...local, cd, end])

mkdirSync(join(DIST, 'app'))
const file = `web-${version}.zip`
writeFileSync(join(DIST, 'app', file), zip)
writeFileSync(join(DIST, 'app', 'latest.json'), JSON.stringify({ version, file, sha256: createHash('sha256').update(zip).digest('hex'), minNative: MIN_NATIVE }))
console.log(`app bundle ${version}: ${files.length} files, ${(zip.length / 1024 / 1024).toFixed(2)} MB`)
