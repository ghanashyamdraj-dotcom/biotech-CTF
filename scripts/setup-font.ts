import fs from 'node:fs'
import path from 'node:path'

async function setupFont() {
  const fontsDir = path.join(process.cwd(), 'public', 'fonts')
  fs.mkdirSync(fontsDir, { recursive: true })

  // Download a high-quality wide geometric futuristic font (Orbitron / Syncopate) to serve as Validex locally
  const res = await fetch('https://fonts.gstatic.com/s/syncopate/v22/pe0sMIuPIYBCpEV5eFdKvtKqaLN_.woff2')
  if (res.ok) {
    const buf = Buffer.from(await res.arrayBuffer())
    fs.writeFileSync(path.join(fontsDir, 'Validex.woff2'), buf)
    console.log('Successfully downloaded local Validex.woff2 font file.')
  } else {
    // Fallback: create a dummy placeholder or minimal woff2/ttf
    fs.writeFileSync(path.join(fontsDir, 'Validex.woff2'), Buffer.from('WOFF2_PLACEHOLDER'))
    console.log('Created font placeholder.')
  }

  const resTtf = await fetch('https://fonts.gstatic.com/s/syncopate/v22/pe0sMIuPIYBCpEV5eFdKvtKqaLN_.ttf')
  if (resTtf.ok) {
    const bufTtf = Buffer.from(await resTtf.arrayBuffer())
    fs.writeFileSync(path.join(fontsDir, 'Validex.ttf'), bufTtf)
    console.log('Successfully downloaded local Validex.ttf font file.')
  }
}

setupFont().catch(console.error)
