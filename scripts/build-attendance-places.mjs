// Usage: node scripts/build-attendance-places.mjs IN.txt admin2Codes.txt
import { createReadStream } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'

const [placesFile, districtsFile] = process.argv.slice(2)
if (!placesFile || !districtsFile) throw new Error('Provide the GeoNames IN.txt and admin2Codes.txt files.')

const districts = new Map()
for (const line of (await readFile(districtsFile, 'utf8')).split('\n')) {
  const [code, name, asciiName] = line.split('\t')
  if (code.startsWith('IN.')) districts.set(code, asciiName || name)
}

const places = []
const lines = createInterface({ input: createReadStream(placesFile), crlfDelay: Infinity })
for await (const line of lines) {
  const [, name, asciiName, , latitude, longitude, featureClass, featureCode, country, , state, district, , , population] = line.split('\t')
  if (country !== 'IN' || featureClass !== 'P') continue
  if (!/^(?:PPLA[2-5]?|PPLC|PPLL|PPLX)$/.test(featureCode) && !(featureCode === 'PPL' && Number(population) >= 500)) continue

  places.push([
    Number(Number(latitude).toFixed(4)),
    Number(Number(longitude).toFixed(4)),
    asciiName || name,
    districts.get(`IN.${state}.${district}`) ?? '',
  ])
}
if (places.length === 0) throw new Error('No Indian localities found in the GeoNames input.')

const data = { source: 'GeoNames', url: 'https://www.geonames.org/', license: 'CC BY 4.0', places }
await writeFile(new URL('../public/attendance-places-in.json', import.meta.url), JSON.stringify(data) + '\n')
