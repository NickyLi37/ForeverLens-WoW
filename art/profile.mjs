import { existsSync } from 'node:fs'

export const profile = 'full'
if (process.env.FOREVERLENS_PROFILE && process.env.FOREVERLENS_PROFILE !== profile)
  throw Error('ForeverLens requires the complete artwork library. Use FOREVERLENS_PROFILE=full.')
for (const file of ['manifest.json', 'banners/index.json', 'maps/sources.json', 'raid-faces.tga'])
  if (!existsSync(new URL(file, import.meta.url)))
    throw Error('Missing art/' + file + '. Restore the complete artwork library before building.')
