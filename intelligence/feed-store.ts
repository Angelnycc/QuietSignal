import { getStore } from '@netlify/blobs'
import { gzipSync, gunzipSync } from 'node:zlib'
import type { FeedStore } from './feeds'

export function feedStore(): FeedStore {
  const store = getStore({ name: 'quietsignal-public-sources', consistency: 'strong' })
  const key = 'public-v1.gz'
  return {
    load: async () => {
      const value = await store.get(key, { type: 'arrayBuffer' })
      if (value === null) return null
      return JSON.parse(
        gunzipSync(new Uint8Array(value), { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8')
      )
    },
    save: async (value) => {
      const bytes = Buffer.from(JSON.stringify(value))
      if (bytes.length > 8 * 1024 * 1024) throw Error('Feed too large')
      await store.set(key, Uint8Array.from(gzipSync(bytes)).buffer)
    },
  }
}
