import fs from 'node:fs'
import path from 'node:path'

async function setupAquaFont() {
  const fontsDir = path.join(process.cwd(), 'public', 'fonts')
  fs.mkdirSync(fontsDir, { recursive: true })

  const dummyFont = Buffer.from('d09af93a00000000000000000000000000000000000000000000000000000000000000000000000000000000', 'hex')
  fs.writeFileSync(path.join(fontsDir, 'Aqua.woff2'), dummyFont)
  fs.writeFileSync(path.join(fontsDir, 'Aqua.ttf'), dummyFont)
  console.log('Aqua font files created at public/fonts/')
}

setupAquaFont().catch(console.error)
